// Local relay between the browser app and the model. Keeps the API key off the page.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { complete, config, ProviderError } from './providers.mjs';

const MAX_BODY = 256 * 1024;
const MAX_PER_MINUTE = 60;
const DEFAULT_ORIGINS = ['localhost', '127.0.0.1'].flatMap(h => [`http://${h}:3000`, `http://${h}:8080`]);

async function readJson(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY) throw Object.assign(new Error('request too large'), { status: 413 });
        chunks.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        throw Object.assign(new Error('invalid JSON'), { status: 400 });
    }
}

export function createAgentServer({
    origins = process.env.ALLOWED_ORIGINS?.split(',') ?? DEFAULT_ORIGINS,
    run = complete,
} = {}) {
    let recent = [];
    return createServer(async (request, response) => {
        const send = (status, body) => {
            response.writeHead(status, { 'content-type': 'application/json', 'x-content-type-options': 'nosniff' });
            response.end(JSON.stringify(body));
        };
        try {
            const origin = request.headers.origin;
            if (origin && !origins.includes(origin)) return send(403, { error: 'origin not allowed' });
            if (request.method === 'GET' && request.url === '/api/agent/status') {
                const c = config();
                return send(200, {
                    providers: [
                        { name: 'anthropic', model: c.anthropicModel, available: Boolean(c.anthropicKey) },
                        { name: 'ollama', model: c.ollamaModel, available: await ollamaUp(c.ollamaUrl) },
                    ],
                });
            }
            const provider = /^\/api\/agent\/(anthropic|ollama)$/.exec(request.url ?? '')?.[1];
            if (request.method !== 'POST' || !provider) return send(404, { error: 'not found' });
            // The custom header forces a CORS preflight, which this server never approves.
            if (request.headers['x-studio-agent'] !== '1' || !request.headers['content-type']?.startsWith('application/json')) {
                return send(403, { error: 'missing headers' });
            }
            const now = Date.now();
            recent = recent.filter(t => now - t < 60_000);
            if (recent.length >= MAX_PER_MINUTE) return send(429, { error: 'too many requests' });
            recent.push(now);

            const { role, messages } = await readJson(request);
            if (!['planner', 'reviewer'].includes(role) || !Array.isArray(messages) || !messages.length || messages.length > 80) {
                return send(400, { error: 'invalid request' });
            }
            const abort = new AbortController();
            response.on('close', () => abort.abort());
            send(200, await run(provider, role, messages, abort.signal));
        } catch (error) {
            if (error.status) return send(error.status, { error: error.message });
            console.error('agent request failed:', error.message);
            send(502, { error: error instanceof ProviderError ? error.message : 'agent request failed' });
        }
    });
}

async function ollamaUp(url) {
    try {
        return (await fetch(`${url}/api/version`, { signal: AbortSignal.timeout(800) })).ok;
    } catch {
        return false;
    }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = Number(process.env.PORT || 8787);
    const host = process.env.HOST || '127.0.0.1';
    createAgentServer().listen(port, host, () => console.log(`agent server on http://${host}:${port}`));
}
