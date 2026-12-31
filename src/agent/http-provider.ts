import type { Completion, Provider } from './ports.ts';

export interface ProviderStatus {
    name: 'anthropic' | 'ollama';
    model: string;
    available: boolean;
}

const HEADERS = { 'content-type': 'application/json', 'x-studio-agent': '1' };

export async function providerStatus(): Promise<ProviderStatus[]> {
    const response = await fetch('/api/agent/status');
    if (!response.ok) throw new Error('agent server is not running');
    return (await response.json()).providers;
}

export function httpProvider(name: ProviderStatus['name']): Provider {
    return {
        async complete(role, messages, signal): Promise<Completion> {
            const response = await fetch(`/api/agent/${name}`, {
                method: 'POST',
                headers: HEADERS,
                body: JSON.stringify({ role, messages }),
                signal,
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(body.error ?? `agent server returned ${response.status}`);
            return body;
        },
    };
}
