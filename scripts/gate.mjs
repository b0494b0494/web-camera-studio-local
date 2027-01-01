// Runs the automated review layers in order and stops at the first failure.
//   node scripts/gate.mjs           all layers
//   node scripts/gate.mjs --quick   layers that need no build or network
import { spawnSync } from 'node:child_process';

const LAYERS = [
    ['L1 types', ['check']],
    ['L2 architecture and unit tests', ['test:run']],
    ['L3 eval (scripted)', ['eval', 'eval:reviewer']],
    ['L4 build and dependency audit', ['build', 'audit']],
];

const layers = process.argv.includes('--quick') ? LAYERS.slice(0, 3) : LAYERS;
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
