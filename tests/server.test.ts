// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
// @ts-ignore - plain JavaScript module
import { createAgentServer } from '../server/agent-server.mjs';
// @ts-ignore - plain JavaScript module
import { anthropicRequest, anthropicCompletion, ollamaRequest } from '../server/providers.mjs';

const run = vi.fn(async () => ({ text: 'ok', toolCalls: [], stop: 'end' }));
const server = createAgentServer({ run: run as any });
let base = '';

beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

const post = (headers: Record<string, string>, body: unknown = { role: 'planner', messages: [{ role: 'user', text: 'hi' }] }) =>
    fetch(`${base}/api/agent/anthropic`, { method: 'POST', headers, body: JSON.stringify(body) });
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

    it('builds requests with server-owned tools and replays model content unchanged', () => {
        const raw = [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'tool_use', id: '1', name: 'finish', input: {} }];
        const messages = [
            { role: 'user', text: 'u' },
            { role: 'assistant', text: '', toolCalls: [], raw },
            { role: 'tool', results: [{ id: '1', name: 'finish', content: 'no', isError: true }] },
        ];
        const request = anthropicRequest('planner', messages, 'm');
        expect(request.messages[1].content).toBe(raw);
        expect(request.messages[2].content[0]).toMatchObject({ tool_use_id: '1', is_error: true });
        expect(request.tools.every((t: any) => t.strict && t.input_schema.additionalProperties === false)).toBe(true);
        expect(ollamaRequest('reviewer', [messages[0]], 'm').messages[0].role).toBe('system');
    });

    it('exposes tool calls only on a complete tool_use stop', () => {
        const content = [{ type: 'tool_use', id: '1', name: 'finish', input: {} }];
        expect(anthropicCompletion({ content, stop_reason: 'tool_use' }).toolCalls).toHaveLength(1);
        expect(anthropicCompletion({ content, stop_reason: 'max_tokens' })).toMatchObject({ toolCalls: [], stop: 'truncated' });
    });
});
