// Stop hook: do not let the agent finish while the quick gate fails. Blocks once per stop.
import { spawnSync } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
if (JSON.parse(input || '{}').stop_hook_active) process.exit(0);
if (!spawnSync('git', ['status', '--porcelain', '--', 'src', 'server', 'tests', 'evals'], { encoding: 'utf8' }).stdout) process.exit(0);

const result = spawnSync('node', ['scripts/gate.mjs', '--quick'], { encoding: 'utf8' });
if (result.status !== 0) {
    console.error(`${result.stdout}${result.stderr}`);
    process.exit(2);
}
