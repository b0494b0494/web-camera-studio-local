/** UI for the AI editor. Model text is only ever set through textContent. */
import { renderPlan } from '../media/render.ts';
import { readVideoInfo } from '../media/video-info.ts';
import { httpProvider, providerStatus, type ProviderStatus } from '../agent/http-provider.ts';
import { runAgent, type TraceEntry } from '../agent/loop.ts';
import { emptyPlan, type EditPlan } from '../domain/edit-plan.ts';

export interface PanelHost {
    save(blob: Blob, name: string): Promise<void>;
}

const PRIVACY: Record<ProviderStatus['name'], string> = {
    anthropic: '指示文、動画の長さ・大きさ・明るさの数値、編集プランが Anthropic に送られます。映像と音声は送られません。',
    ollama: 'ローカルの Ollama で処理します。',
};

export function setupAgentPanel(host: PanelHost): void {
    const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
    const section = byId('agentSection');
    const playback = byId<HTMLVideoElement>('playback');
    if (!section || !playback) return;

    const select = byId<HTMLSelectElement>('agentProvider');
    const instruction = byId<HTMLTextAreaElement>('agentInstruction');
    const status = byId('agentStatus');
    const trace = byId('agentTrace');
    const planView = byId('agentPlan');
    const result = byId('agentResult');
    const resultVideo = byId<HTMLVideoElement>('agentResultVideo');
    const button = (id: string) => byId<HTMLElement & { disabled: boolean }>(id);
    const run = button('agentRunBtn');
    const cancel = button('agentCancelBtn');
    const exportButton = button('agentExportBtn');

    let plan: EditPlan = emptyPlan();
    let source = '';
    let output: Blob | null = null;
    let controller: AbortController | null = null;

    const reset = () => {
        controller?.abort();
        plan = emptyPlan();
        output = null;
        trace.replaceChildren();
        planView.hidden = true;
        result.hidden = true;
        exportButton.disabled = true;
        status.textContent = '';
    };

    const busy = (value: boolean) => {
        run.disabled = value;
        cancel.disabled = !value;
    };

    const addTrace = (entry: TraceEntry) => {
        const item = document.createElement('li');
        item.textContent = `${entry.ok ? '✓' : '✗'} [${entry.kind}] ${entry.detail}`;
        trace.append(item);
    };

    const showPrivacy = () => {
        byId('agentPrivacy').textContent = PRIVACY[select.value as ProviderStatus['name']] ?? '';
    };

    playback.addEventListener('loadedmetadata', () => {
        if (playback.src !== source) {
            source = playback.src;
            reset();
        }
        section.style.display = 'block';
        providerStatus()
            .then(providers => {
                const chosen = select.value;
                select.replaceChildren(...providers.map(p => {
                    const option = new Option(`${p.name} (${p.model})${p.available ? '' : ' - 未設定'}`, p.name);
                    option.disabled = !p.available;
                    return option;
                }));
                select.value = providers.find(p => p.available && p.name === chosen)?.name
                    ?? providers.find(p => p.available)?.name ?? '';
                run.disabled = !select.value;
                showPrivacy();
            })
            .catch(() => {
                run.disabled = true;
                status.textContent = 'エージェントサーバーに接続できません。`npm run agent` を実行してください。';
            });
    });
    select.addEventListener('change', showPrivacy);

    /** Runs one cancellable step and reports its failure in the status line. */
    const step = async (label: string, work: (signal: AbortSignal) => Promise<void>) => {
        controller = new AbortController();
        busy(true);
        exportButton.disabled = true;
        status.textContent = label;
        try {
            await work(controller.signal);
        } catch (error) {
            status.textContent = controller.signal.aborted ? '中止しました。' : `失敗: ${(error as Error).message}`;
        } finally {
            busy(false);
            exportButton.disabled = Boolean(planView.hidden);
        }
    };

    run.addEventListener('click', () => {
        const text = instruction.value.trim();
        if (!text || !select.value || run.disabled) return;
        void step('考えています…', async signal => {
            trace.replaceChildren();
            const outcome = await runAgent({
                instruction: text,
                video: await readVideoInfo(source),
                plan,
                provider: httpProvider(select.value as ProviderStatus['name']),
                signal,
                onTrace: addTrace,
            });
            signal.throwIfAborted();
            if (outcome.status === 'refused' || outcome.status === 'failed') throw new Error(outcome.summary);
            plan = outcome.plan;
            output = null;
            result.hidden = true;
            planView.textContent = JSON.stringify(plan, null, 2);
            planView.hidden = false;
            status.textContent = outcome.status === 'ok'
                ? outcome.summary
                : `確認が必要です: ${outcome.summary}`;
        });
    });

    exportButton.addEventListener('click', () => {
        if (exportButton.disabled) return;
        void step('書き出し中です。このタブを表示したままにしてください…', async signal => {
            output = await renderPlan(source, plan, signal);
            resultVideo.src = URL.createObjectURL(output);
            result.hidden = false;
            status.textContent = '書き出しました。';
        });
    });

    cancel.addEventListener('click', () => controller?.abort());
    byId('agentResetBtn').addEventListener('click', reset);
    byId('agentSaveBtn').addEventListener('click', () => {
        if (!output) return;
        host.save(output, `AI edit ${new Date().toLocaleString()}`)
            .then(() => (status.textContent = 'ライブラリに保存しました。'))
            .catch(() => (status.textContent = '保存に失敗しました。'));
    });
    byId('agentDownloadBtn').addEventListener('click', () => {
        if (!output) return;
        const a = document.createElement('a');
        a.href = resultVideo.src;
        a.download = `edited_${Date.now()}.${output.type.includes('mp4') ? 'mp4' : 'webm'}`;
        a.click();
    });
}
