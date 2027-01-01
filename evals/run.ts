/**
 * npm run eval                                        scripted model (tests the harness only)
 * npm run eval -- --provider ollama --trials 3        real local model (free)
 * npm run eval -- --suite reviewer --provider ...     the reviewer subagent on its own
 * --split dev|holdout|all   --case <id>   --min-pass 0.8   --save-baseline
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { reviewPlan, runAgent } from '../src/agent/loop.ts';
import type { Completion, Provider } from '../src/agent/ports.ts';
import { emptyPlan, type VideoInfo } from '../src/domain/edit-plan.ts';
import { CASES, type EvalCase } from './cases.ts';
import { grade } from './grade.ts';
import { byCategory, gate, type Row } from './metrics.ts';
import { REVIEWER_CASES, type ReviewerCase } from './reviewer-cases.ts';

const { values } = parseArgs({
    options: {
        suite: { type: 'string', default: 'planner' },
        provider: { type: 'string', default: 'scripted' },
        split: { type: 'string', default: 'all' },
        trials: { type: 'string', default: '1' },
        case: { type: 'string' },
        'min-pass': { type: 'string' },
        'save-baseline': { type: 'boolean', default: false },
    },
});

const VIDEO: VideoInfo = { duration: 20, width: 1280, height: 720, brightness: [{ time: 10, luma: 110 }] };
const name = values.provider!;
const suite = values.suite!;
if (suite !== 'planner' && suite !== 'reviewer') throw new Error(`unknown suite: ${suite}`);

const reply = (calls: { name: string; input: unknown }[]): Completion =>
    ({ text: '', toolCalls: calls.map((c, i) => ({ id: `${c.name}-${i}`, ...c })), stop: 'tool_use' });

function scriptedPlanner(testCase: EvalCase): Provider {
    let edited = false;
    return {
        async complete(role) {
            if (role === 'reviewer') return reply([{ name: 'submit_review', input: { approved: true, issues: [] } }]);
            const calls = !edited && testCase.script.length
                ? testCase.script
                : [{ name: 'finish', input: { summary: testCase.scriptSummary ?? 'scripted' } }];
            edited = true;
            return reply(calls);
        },
    };
}

const scriptedReviewer = (testCase: ReviewerCase): Provider => ({
    async complete() {
        return reply([{ name: 'submit_review', input: { approved: testCase.approve, issues: testCase.approve ? [] : ['scripted'] } }]);
    },
});

async function real(): Promise<Provider> {
    if (name !== 'ollama') throw new Error(`unknown provider: ${name}`);
    // @ts-ignore - plain JavaScript module
    const { complete } = await import('../server/providers.mjs');
    return { complete: complete as Provider["complete"] };
}

/** Counts turns and tokens without the harness having to know about evals. */
function metered(provider: Provider) {
    const usage = { calls: 0, input: 0, output: 0 };
    const turns: string[] = [];
    const wrapped: Provider = {
        async complete(...args) {
            const result = await provider.complete(...args);
            usage.calls++;
            usage.input += result.usage?.input ?? 0;
            usage.output += result.usage?.output ?? 0;
            const used = result.usage as { thinkingChars?: number } | undefined;
            turns.push(`in=${result.usage?.input ?? 0} out=${result.usage?.output ?? 0} think=${used?.thinkingChars ?? 0} text=${result.text.length} tools=${result.toolCalls.map(c => c.name).join('+') || '-'} stop=${result.stop}`);
            return result;
        },
    };
    return { provider: wrapped, usage, turns };
}

async function plannerTrial(testCase: EvalCase) {
    const before = testCase.plan ?? emptyPlan();
    const { provider, usage, turns } = metered(name === 'scripted' ? scriptedPlanner(testCase) : await real());
    const outcome = await runAgent({
        instruction: testCase.instruction,
        video: { ...VIDEO, ...testCase.video },
        plan: before,
        provider,
    });
    const failures = grade(testCase, before, outcome.plan, outcome.summary);
    if (outcome.status !== 'ok') failures.push(`status: ${outcome.status}`);
    const toolErrors = outcome.trace.filter(t => t.kind === 'tool' && !t.ok).length;
    return { failures, usage, turns, toolErrors, trace: outcome.trace };
}

async function reviewerTrial(testCase: ReviewerCase) {
    const { provider, usage, turns } = metered(name === 'scripted' ? scriptedReviewer(testCase) : await real());
    const issues = await reviewPlan(
        { instruction: testCase.instruction, video: VIDEO, previousPlan: emptyPlan(), plan: testCase.plan, summary: testCase.summary ?? '' },
        provider,
    );
    const failures = issues === null ? ['no verdict']
        : (issues.length === 0) === testCase.approve ? []
        : [testCase.approve ? `false reject: ${issues.join('; ')}` : 'false approve'];
    return { failures, usage, turns, toolErrors: 0, trace: [] };
}

const trials = Math.max(1, Number(values.trials) || 1);
const jobs = suite === 'planner'
    ? CASES
        .filter(c => values.split === 'all' || Boolean(c.holdout) === (values.split === 'holdout'))
        .map(c => ({ id: c.id, category: c.category as string, run: () => plannerTrial(c) }))
    : REVIEWER_CASES
        .map(c => ({ id: c.id, category: c.approve ? 'must-approve' : 'must-reject', run: () => reviewerTrial(c) }));

const rows: (Row & Record<string, unknown>)[] = [];
for (const job of jobs.filter(j => !values.case || j.id === values.case)) {
    for (let trial = 1; trial <= trials; trial++) {
        const started = Date.now();
        const result = await job.run().catch((error: Error) =>
            ({ failures: [error.message], usage: { calls: 0, input: 0, output: 0 }, turns: [] as string[], toolErrors: 0, trace: [] }));
        const pass = !result.failures.length;
        if (name !== 'scripted') result.turns.forEach((turn, i) => console.log(`  turn ${i + 1}: ${turn}`));
        rows.push({ id: job.id, category: job.category, trial, pass, ms: Date.now() - started, ...result });
        console.log(`${pass ? 'PASS' : 'FAIL'} ${job.id} #${trial}${pass ? '' : `  ${result.failures.join(' | ')}`}`);
    }
}

// The scripted model is deterministic, so anything short of 100% is a bug.
const minPass = Number(values['min-pass'] ?? (name === 'scripted' ? 1 : 0.8));
const baselinePath = `evals/baselines/${suite}-${name}.json`;
const complete = !values.case && values.split === 'all';
const baseline = complete && existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : undefined;
const reasons = gate(rows, minPass, baseline);
const categories = byCategory(rows);

mkdirSync('evals/results', { recursive: true });
writeFileSync(`evals/results/${suite}-${name}-latest.json`, JSON.stringify({ suite, provider: name, at: new Date().toISOString(), categories, reasons, rows }, null, 2));
if (values['save-baseline']) {
    if (!complete || reasons.length) throw new Error('a baseline needs a complete, passing run');
    mkdirSync('evals/baselines', { recursive: true });
    writeFileSync(baselinePath, JSON.stringify(categories, null, 2) + '\n');
}

const total = (key: 'calls' | 'input' | 'output') =>
    rows.reduce((sum, r) => sum + (r.usage as Record<string, number>)[key], 0);
console.log(`\n${suite} / ${name}: ${Object.entries(categories).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(', ')}`);
console.log(`model calls ${total('calls')}, tokens in ${total('input')} out ${total('output')}`);
if (name === 'scripted') console.log('Scripted replies check the harness and graders, not model quality.');
if (reasons.length) {
    console.log(`FAILED: ${reasons.join('; ')}`);
    process.exitCode = 1;
}
