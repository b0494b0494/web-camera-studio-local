// One iteration of the real-model eval loop. Free: it only talks to a local Ollama.
//   npm run eval:loop [-- --trials 3]    run one iteration
//   npm run eval:loop -- --reset         start a new loop
// Exit code: 0 finished, 1 fix and run again, 2 give up and ask a person, 3 setup problem.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { decide } from './loop-policy.mjs';

const { values } = parseArgs({ options: { trials: { type: 'string', default: '1' }, reset: { type: 'boolean', default: false } } });
const URL_ = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const MODEL = process.env.OLLAMA_MODEL || 'qwen3:8b';
const CONTAINER = 'wcs-ollama';
const STATE = 'evals/results/loop-state.json';
const REPORT = 'evals/results/loop-report.md';
// Changing what is measured in the middle of a loop would make the scores meaningless.
const FROZEN = ['evals/cases.ts', 'evals/reviewer-cases.ts', 'evals/grade.ts', 'evals/metrics.ts', 'scripts/loop-policy.mjs'];

const exit = (code, message) => { console.log(message); process.exit(code); };
const tags = () => fetch(`${URL_}/api/tags`, { signal: AbortSignal.timeout(5000) }).then(r => r.json()).catch(() => null);

async function ensureModel() {
    let list = await tags();
    if (!list && !process.env.OLLAMA_URL) {
        try { execFileSync('docker', ['start', CONTAINER], { stdio: 'ignore' }); } catch {
            exit(3, `No Ollama. Create it once:\n  docker run -d --name ${CONTAINER} -p 127.0.0.1:11434:11434 -v ${CONTAINER}:/root/.ollama ollama/ollama`);
        }
        for (let i = 0; i < 30 && !list; i++) { await new Promise(r => setTimeout(r, 1000)); list = await tags(); }
    }
    if (!list) exit(3, `Ollama does not answer at ${URL_}`);
    if (!list.models?.some(m => m.name === MODEL)) exit(3, `Model missing. Download it once:\n  docker exec ${CONTAINER} ollama pull ${MODEL}`);
}

function run(suite, split) {
    const file = `evals/results/${suite}-ollama-latest.json`;
    rmSync(file, { force: true });
    // Holdout output is swallowed so that nobody tunes against it.
    const child = spawnSync(process.execPath, ['evals/run.ts', '--provider', 'ollama', '--suite', suite, '--split', split, '--trials', values.trials],
        { stdio: split === 'holdout' ? 'ignore' : 'inherit', env: { OLLAMA_TIMEOUT_MS: '600000', ...process.env } });
    if (!existsSync(file)) exit(3, `the ${suite} eval did not finish (exit ${child.status})`);
    const result = JSON.parse(readFileSync(file, 'utf8'));
    // A trial with no model call is a crash or a timeout, not a wrong answer.
    const broken = result.rows.filter(r => r.usage.calls === 0);
    if (broken.length) exit(3, `${broken.length} trial(s) never got a model reply, so this iteration does not count`);
    return result;
}

mkdirSync('evals/results', { recursive: true });
if (values.reset) rmSync(STATE, { force: true });
const frozen = createHash('sha256').update(FROZEN.map(f => readFileSync(f, 'utf8')).join('\0')).digest('hex');
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { frozen, history: [] };
if (state.frozen !== frozen) exit(2, 'Cases, graders or stop rules changed during the loop. Ask the user, then run with --reset.');
const previous = state.history.length ? decide(state.history) : null;
if (previous && previous.action !== 'fix') exit(2, `This loop already ended: ${previous.reason}. Use --reset to start another.`);

await ensureModel();
const results = [run('planner', 'dev'), run('reviewer', 'all')];
const rows = results.flatMap(r => r.rows.map(row => ({ suite: r.suite, ...row })));
const passed = results.every(r => r.reasons.length === 0);
state.history.push({ at: new Date().toISOString(), passed, score: rows.filter(r => r.pass).length / rows.length });
writeFileSync(STATE, JSON.stringify(state, null, 2));
const decision = decide(state.history);

writeFileSync(REPORT, [
    `# eval loop: iteration ${state.history.length}`,
    `model ${MODEL}, scores ${state.history.map(h => h.score.toFixed(2)).join(' -> ')}`,
    `next: ${decision.action} (${decision.reason})`,
    ...results.flatMap(r => r.reasons.map(reason => `- gate ${r.suite}: ${reason}`)),
    ...rows.filter(r => !r.pass).map(r => `\n## ${r.suite} ${r.id} #${r.trial} [${r.category}]\n${r.failures.join('; ')}\n\n\`\`\`json\n${JSON.stringify(r.trace)}\n\`\`\``),
].join('\n') + '\n');
console.log(`\niteration ${state.history.length}: ${decision.action} (${decision.reason}). Report: ${REPORT}`);

if (decision.action !== 'done') process.exit(decision.action === 'fix' ? 1 : 2);
const holdout = run('planner', 'holdout');
const rate = holdout.rows.filter(r => r.pass).length / holdout.rows.length;
if (holdout.reasons.length) exit(2, `holdout FAILED (${rate.toFixed(2)}): the fixes may only fit the dev cases. Ask the user.`);
exit(0, `holdout passed (${rate.toFixed(2)})`);
