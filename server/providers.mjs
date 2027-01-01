// Turns the app's neutral messages into requests for a local Ollama.
// Only local models are supported, so running the app never costs money.
// System prompts and tool definitions live here, not in the request from the browser.
import { readFileSync } from 'node:fs';

const load = name => JSON.parse(readFileSync(new URL(`../src/agent/${name}.json`, import.meta.url), 'utf8'));
const TOOLS = load('tools');
const PROMPTS = load('prompts');

export const config = () => ({
    ollamaUrl: process.env.OLLAMA_URL || 'http://127.0.0.1:11434',
    ollamaModel: process.env.OLLAMA_MODEL || 'qwen3:8b',
});

export class ProviderError extends Error {}

async function post(url, body, signal) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.any([AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS) || 600_000), ...(signal ? [signal] : [])]),
    }).catch(() => {
        throw new ProviderError('could not reach the model server');
    });
    if (!response.ok) {
        // The upstream body can echo request details, so only the status is passed on.
        throw new ProviderError(`model server returned ${response.status}`);
    }
    return readOllama(await response.text());
}

// Ollama streams one JSON object per line. Streaming matters: Node's fetch gives up if the
// response has not started within five minutes, which a slow machine can easily exceed.
export function readOllama(body) {
    const message = { role: 'assistant', content: '' };
    let last = {};
    for (const line of body.split('\n').filter(l => l.trim())) {
        last = JSON.parse(line);
        if (last.error) throw new Error('model server reported an error');
        const part = last.message ?? {};
        message.content += part.content ?? '';
        if (part.thinking) message.thinking = (message.thinking ?? '') + part.thinking;
        if (part.tool_calls) message.tool_calls = [...(message.tool_calls ?? []), ...part.tool_calls];
    }
    // Some models write their reasoning into the reply even with thinking off. Replaying it
    // on every turn overflows the context window and pushes the instruction out.
    const end = message.content.lastIndexOf('</think>');
    if (end >= 0) {
        message.thinking = (message.thinking ?? '') + message.content.slice(0, end);
        message.content = message.content.slice(end + '</think>'.length).trim();
    }
    return { ...last, message };
}

export function ollamaRequest(role, messages, model) {
    return {
        model,
        stream: true,
        // With thinking off the small model got tool calls wrong. OLLAMA_THINK=0 turns it off.
        think: process.env.OLLAMA_THINK !== '0',
        // The server's default of 4096 tokens is too small for a conversation with tool results.
        options: { num_ctx: Number(process.env.OLLAMA_NUM_CTX) || 16384 },
        tools: TOOLS[role].map(({ name, description, input_schema }) => ({
            type: 'function',
            function: { name, description, parameters: input_schema },
        })),
        messages: [{ role: 'system', content: PROMPTS[role] }].concat(messages.flatMap(m => {
            if (m.role === 'user') return [{ role: 'user', content: m.text }];
            if (m.role === 'assistant') {
                const { thinking, ...sent } = m.raw;
                return [sent];
            }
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
        usage: { input: data.prompt_eval_count ?? 0, output: data.eval_count ?? 0, thinkingChars: message.thinking?.length ?? 0 },
        stop: data.done_reason === 'length' ? 'truncated' : toolCalls.length ? 'tool_use' : 'end',
    };
}

export async function complete(role, messages, signal) {
    const c = config();
    return ollamaCompletion(await post(`${c.ollamaUrl}/api/chat`, ollamaRequest(role, messages, c.ollamaModel), signal));
}
