import { describe, it, expect } from 'vitest';
import { applyTool, verifyPlan } from '../src/domain/plan-tools.ts';
import { runAgent } from '../src/agent/loop.ts';
import { emptyPlan, type VideoInfo } from '../src/domain/edit-plan.ts';
import { type Completion, type Message, type Provider } from '../src/agent/ports.ts';

const video: VideoInfo = { duration: 10, width: 1280, height: 720, brightness: [{ time: 5, luma: 100 }] };

const call = (name: string, input: unknown = {}, id = name): Completion => ({
    text: '',
    toolCalls: [{ id, name, input }],
    stop: 'tool_use',
});
const approve = call('submit_review', { approved: true, issues: [] });
const reject = call('submit_review', { approved: false, issues: ['trim is wrong'] });
const finish = call('finish', { summary: 'done' });

function scripted(planner: Completion[], reviewer: Completion[] = [approve]) {
    const seen: { role: string; messages: Message[] }[] = [];
    const provider: Provider = {
        async complete(role, messages) {
            seen.push({ role, messages: structuredClone(messages) });
            const queue = role === 'planner' ? planner : reviewer;
            const next = queue.length > 1 ? queue.shift()! : queue[0];
            return next;
        },
    };
    return { provider, seen };
}

const run = (provider: Provider) => runAgent({ instruction: 'cut the first 3s', video, plan: emptyPlan(), provider });

describe('plan tools', () => {
    it('rejects out of range and malformed input without changing the plan', () => {
        const plan = emptyPlan();
        expect(() => applyTool(plan, 'set_trim', { start: 0, end: 60 }, video)).toThrow(/end/);
        expect(() => applyTool(plan, 'set_trim', { start: 5, end: 5.1 }, video)).toThrow(/at least/);
        expect(() => applyTool(plan, 'set_filters', { brightness: '10', contrast: 0, saturation: 0 }, video)).toThrow(/brightness/);
        expect(() => applyTool(plan, 'delete_everything', {}, video)).toThrow(/unknown tool/);
        expect(plan).toEqual(emptyPlan());
    });

    it('flags captions that are cut off or collide', () => {
        const caption = { text: 'a', start: 0, end: 2, position: 'top', size: 'small' };
        let plan = applyTool(emptyPlan(), 'add_text', caption, video);
        plan = applyTool(plan, 'add_text', caption, video);
        plan = applyTool(plan, 'set_trim', { start: 3, end: 10 }, video);
        expect(verifyPlan(plan, video)).toHaveLength(3);
    });
});

describe('agent harness', () => {
    it('applies tools, then passes the verifier and the reviewer', async () => {
        const { provider, seen } = scripted([call('set_trim', { start: 3, end: 10 }), finish]);
        const result = await run(provider);
        expect(result.status).toBe('ok');
        expect(result.plan.trim).toEqual({ start: 3, end: 10 });
        const review = seen.find(s => s.role === 'reviewer')!;
        expect(review.messages).toHaveLength(1);
    });

    it('returns tool errors to the model', async () => {
        const { provider, seen } = scripted([call('set_trim', { start: 0, end: 60 }), finish]);
        await run(provider);
        expect(seen[1].messages.at(-1)).toMatchObject({ role: 'tool', results: [{ isError: true }] });
    });

    it('feeds reviewer issues back and lets the planner fix the plan', async () => {
        const { provider, seen } = scripted([finish, call('set_trim', { start: 3, end: 10 }), finish], [reject, approve]);
        const result = await run(provider);
        expect(result.status).toBe('ok');
        expect(JSON.stringify(seen[2].messages.at(-1))).toContain('trim is wrong');
    });

    it('stops after the revision limit', async () => {
        const { provider } = scripted([finish], [reject]);
        expect((await run(provider)).status).toBe('needs_review');
    });

    it('stops at the turn limit', async () => {
        const { provider, seen } = scripted([call('get_plan')]);
        expect((await run(provider)).status).toBe('needs_review');
        expect(seen).toHaveLength(8);
    });

    it('does not treat an unanswered review as approval', async () => {
        const { provider } = scripted([finish], [{ text: 'looks fine', toolCalls: [], stop: 'end' }]);
        expect((await run(provider)).status).toBe('needs_review');
    });

    it('asks the reviewer once more when it gave no verdict', async () => {
        const silent: Completion = { text: 'looks fine', toolCalls: [], stop: 'end' };
        const { provider, seen } = scripted([finish], [silent, approve]);
        expect((await run(provider)).status).toBe('ok');
        expect(seen.filter(s => s.role === 'reviewer')).toHaveLength(2);
    });

    it('does not ask again after the reviewer refuses', async () => {
        const { provider, seen } = scripted([finish], [{ text: '', toolCalls: [], stop: 'refusal' }, approve]);
        expect((await run(provider)).status).toBe('needs_review');
        expect(seen.filter(s => s.role === 'reviewer')).toHaveLength(1);
    });

    it('runs no tools from a refused or cut-off reply', async () => {
        for (const stop of ['refusal', 'truncated'] as const) {
            const { provider } = scripted([{ ...call('set_trim', { start: 3, end: 10 }), stop }]);
            const result = await run(provider);
            expect(result.status).toBe(stop === 'refusal' ? 'refused' : 'failed');
            expect(result.plan.trim).toBeNull();
        }
    });
});
