import type { VideoInfo } from '../domain/edit-plan.ts';

function once(video: HTMLVideoElement, event: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 15000);
        video.addEventListener(event, () => {
            clearTimeout(timer);
            resolve();
        }, { once: true });
    });
}

export async function seek(video: HTMLVideoElement, time: number): Promise<void> {
    const seeked = once(video, 'seeked');
    video.currentTime = time;
    await seeked;
}

/** Loads a detached video element. MediaRecorder output reports an infinite duration until it is scanned. */
export async function loadVideo(url: string): Promise<HTMLVideoElement> {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.playsInline = true;
    const loaded = once(video, 'loadeddata');
    video.src = url;
    await loaded;
    await ensureDuration(video);
    return video;
}

export async function ensureDuration(video: HTMLVideoElement): Promise<void> {
    if (video.duration !== Infinity) return;
    await seek(video, 1e101);
    await seek(video, 0);
}

export async function readVideoInfo(url: string, samples = 3): Promise<VideoInfo> {
    const video = await loadVideo(url);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 36;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('canvas is not available');
    const brightness: VideoInfo['brightness'] = [];
    for (let i = 0; i < samples; i++) {
        const time = (video.duration * (i + 0.5)) / samples;
        await seek(video, time);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let sum = 0;
        for (let p = 0; p < data.length; p += 4) sum += 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        brightness.push({ time: Math.round(time * 10) / 10, luma: Math.round(sum / (data.length / 4)) });
    }
    return {
        duration: Math.round(video.duration * 100) / 100,
        width: video.videoWidth,
        height: video.videoHeight,
        brightness,
    };
}
