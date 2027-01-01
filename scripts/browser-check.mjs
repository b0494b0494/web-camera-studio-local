// L5: drives the built app in headless Chrome. Run `npm run build` first.
// The checks use ids, visible text and standard element properties only, never a UI library's tags,
// so the same file has to pass before and after a library is replaced.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { preview } from 'vite';
import { launch } from './cdp.mjs';

// Runs in the page before the app does.
const PAGE_HELPERS = `
    const media = navigator.mediaDevices;
    window.__t = {
        constraints: [],
        downloads: [],
        visible: el => Boolean(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden',
        byText: (text, scope = document) =>
            [...scope.querySelectorAll('*')].filter(el => el.textContent.trim() === text && window.__t.visible(el)).pop(),
    };
    if (media) {
        const camera = media.getUserMedia.bind(media);
        media.getUserMedia = c => (window.__t.constraints.push(['camera', c]), camera(c));
        // Headless Chrome has no screen to share, so the fake camera stands in for it.
        media.getDisplayMedia = c => (window.__t.constraints.push(['screen', c]), camera({ video: true, audio: Boolean(c.audio) }));
    }
    const clickAnchor = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.__t.downloads.push(this.download);
        else clickAnchor.call(this);
    };
    addEventListener('securitypolicyviolation', e => console.error('CSP violation: ' + e.violatedDirective + ' ' + e.blockedURI));
`;

/** Answers the two relay routes the panel uses, so no server or model is needed. */
const stubRelay = {
    name: 'stub-relay',
    configurePreviewServer(server) {
        server.middlewares.use('/api/agent', (request, response) => {
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify(request.url === '/status'
                ? { providers: [{ name: 'ollama', model: 'stub', available: true }] }
                : { stop: 'refusal', text: '', toolCalls: [] }));
        });
    },
};

const id = name => `document.getElementById('${name}')`;
const text = (label, scope = 'document') => `window.__t.byText(${JSON.stringify(label)}, ${scope})`;
const visible = name => `window.__t.visible(${id(name)})`;

async function main() {
    if (!existsSync('dist/index.html')) throw new Error('dist/ is missing: run `npm run build` first');
    const csp = readFileSync('nginx.conf', 'utf8').match(/Content-Security-Policy "([^"]+)"/)?.[1];
    assert.ok(csp, 'nginx.conf has no Content-Security-Policy');

    const server = await preview({
        logLevel: 'warn',
        plugins: [stubRelay],
        preview: { host: '127.0.0.1', port: 4317, proxy: {}, headers: { 'Content-Security-Policy': csp } },
    });
    const origin = new URL(server.resolvedUrls.local[0]).origin;
    let page;
    try {
        page = await launch();
        await run(page, origin);
    } finally {
        await page?.close();
        server.httpServer.closeAllConnections();
        await new Promise(resolve => server.httpServer.close(resolve));
    }
}

