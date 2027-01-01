// Runs the automated review layers in order and stops at the first failure.
//   node scripts/gate.mjs             layers L0 to L4
//   node scripts/gate.mjs --quick     layers that need no build or network
//   node scripts/gate.mjs --browser   adds L5, which needs Chrome (always on in CI)
import { spawnSync } from 'node:child_process';

const LAYERS = [
    ['L0 dependency policy', ['deps:check']],
    ['L1 types', ['check']],
    ['L2 architecture and unit tests', ['test:run']],
    ['L3 eval (scripted)', ['eval', 'eval:reviewer']],
    ['L4 build and dependency audit', ['build', 'audit']],
];

if (process.argv.includes('--browser')) LAYERS.push(['L5 browser', ['test:browser']]);
const layers = process.argv.includes('--quick') ? LAYERS.slice(0, 4) : LAYERS;
for (const [layer, scripts] of layers) {
    for (const script of scripts) {
        const result = spawnSync('npm', ['run', '--silent', script], { encoding: 'utf8' });
        if (result.status !== 0) {
            console.error(`${layer}: FAIL (npm run ${script})\n${`${result.stdout}${result.stderr}`.slice(-4000)}`);
            process.exit(1);
        }
    }
    console.log(`${layer}: ok`);
}
