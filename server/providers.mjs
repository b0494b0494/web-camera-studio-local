// Turns the app's neutral messages into Claude API or Ollama requests.
// System prompts and tool definitions live here, not in the request from the browser.
import { readFileSync } from 'node:fs';

const load = name => JSON.parse(readFileSync(new URL(`../src/agent/${name}.json`, import.meta.url), 'utf8'));
const TOOLS = load('tools');
const PROMPTS = load('prompts');

export const config = () => ({
    anthropicKey: process.env.ANTHROPIC_API_KEY || '',
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-opus-5-6',
    ollamaUrl: process.env.OLLAMA_URL || 'http://127.0.0.1:11434',
    ollamaModel: process.env.OLLAMA_MODEL || 'qwen3:8b',
});

export class ProviderError extends Error {}

async function post(url, headers, body, signal) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.any([AbortSignal.timeout(170_000), ...(signal ? [signal] : [])]),
    }).catch(() => {
        throw new ProviderError('could not reach the model server');
    });
    if (!response.ok) {
        // The upstream body can echo request details, so only the status is passed on.
        throw new ProviderError(`model server returned ${response.status}`);
    }
    return response.json();
}

export function anthropicRequest(role, messages, model) {
    return {
        model,
        max_tokens: 8000,
        output_config: { effort: 'medium' },
        fallbacks: 'default',
        system: [{ type: 'text', text: PROMPTS[role], cache_control: { type: 'ephemeral' } }],
        tools: TOOLS[role].map(tool => ({ ...tool, strict: true })),
        messages: messages.map(m => {
            if (m.role === 'user') return { role: 'user', content: m.text };
            if (m.role === 'assistant') return { role: 'assistant', content: m.raw };
            return {
                role: 'user',
                content: m.results.map(r => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, is_error: r.isError })),
            };
        }),
    };
}

export function anthropicCompletion(data) {
    const blocks = data.content ?? [];
    const stops = { tool_use: 'tool_use', end_turn: 'end', refusal: 'refusal' };
    return {
        text: blocks.filter(b => b.type === 'text').map(b => b.text).join('\n'),
        toolCalls: data.stop_reason === 'tool_use'
            ? blocks.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, input: b.input }))
            : [],
        raw: blocks,
        usage: {
            input: (data.usage?.input_tokens ?? 0) + (data.usage?.cache_read_input_tokens ?? 0) + (data.usage?.cache_creation_input_tokens ?? 0),
            output: data.usage?.output_tokens ?? 0,
        },
        stop: stops[data.stop_reason] ?? 'truncated',
    };
}

export function ollamaRequest(role, messages, model) {
    return {
        model,
        stream: false,
        tools: TOOLS[role].map(({ name, description, input_schema }) => ({
            type: 'function',
            function: { name, description, parameters: input_schema },
        })),
        messages: [{ role: 'system', content: PROMPTS[role] }].concat(messages.flatMap(m => {
            if (m.role === 'user') return [{ role: 'user', content: m.text }];
            if (m.role === 'assistant') return [m.raw];
            return m.results.map(r => ({ role: 'tool', tool_name: r.name, content: r.isError ? `ERROR: ${r.content}` : r.content }));
        })),
    };
}

export function ollamaCompletion(data) {
    const message = data.message ?? { role: 'assistant', content: '' };
    const toolCalls = (message.tool_calls ?? []).map((call, i) => ({
        id: `call_${Date.now()}_${i}`,
        name: call.function?.name,
        input: call.function?.arguments,
    }));
    return {
        text: message.content ?? '',
        toolCalls,
        raw: message,
        usage: { input: data.prompt_eval_count ?? 0, output: data.eval_count ?? 0 },
        stop: data.done_reason === 'length' ? 'truncated' : toolCalls.length ? 'tool_use' : 'end',
    };
}

export async function complete(provider, role, messages, signal) {
    const c = config();
    if (provider === 'anthropic') {
        if (!c.anthropicKey) throw new ProviderError('ANTHROPIC_API_KEY is not set');
        const headers = {
            'x-api-key': c.anthropicKey,
            'anthropic-version': '2023-06-01',
            'anthropic-beta': 'server-side-fallback-2026-07-01',
        };
        return anthropicCompletion(await post('https://api.anthropic.com/v1/messages', headers, anthropicRequest(role, messages, c.anthropicModel), signal));
    }
    return ollamaCompletion(await post(`${c.ollamaUrl}/api/chat`, {}, ollamaRequest(role, messages, c.ollamaModel), signal));
}