async function run(page, origin) {
    const { send, on, evaluate, until, press, click } = page;
    const problems = [];
    const dialogs = [];
    let promptAnswer = '';

    on('Runtime.exceptionThrown', e => problems.push(`exception: ${e.exceptionDetails.exception?.description}`));
    on('Runtime.consoleAPICalled', e => {
        if (e.type === 'error') problems.push(`console.error: ${e.args.map(a => a.value ?? a.description).join(' ')}`);
    });
    on('Network.requestWillBeSent', ({ request: { url } }) => {
        if (!url.startsWith(`${origin}/`) && !/^(blob|data):/.test(url)) problems.push(`request to another host: ${url}`);
    });
    on('Network.responseReceived', ({ response: { url, status } }) => {
        if (status >= 400 && !url.endsWith('/favicon.ico')) problems.push(`HTTP ${status}: ${url}`);
    });
    on('Page.javascriptDialogOpening', ({ message, type }) => {
        dialogs.push(message);
        send('Page.handleJavaScriptDialog', { accept: true, promptText: type === 'prompt' ? promptAnswer : undefined });
    });

    for (const domain of ['Runtime', 'Network', 'Page']) await send(`${domain}.enable`);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HELPERS });

    const load = async () => {
        await send('Page.navigate', { url: `${origin}/` });
        await until(`document.readyState === 'complete' && window.__t.visible(window.__t.byText('Start Recording'))`, 'the app');
    };
    const record = async start => {
        await start();
        await until(`!${id('stopBtn')}.disabled && ${id('startBtn')}.disabled`, 'recording to start');
        await sleep(1500);
        await click(id('stopBtn'));
        await until(`${id('stopBtn')}.disabled && !${id('startBtn')}.disabled && ${visible('saveBtn')}`, 'recording to stop');
    };
    const dialog = async message => {
        const end = Date.now() + 20_000;
        while (!dialogs.includes(message) && Date.now() < end) await sleep(100);
        assert.ok(dialogs.includes(message), `expected the dialog "${message}", saw ${JSON.stringify(dialogs)}`);
        dialogs.length = 0;
    };
    const step = async (name, work) => {
        try {
            await work();
        } catch (error) {
            throw new Error(`${name}: ${error.message}\n${[...problems, ...dialogs.map(d => `dialog: ${d}`)].join("\n")}\n${JSON.stringify(await evaluate(`[window.__t.constraints, document.getElementById("startBtn").disabled, document.getElementById("stopBtn").disabled]`))}`);
        }
        console.log(`  ok ${name}`);
    };

    // The real store class in a real IndexedDB, on a page of this origin that does not run the app.
    await step('record store contract', async () => {
        await send('Page.navigate', { url: `${origin}/api/agent/status` });
        await until(`location.pathname === '/api/agent/status' && document.readyState === 'complete'`, 'a blank page');
        const source = stripTypeScriptTypes(readFileSync('src/storage/record-store.ts', 'utf8')).replace(/^export /gm, '');
        assert.deepEqual(await evaluate(`(async () => {
            ${source}
            const done = request => new Promise((resolve, reject) => {
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            // A database that exists without the wanted store, as another version of the app could leave it.
            const other = indexedDB.open('contract', 3);
            other.onupgradeneeded = () => other.result.createObjectStore('other');
            (await done(other)).close();

            const store = new IndexedDbStore('contract', 'records');
            const missing = await store.get('a');
            await store.set('a', { n: 1, blob: new Blob(['xy'], { type: 'video/webm' }) });
            await store.set('b', { n: 2 });
            await store.set('b', { n: 3 });
            const a = await store.get('a');
            const all = (await store.getAll()).map(v => v.n);
            const refused = await store.set('c', { f: () => 0 }).then(() => 'stored', error => error.name);
            await store.delete('a');
            const afterDelete = (await store.getAll()).length;
            await store.clear();
            // Another connection can still upgrade while the store holds one.
            const upgraded = await done(indexedDB.open('contract', 10));
            upgraded.close();
            const afterUpgrade = await store.getAll();
            // A database that does not exist yet.
            const fresh = new IndexedDbStore('fresh', 'records');
            await fresh.set('k', 'v');
            if (await fresh.get('k') !== 'v') throw new Error('fresh database');
            return [missing, a.blob.type, await a.blob.text(), all, refused, afterDelete, afterUpgrade];
        })()`), [null, 'video/webm', 'xy', [1, 3], 'DataCloneError', 1, []]);

        // The database as localforage leaves it: a second store it uses to probe Blob support.
        await evaluate(`new Promise((resolve, reject) => {
            const open = indexedDB.open('WebCameraStudio', 2);
            open.onupgradeneeded = () => {
                open.result.createObjectStore('web-camera-studio-recordings');
                open.result.createObjectStore('local-forage-detect-blob-support');
            };
            open.onerror = () => reject(open.error);
            open.onsuccess = () => (open.result.close(), resolve(true));
        })`);
    });

    await step('initial state', async () => {
        await load();
        assert.equal(await evaluate(`${id('stopBtn')}.disabled`), true);
        for (const hidden of ['playBtn', 'saveBtn', 'downloadBtn', 'editingSection', 'screenOptions', 'agentSection']) {
            assert.equal(await evaluate(visible(hidden)), false, `${hidden} is visible`);
        }
        await until(`${id('videoSelect')}.children.length > 1 && ${id('audioSelect')}.children.length > 1`, 'device list');
        await until(text('No saved recordings yet'), 'empty library message');
    });

    await step('chosen camera and microphone reach the recorder', async () => {
        const chosen = await evaluate(`['videoSelect', 'audioSelect'].map(name => {
            const select = document.getElementById(name);
            const option = [...select.children].find(o => o.value);
            select.value = option.value;
            return option.value;
        })`);
        await record(() => click(id('startBtn')));
        const [kind, constraints] = await evaluate(`window.__t.constraints.at(-1)`);
        assert.equal(kind, 'camera');
        assert.deepEqual([constraints.video.deviceId.exact, constraints.audio.deviceId.exact], chosen);
    });

    await step('recording from the keyboard', async () => {
        await record(async () => {
            await evaluate(`${id('startBtn')}.focus()`);
            await press('Enter');
        });
        await until(`${visible('editingSection')} && ${visible('agentSection')}`, 'editing and AI sections');
        assert.equal(await evaluate(visible('preview')), false);
    });

    await step('filters: slider by keyboard, then apply', async () => {
        await evaluate(`${id('brightness')}.focus()`);
        await press('ArrowRight');
        await until(`Number(${id('brightness')}.value) === 1 && ${id('brightnessValue')}.textContent === '1'`, 'slider value');
        await click(id('applyEditsBtn'));
        await until(`${id('playback')}.style.filter.includes('brightness(1.01)')`, 'preview filter');
    });

    await step('AI panel', async () => {
        await until(`!${id('agentRunBtn')}.disabled`, 'provider list');
        assert.equal(await evaluate(`${id('agentCancelBtn')}.disabled && ${id('agentExportBtn')}.disabled`), true);
        await evaluate(`${id('agentInstruction')}.value = 'trim it'`);
        await click(id('agentRunBtn'));
        await until(`${id('agentStatus')}.textContent.startsWith('失敗') && ${id('agentCancelBtn')}.disabled`, 'refusal shown');
    });

    await step('tabs by mouse and keyboard, then trim', async () => {
        await click(text('Trimming'));
        await until(`${visible('applyTrimBtn')} && !${visible('applyEditsBtn')}`, 'trimming tab');
        await press('ArrowRight');
        await until(`${visible('addTextOverlayBtn')} && !${visible('applyTrimBtn')}`, 'overlay tab by keyboard');
        await click(text('Trimming'));
        await until(`${visible('applyTrimBtn')} && ${id('trimDuration')}.textContent !== '00:00'`, 'duration');
        const before = await evaluate(`${id('playback')}.src`);
        await click(id('applyTrimBtn'));
        // The page changes height when the new video's size arrives, which would move what is clicked next.
        await until(`${id('playback')}.src !== ${JSON.stringify(before)} && ${id('playback')}.videoWidth > 0 && !${id('applyTrimBtn')}.disabled`, 'trimmed video');
    });

    await step('overlays: add as text, not HTML, and apply', async () => {
        await click(text('Overlays'));
        await until(visible('addTextOverlayBtn'), 'overlay tab');
        promptAnswer = '<b>bold</b>';
        await click(id('addTextOverlayBtn'));
        await until(`${id('overlayList')}.textContent.includes('<b>bold</b>')`, 'overlay listed');
        assert.equal(await evaluate(`${id('overlayList')}.querySelector('b')`), null);
        dialogs.length = 0;
        await click(id('applyOverlaysBtn'));
        await dialog('Overlays applied successfully!');
        await click(text('Remove', id('overlayList')));
        await until(text('No overlays added yet', id('overlayList')), 'overlay removed');
    });

    const name = '<img src=x onerror=alert(1)>';
    const names = `[...document.querySelectorAll('.library-name')].map(n => n.textContent)`;
    await step('save, download and reload', async () => {
        promptAnswer = name;
        await click(id('saveBtn'));
        await dialog('Video saved to library!');
        await until(`${names}.includes(${JSON.stringify(name)})`, 'library item');
        assert.equal(await evaluate(`document.querySelector('.library-name img')`), null);
        await click(id('downloadBtn'));
        await until(`window.__t.downloads.some(f => /^recording_\\d+\\.webm$/.test(f))`, 'download of the recording');
        await load();
        await until(`${names}.includes(${JSON.stringify(name)})`, 'library item after reload');
    });

    // The stored format is what existing users have on disk; any storage code must keep it.
    await step('storage format stays readable both ways', async () => {
        const record = await evaluate(`new Promise((resolve, reject) => {
            const open = indexedDB.open('WebCameraStudio');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
                const db = open.result;
                const store = db.transaction('web-camera-studio-recordings', 'readwrite').objectStore('web-camera-studio-recordings');
                const keys = store.getAllKeys(), values = store.getAll();
                values.onsuccess = () => {
                    const [value] = values.result;
                    store.put({ id: 'video_1_seed', name: 'seeded', createdAt: 1, blob: new Blob(['x'], { type: 'video/webm' }) }, 'video_1_seed');
                    store.transaction.oncomplete = () => (db.close(), resolve({
                        key: keys.result[0], id: value.id, name: value.name,
                        isBlob: value.blob instanceof Blob, type: value.blob.type, createdAt: typeof value.createdAt,
                    }));
                };
            };
        })`);
        assert.equal(record.key, record.id);
        assert.deepEqual([record.name, record.isBlob, record.createdAt], [name, true, 'number']);
        assert.match(record.type, /^video\/webm/);
        await load();
        await until(`${names}.length === 2`, 'seeded item');
        assert.deepEqual(await evaluate(names), [name, 'seeded']);
    });

    await step('library download and delete', async () => {
        const item = `document.querySelectorAll('.library-item')[1]`;
        await click(text('Download', item));
        await until(`window.__t.downloads.includes('seeded.webm')`, 'download by name');
        await click(text('Delete', item));
        await dialog('Are you sure you want to delete this recording?');
        await until(`${names}.length === 1`, 'item removed');
        assert.equal(await evaluate(`Boolean(${text('No saved recordings yet')})`), false);
        await click(text('Delete', `document.querySelector('.library-item')`));
        await dialog('Are you sure you want to delete this recording?');
        await until(`${names}.length === 0 && ${text('No saved recordings yet')}`, 'empty library message again');
    });

    await step('screen recording options', async () => {
        await click(text('Screen Recording'));
        await until(`${visible('screenOptions')} && !${visible('deviceSelection')}`, 'screen options');
        await click(text('Include Microphone'));
        await until(`${id('includeMic')}.checked === false && ${id('includeAudio')}.checked === true`, 'checkbox');
        await evaluate(`window.__t.constraints.length = 0`);
        await record(() => click(id('startBtn')));
        const seen = await evaluate(`window.__t.constraints`);
        assert.deepEqual(seen.map(([kind, c]) => [kind, c.audio]), [['screen', true]]);
    });

    await step('no errors, CSP violations or outside requests', async () => {
        assert.deepEqual(problems, []);
    });
}

console.log('browser check');
await main();
