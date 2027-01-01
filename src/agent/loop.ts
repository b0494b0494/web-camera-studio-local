/**
 * The agent harness: bounded turns and tool calls, validated tool inputs,
 * and a finish gate (verifier, then a reviewer with a fresh context).
 */
import { applyTool, verifyPlan } from '../domain/plan-tools.ts';
import type { EditPlan, VideoInfo } from '../domain/edit-plan.ts';
import type { Message, Provider, ToolCall, ToolResult } from './ports.ts';

export interface AgentLimits {
    maxTurns: number;
    maxToolCalls: number;
    maxRevisions: number;
}

export const DEFAULT_LIMITS: AgentLimits = { maxTurns: 8, maxToolCalls: 30, maxRevisions: 2 };

export interface TraceEntry {
    kind: 'tool' | 'review' | 'text';
    detail: string;
    ok: boolean;
}

export interface AgentResult {
    status: 'ok' | 'needs_review' | 'refused' | 'failed';
    plan: EditPlan;
    summary: string;
    trace: TraceEntry[];
}

export interface AgentOptions {
    instruction: string;
    video: VideoInfo;
    plan: EditPlan;
    provider: Provider;
    limits?: AgentLimits;
    signal?: AbortSignal;
    onTrace?: (entry: TraceEntry) => void;
}

export interface ReviewRequest {
    instruction: string;
    video: VideoInfo;
    previousPlan: EditPlan;
    plan: EditPlan;
    summary: string;
}

/**
 * The reviewer subagent: a fresh context that sees only the request and the plan.
 * A reply without a verdict is asked again once, except after a refusal.
 * Returns the issues found (empty means approved), or null if it gave no verdict.
 */
export async function reviewPlan(request: ReviewRequest, provider: Provider, signal?: AbortSignal): Promise<string[] | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
        const reply = await provider.complete('reviewer', [{ role: 'user', text: JSON.stringify(request) }], signal);
        if (reply.stop === 'refusal') return null;
        const call = reply.stop === 'tool_use' ? reply.toolCalls.find(c => c.name === 'submit_review') : undefined;
        const input = call?.input as { approved?: unknown; issues?: unknown } | undefined;
        if (typeof input?.approved !== 'boolean') continue;
        if (input.approved) return [];
        const issues = Array.isArray(input.issues) ? input.issues.map(String) : [];
        return issues.length ? issues : ['the reviewer rejected the plan without giving a reason'];
    }
    return null;
}

export async function runAgent(options: AgentOptions): Promise<AgentResult> {
    const { instruction, video, provider, signal, limits = DEFAULT_LIMITS } = options;
    let plan = structuredClone(options.plan);
    const trace: TraceEntry[] = [];
    const log = (entry: TraceEntry) => {
        trace.push(entry);
        options.onTrace?.(entry);
    };
    const done = (status: AgentResult['status'], summary: string): AgentResult => ({ status, plan, summary, trace });
    const messages: Message[] = [
        { role: 'user', text: JSON.stringify({ instruction, currentPlan: plan }) },
    ];
    let toolCalls = 0;
    let revisions = 0;
    let nudged = false;

    for (let turn = 0; turn < limits.maxTurns; turn++) {
        signal?.throwIfAborted();
        const reply = await provider.complete('planner', messages, signal);
        if (reply.stop === 'refusal') return done('refused', 'The model declined this request.');
        // A truncated reply can hold half a tool call, so none of it is run.
        if (reply.stop === 'truncated') return done('failed', 'The model reply was cut off.');
        messages.push({ role: 'assistant', text: reply.text, toolCalls: reply.toolCalls, raw: reply.raw });
        if (reply.text) log({ kind: 'text', detail: reply.text, ok: true });

        if (!reply.toolCalls.length) {
            if (nudged) return done('needs_review', reply.text);
            nudged = true;
            messages.push({ role: 'user', text: 'Use the tools to edit the plan, then call finish.' });
            continue;
        }

        const results: ToolResult[] = [];
        let outcome: AgentResult | null = null;
        // `finish` runs last so that it judges the plan after every edit in this turn.
        const ordered = [...reply.toolCalls].sort((a, b) => Number(a.name === 'finish') - Number(b.name === 'finish'));
        for (const call of ordered) {
            if (++toolCalls > limits.maxToolCalls) return done('needs_review', 'Tool call limit reached.');
            const result = await runTool(call);
            results.push({ id: call.id, name: call.name, content: result.content, isError: result.isError });
            log({ kind: 'tool', detail: `${call.name} ${JSON.stringify(call.input)}${result.isError ? ` -> ${result.content}` : ''}`, ok: !result.isError });
            outcome ??= result.outcome ?? null;
        }
        if (outcome) return outcome;
        messages.push({ role: 'tool', results });
    }
    return done('needs_review', 'Turn limit reached before the agent finished.');

    async function runTool(call: ToolCall): Promise<{ content: string; isError: boolean; outcome?: AgentResult }> {
        const ok = (value: unknown) => ({ content: JSON.stringify(value), isError: false });
        const fail = (content: string) => ({ content, isError: true });
        if (call.name === 'get_video_info') return ok(video);
        if (call.name === 'get_plan') return ok(plan);
        if (call.name !== 'finish') {
            try {
                plan = applyTool(plan, call.name, call.input, video);
                return ok(plan);
            } catch (error) {
                return fail((error as Error).message);
            }
        }

        const summary = String((call.input as { summary?: unknown } | null)?.summary ?? '');
        let issues = verifyPlan(plan, video);
        if (!issues.length) {
            const reviewed = await reviewPlan(
                { instruction, video, previousPlan: options.plan, plan, summary },
                provider,
                signal,
            );
            if (reviewed === null) {
                log({ kind: 'review', detail: 'review unavailable', ok: false });
                return { ...ok('done'), outcome: done('needs_review', summary) };
            }
            issues = reviewed;
            log({ kind: 'review', detail: issues.length ? issues.join('; ') : 'approved', ok: !issues.length });
        }
        if (!issues.length) return { ...ok('done'), outcome: done('ok', summary) };
        if (++revisions > limits.maxRevisions) {
            return { ...fail(issues.join('; ')), outcome: done('needs_review', issues.join('; ')) };
        }
        return fail(`Not accepted. Fix these and call finish again: ${issues.join('; ')}`);
    }
}
