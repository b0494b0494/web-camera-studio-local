import type { Caption, EditPlan, VideoInfo } from './edit-plan.ts';

const MAX_CAPTIONS = 10;
const MAX_CAPTION_LENGTH = 80;
const MIN_CLIP_SECONDS = 0.5;

type Input = Record<string, unknown>;

function num(input: Input, key: string, min: number, max: number): number {
    const value = input[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
        throw new Error(`${key} must be a number from ${min} to ${max}`);
    }
    return value;
}

function oneOf<T extends string>(input: Input, key: string, allowed: readonly T[]): T {
    const value = input[key];
    if (!allowed.includes(value as T)) throw new Error(`${key} must be one of ${allowed.join(', ')}`);
    return value as T;
}

function range(input: Input, duration: number): { start: number; end: number } {
    const start = num(input, 'start', 0, duration);
    // Models round durations, so allow a small overshoot and clamp it.
    const end = Math.min(num(input, 'end', 0, duration + 0.1), duration);
    if (end <= start) throw new Error('end must be greater than start');
    return { start, end };
}

/** Returns a new plan, or throws with a message the model can act on. */
export function applyTool(plan: EditPlan, name: string, raw: unknown, video: VideoInfo): EditPlan {
    if (typeof raw !== 'object' || raw === null) throw new Error('input must be an object');
    const input = raw as Input;
    switch (name) {
        case 'set_trim': {
            const trim = range(input, video.duration);
            if (trim.end - trim.start < MIN_CLIP_SECONDS) {
                throw new Error(`the kept range must be at least ${MIN_CLIP_SECONDS}s`);
            }
            return { ...plan, trim };
        }
        case 'clear_trim':
            return { ...plan, trim: null };
        case 'set_filters':
            return {
                ...plan,
                filters: {
                    brightness: num(input, 'brightness', -100, 100),
                    contrast: num(input, 'contrast', -100, 100),
                    saturation: num(input, 'saturation', -100, 100),
                },
            };
        case 'add_text': {
            const text = input.text;
            if (typeof text !== 'string' || !text.trim() || text.length > MAX_CAPTION_LENGTH) {
                throw new Error(`text must be 1 to ${MAX_CAPTION_LENGTH} characters`);
            }
            if (plan.texts.length >= MAX_CAPTIONS) throw new Error(`at most ${MAX_CAPTIONS} captions`);
            const next = Math.max(0, ...plan.texts.map(t => Number(t.id.slice(1)))) + 1;
            const caption: Caption = {
                id: `t${next}`,
                text,
                ...range(input, video.duration),
                position: oneOf(input, 'position', ['top', 'center', 'bottom'] as const),
                size: oneOf(input, 'size', ['small', 'medium', 'large'] as const),
            };
            return { ...plan, texts: [...plan.texts, caption] };
        }
        case 'remove_text': {
            if (!plan.texts.some(t => t.id === input.id)) throw new Error('no caption with that id');
            return { ...plan, texts: plan.texts.filter(t => t.id !== input.id) };
        }
        default:
            throw new Error(`unknown tool: ${name}`);
    }
}

/** Deterministic checks on a finished plan. An empty list means it passes. */
export function verifyPlan(plan: EditPlan, video: VideoInfo): string[] {
    const issues: string[] = [];
    const start = plan.trim?.start ?? 0;
    const end = plan.trim?.end ?? video.duration;
    for (const t of plan.texts) {
        if (t.end <= start || t.start >= end) {
            issues.push(`caption ${t.id} is entirely outside the kept range ${start}-${end}s`);
        }
    }
    for (const [i, a] of plan.texts.entries()) {
        for (const b of plan.texts.slice(i + 1)) {
            if (a.position === b.position && a.start < b.end && b.start < a.end) {
                issues.push(`captions ${a.id} and ${b.id} overlap at the same position`);
            }
        }
    }
    const lumas = video.brightness.map(b => b.luma);
    if (lumas.length) {
        const mean = lumas.reduce((a, b) => a + b, 0) / lumas.length;
        const predicted = mean * (1 + plan.filters.brightness / 100);
        if (plan.filters.brightness > 0 && predicted > 235) {
            issues.push('brightness this high would wash the picture out');
        }
        if (plan.filters.brightness < 0 && predicted < 20) {
            issues.push('brightness this low would make the picture nearly black');
        }
    }
    return issues;
}
