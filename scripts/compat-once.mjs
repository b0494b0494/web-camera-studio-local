// TEMPORARY, for the P2 pull request only: remove together with its step in ci.yml before merging.
// Recordings saved by the previous build must be readable by this one, and the other way round.
//   node scripts/compat-once.mjs <previous build's project dir>
import { setTimeout as sleep } from 'node:timers/promises';
import { preview } from 'vite';
import { launch } from './cdp.mjs';

const previous = process.argv[2];
const page = await launch();
const problems = [];
let answer = '';
page.on('Runtime.exceptionThrown', e => problems.push(e.exceptionDetails.exception?.description));
page.on('Page.javascriptDialogOpening', ({ type }) =>
    page.send('Page.handleJavaScriptDialog', { accept: true, promptText: type === 'prompt' ? answer : undefined }));
await page.send('Runtime.enable');
await page.send('Page.enable');

const id = name => `document.getElementById('${name}')`;
const names = `[...document.querySelectorAll('.library-name')].map(n => n.textContent).sort()`;

async function visit(root, expected, save) {
    const server = await preview({
        root, configFile: false, logLevel: 'warn',
        preview: { host: '127.0.0.1', port: 4318, strictPort: true },
    });
    try {
        await page.send('Page.navigate', { url: 'http://127.0.0.1:4318/' });
        await sleep(500);
        await page.until(`document.readyState === 'complete' && ${id('startBtn')}?.getClientRects().length > 0`, `app of ${root}`);
        await page.until(`JSON.stringify(${names}) === '${JSON.stringify(expected)}'`, `${root} to list ${expected}`);
        if (save) {
            await page.click(id('startBtn'));
            await page.until(`!${id('stopBtn')}.disabled`, 'recording');
            await sleep(1500);
            await page.click(id('stopBtn'));
            await page.until(`${id('stopBtn')}.disabled && ${id('saveBtn')}.getClientRects().length > 0`, 'stopped');
            answer = save;
            await page.click(id('saveBtn'));
            await page.until(`${names}.includes('${save}')`, `${save} saved`);
        }
        const types = await page.evaluate(`Promise.all([...document.querySelectorAll('.library-preview')]
            .map(v => fetch(v.src).then(r => r.blob()).then(b => b.size > 0 && b.type.startsWith('video/'))))`);
        if (types.includes(false)) throw new Error(`${root}: a stored video is empty or not a video`);
        console.log(`ok ${root}: ${await page.evaluate(names)}`);
    } finally {
        server.httpServer.closeAllConnections();
        await new Promise(resolve => server.httpServer.close(resolve));
    }
}

try {
    await visit(previous, [], 'from-previous');
    await visit('.', ['from-previous'], 'from-current');
    await visit(previous, ['from-current', 'from-previous']);
    if (problems.length) throw new Error(problems.join('\n'));
} finally {
    await page.close();
}
