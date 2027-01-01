// node evals/ci.ts list <one|all>              job matrix for eval-real
// node evals/ci.ts collect <suite> <id> <dir>  keep one job's answered rows
// node evals/ci.ts summary <one|all> <dir>     combine them
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { shards, summarize, type ShardRow } from './shards.ts';

const [command, ...args] = process.argv.slice(2);
const scope = (value: string) => value === 'all' ? 'all' : 'one';

if (command === 'list') {
    console.log(JSON.stringify(shards(scope(args[0]), process.env.ONLY_CASES)));
} else if (command === 'collect') {
    const [suite, id, dir] = args;
    const holdout = shards('all').some(s => s.suite === suite && s.id === id && s.holdout);
    const file = `evals/results/${suite}-ollama-latest.json`;
    const rows = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).rows : [];
    mkdirSync(dir, { recursive: true });
    const answered = rows.filter((r: any) => r.usage.calls > 0)
        .map((r: any) => ({ ...r, suite, holdout, ...(holdout ? { failures: [], trace: [] } : {}) }));
    writeFileSync(`${dir}/${suite}-${id}.json`, JSON.stringify(answered));
    if (!answered.length) throw new Error('the model never replied');
} else if (command === 'summary') {
    const dir = args[1];
    const rows: ShardRow[] = existsSync(dir)
        ? readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))
        : [];
    const { ok, lines } = summarize(shards(scope(args[0]), process.env.ONLY_CASES), rows);
    console.log(lines.join('\n'));
    if (process.env.GITHUB_STEP_SUMMARY) {
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${process.env.OLLAMA_MODEL}\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
    }
    process.exitCode = ok ? 0 : 1;
} else {
    throw new Error(`unknown command: ${command}`);
}
