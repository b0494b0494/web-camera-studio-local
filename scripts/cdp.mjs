// The smallest Chrome DevTools Protocol client the browser check needs. Node built-ins only.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CANDIDATES = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
];
const FLAGS = [
    '--headless=new',
    '--remote-debugging-port=0',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
];
const KEYS = { Enter: [13, '\r'], ArrowRight: [39] };

export async function launch() {
    const binary = CANDIDATES.find(path => path && existsSync(path));
    if (!binary) throw new Error('Chrome not found; set CHROME to its path');
    const profile = mkdtempSync(join(tmpdir(), 'browser-check-'));
    const chrome = spawn(binary, [...FLAGS, `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const close = async () => {
        if (chrome.exitCode === null && chrome.signalCode === null) {
            const exited = new Promise(resolve => chrome.once('exit', resolve));
            chrome.kill();
            await exited;
        }
        rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    };

    try {
        const port = await new Promise((resolve, reject) => {
            let log = '';
            const timer = setTimeout(() => reject(new Error(`Chrome did not start:\n${log}`)), 30_000);
            chrome.stderr.on('data', chunk => {
                log += chunk;
                const match = log.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
                if (match) (clearTimeout(timer), resolve(match[1]));
            });
            chrome.once('exit', code => reject(new Error(`Chrome exited with ${code}:\n${log}`)));
        });
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        return { ...(await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl)), close };
    } catch (error) {
        await close();
        throw error;
    }
}

async function connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(new Error('cannot connect to Chrome'));
    });
    let nextId = 0;
    const pending = new Map();
    const listeners = new Map();
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.id === undefined) return listeners.get(message.method)?.(message.params);
        if (!pending.has(message.id)) return; // it already timed out
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
    };

    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = ++nextId;
            // A page promise that never settles must fail the check, not hang it.
            const timer = setTimeout(() => (pending.delete(id), reject(new Error(`no answer to ${method}`))), 30_000);
            pending.set(id, {
                resolve: value => (clearTimeout(timer), resolve(value)),
                reject: error => (clearTimeout(timer), reject(error)),
            });
            socket.send(JSON.stringify({ id, method, params }));
        });

    const evaluate = async expression => {
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    };

    const until = async (expression, label = expression) => {
        const end = Date.now() + 20_000;
        while (Date.now() < end) {
            if (await evaluate(expression)) return;
            await sleep(100);
        }
        throw new Error(`timed out waiting for: ${label}`);
    };

    const press = async key => {
        const [windowsVirtualKeyCode, text] = KEYS[key];
        const event = { key, code: key, windowsVirtualKeyCode };
        await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...event });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    };

    /** A real mouse click at the centre of the element that `expression` evaluates to. */
    const click = async expression => {
        await until(`Boolean(${expression})`, `element ${expression}`);
        const { x, y } = await evaluate(`(() => {
            const el = ${expression};
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        })()`);
        for (const type of ['mousePressed', 'mouseReleased']) {
            await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
        }
    };

    return { send, on: (method, listener) => listeners.set(method, listener), evaluate, until, press, click };
}
