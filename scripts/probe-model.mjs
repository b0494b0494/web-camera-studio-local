// One request, to see whether "think: false" is honoured and how fast the model is.
import { ollamaRequest, readOllama } from '../server/providers.mjs';

const request = ollamaRequest('planner', [{ role: 'user', text: '最初の3秒を切って (動画は20秒)' }], process.env.OLLAMA_MODEL || 'qwen3:8b');
const response = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', body: JSON.stringify(request) });
const data = readOllama(await response.text());
console.log(JSON.stringify({
    thinkRequested: request.think,
    thinkingChars: data.message.thinking?.length ?? 0,
    contentChars: data.message.content.length,
    toolCalls: data.message.tool_calls?.map(c => c.function?.name) ?? [],
    outputTokens: data.eval_count,
    tokensPerSecond: Number((data.eval_count / (data.eval_duration / 1e9)).toFixed(2)),
}));
