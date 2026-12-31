export interface ToolCall {
    id: string;
    name: string;
    input: unknown;
}

export interface ToolResult {
    id: string;
    name: string;
    content: string;
    isError: boolean;
}

export type Message =
    | { role: 'user'; text: string }
    /** `raw` is the provider's own content, replayed unchanged on the next turn. */
    | { role: 'assistant'; text: string; toolCalls: ToolCall[]; raw?: unknown }
    | { role: 'tool'; results: ToolResult[] };

export interface Completion {
    text: string;
    toolCalls: ToolCall[];
    raw?: unknown;
    stop: 'tool_use' | 'end' | 'refusal' | 'truncated';
    usage?: { input: number; output: number };
}

export interface Provider {
    complete(role: 'planner' | 'reviewer', messages: Message[], signal?: AbortSignal): Promise<Completion>;
}
