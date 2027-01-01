// PostToolUse hook: feed type errors back to the agent after a TypeScript edit.
import { spawnSync } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const file = JSON.parse(input || '{}').tool_input?.file_path ?? '';
if (!file.endsWith('.ts')) process.exit(0);

const result = spawnSync('npm', ['run', '--silent', 'check'], { encoding: 'utf8' });
if (result.status !== 0) {
    console.error(`Type check failed:\n${result.stdout}${result.stderr}`.slice(0, 4000));
    process.exit(2);
}
