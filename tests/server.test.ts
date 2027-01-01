// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
// @ts-ignore - plain JavaScript module
import { createAgentServer } from '../server/agent-server.mjs';
// @ts-ignore - plain JavaScript module
import { ollamaRequest, ollamaCompletion, readOllama } from '../server/providers.mjs';

const run = vi.fn(async () => ({ text: 'ok', toolCalls: [], stop: 'end' }));
const server = createAgentServer({ run: run as any });
let base = '';

beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

const post = (headers: Record<string, string>, body: unknown = { role: 'planner', messages: [{ role: 'user', text: 'hi' }] }) =>
    fetch(`${base}/api/agent/ollama`, { method: 'POST', headers, body: JSON.stringify(body) });
const good = { 'content-type': 'application/json', 'x-studio-agent': '1' };

describe('agent server', () => {
    it('refuses other origins and requests that skip the preflight', async () => {
        expect((await post({ ...good, origin: 'https://evil.example' })).status).toBe(403);
        expect((await post({ 'content-type': 'text/plain' })).status).toBe(403);
        expect(run).not.toHaveBeenCalled();
    });

    it('validates the body and forwards good requests', async () => {
        expect((await post(good, { role: 'system', messages: [] })).status).toBe(400);
        expect((await post(good)).status).toBe(200);
        expect(run).toHaveBeenCalledOnce();
    });

    it('builds requests with server-owned tools and replays model messages unchanged', () => {
        const raw = { role: 'assistant', content: '', tool_calls: [{ function: { name: 'finish', arguments: {} } }] };
        const request = ollamaRequest('planner', [
            { role: 'user', text: 'u' },
            { role: 'assistant', text: '', toolCalls: [], raw },
            { role: 'tool', results: [{ id: '1', name: 'finish', content: 'no', isError: true }] },
        ], 'm');
        expect(request.messages[0].role).toBe('system');
        expect(request.messages[2]).toEqual(raw);
        expect(request.options.num_ctx).toBeGreaterThanOrEqual(16384);
        expect(request.messages[3]).toEqual({ role: 'tool', tool_name: 'finish', content: 'ERROR: no' });
        expect(request.tools.some((t: any) => t.function.name === 'finish')).toBe(true);
    });

    it('does not offer a paid provider', async () => {
        const response = await fetch(`${base}/api/agent/anthropic`, { method: 'POST', headers: good, body: '{}' });
        expect(response.status).toBe(404);
    });

    it('joins a streamed reply into one message', () => {
        const data: any = readOllama([
            { message: { content: 'a' } },
            { message: { content: 'b', tool_calls: [{ function: { name: 'finish', arguments: {} } }] } },
            { message: { content: '' }, done: true, done_reason: 'stop', eval_count: 3 },
        ].map(line => JSON.stringify(line)).join('\n'));
        expect(data.message.content).toBe('ab');
        expect(data.message.tool_calls).toHaveLength(1);
        expect(data.eval_count).toBe(3);
    });

    it('keeps leaked reasoning out of the reply and the history', () => {
        const data: any = readOllama(JSON.stringify({ message: { content: 'long reasoning </think>\n\nanswer' }, done: true }));
        expect(data.message.content).toBe('answer');
        expect(data.message.thinking).toBe('long reasoning ');
        const request = ollamaRequest('planner', [{ role: 'assistant', text: '', toolCalls: [], raw: data.message }], 'm');
        expect(request.messages[1]).not.toHaveProperty('thinking');
    });

    it('lets the model think unless OLLAMA_THINK is 0', () => {
        expect(ollamaRequest('planner', [], 'm').think).toBe(true);
        vi.stubEnv('OLLAMA_THINK', '0');
        expect(ollamaRequest('planner', [], 'm').think).toBe(false);
        vi.unstubAllEnvs();
    });

    it('reports a cut-off reply as truncated', () => {
        expect(ollamaCompletion({ message: { content: '' }, done_reason: 'length' }).stop).toBe('truncated');
    });
});
