import type { Caption, EditPlan } from '../domain/edit-plan.ts';
import { loadVideo, seek } from './video-info.ts';

const FONT_SCALE = { small: 0.045, medium: 0.07, large: 0.11 } as const;
const BASELINE = { top: 0.12, center: 0.5, bottom: 0.9 } as const;

export const cssFilter = ({ brightness, contrast, saturation }: EditPlan['filters']): string =>
    `brightness(${1 + brightness / 100}) contrast(${1 + contrast / 100}) saturate(${1 + saturation / 100})`;

export function drawCaption(ctx: CanvasRenderingContext2D, caption: Caption, width: number, height: number): void {
    const size = Math.round(height * FONT_SCALE[caption.size]);
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, size / 8);
    ctx.strokeStyle = 'black';
    ctx.fillStyle = 'white';
    const y = height * BASELINE[caption.position];
    ctx.strokeText(caption.text, width / 2, y, width * 0.95);
    ctx.fillText(caption.text, width / 2, y, width * 0.95);
}

export interface RenderOptions {
    start?: number;
    end?: number;
    filters?: EditPlan['filters'];
    /** Draws on top of each frame. `time` is in seconds of the source video. */
    draw?: (ctx: CanvasRenderingContext2D, time: number, width: number, height: number) => void;
    signal?: AbortSignal;
}

/** Plays the range once and re-records it, with audio, filters and drawings burned in. */
export async function renderVideo(url: string, options: RenderOptions = {}): Promise<Blob> {
    const { filters, signal } = options;
    const video = await loadVideo(url);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas is not available');
    const hasFilter = Object.values(filters ?? {}).some(v => v !== 0);
    if (hasFilter && !('filter' in ctx)) throw new Error('This browser cannot apply colour filters on export.');

    const start = options.start ?? 0;
    const end = options.end ?? video.duration;
    const stream = canvas.captureStream(30);
    // Audio goes to the recorder only, not to the speakers.
    const audio = new AudioContext();
    const destination = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(destination);
    destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));

    const draw = () => {
        ctx.filter = hasFilter ? cssFilter(filters!) : 'none';
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.filter = 'none';
        options.draw?.(ctx, video.currentTime, canvas.width, canvas.height);
    };

    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
        .find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => {
        if (event.data.size > 0) chunks.push(event.data);
    };
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
        await seek(video, start);
        await audio.resume();
        draw();
        const stopped = new Promise<void>(resolve => (recorder.onstop = () => resolve()));
        await video.play();
        recorder.start();
        await new Promise<void>((resolve, reject) => {
            timer = setInterval(() => {
                if (signal?.aborted) return reject(signal.reason);
                // Hidden tabs throttle timers, which would record past the end of the trim.
                if (document.hidden) return reject(new Error('Export stopped because the tab was hidden.'));
                if (video.ended || video.currentTime >= end) return resolve();
                draw();
            }, 1000 / 30);
        });
        recorder.stop();
        await stopped;
        return new Blob(chunks, { type: recorder.mimeType });
    } finally {
        clearInterval(timer);
        video.pause();
        if (recorder.state !== 'inactive') recorder.stop();
        stream.getTracks().forEach(track => track.stop());
        await audio.close();
    }
}

export function renderPlan(url: string, plan: EditPlan, signal?: AbortSignal): Promise<Blob> {
    return renderVideo(url, {
        start: plan.trim?.start,
        end: plan.trim?.end,
        filters: plan.filters,
        signal,
        draw: (ctx, time, width, height) => plan.texts
            .filter(t => time >= t.start && time <= t.end)
            .forEach(t => drawCaption(ctx, t, width, height)),
    });
}
