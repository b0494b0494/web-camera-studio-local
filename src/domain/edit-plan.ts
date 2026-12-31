export interface VideoInfo {
    duration: number;
    width: number;
    height: number;
    /** Mean luma 0-255 of a few sampled frames. */
    brightness: { time: number; luma: number }[];
}

export interface Caption {
    id: string;
    text: string;
    start: number;
    end: number;
    position: 'top' | 'center' | 'bottom';
    size: 'small' | 'medium' | 'large';
}

export interface EditPlan {
    trim: { start: number; end: number } | null;
    filters: { brightness: number; contrast: number; saturation: number };
    texts: Caption[];
}

export const emptyPlan = (): EditPlan => ({
    trim: null,
    filters: { brightness: 0, contrast: 0, saturation: 0 },
    texts: [],
});
