import { renderVideo } from '../media/render.ts';
import { ensureDuration } from '../media/video-info.ts';
import type { EditPlan } from '../domain/edit-plan.ts';
import { escapeHtml } from './html.ts';
const sourceOf = (video: HTMLVideoElement): string => video.currentSrc || video.src;

export class VideoEditor {
    private currentVideo: HTMLVideoElement | null = null;
    private trimStart: number = 0;
    private trimEnd: number = 0;
    private isDraggingScrubber: boolean = false;
    private currentTime: number = 0;
    private isProcessing: boolean = false;
    private filters: EditPlan['filters'] | undefined;
    /** Called with the result of every manual export so that Save and Download use it. */
    onExport: (blob: Blob) => void = () => {};    private overlays: Array<{
        id: string;
        type: 'text' | 'image';
        content: string;
        x: number;
        y: number;
        startTime: number;
        endTime: number;
    }> = [];

    constructor() {
        this.initializeControls();
        this.initializeTrimming();
        this.initializeOverlays();
    }

    private initializeControls(): void {
        const brightnessSlider = document.getElementById('brightness') as any;
        const contrastSlider = document.getElementById('contrast') as any;
        const saturationSlider = document.getElementById('saturation') as any;
        const applyBtn = document.getElementById('applyEditsBtn') as HTMLButtonElement;

        // Update value displays (Shoelace range components)
        brightnessSlider?.addEventListener('sl-change', (e: CustomEvent) => {
            const value = (e.target as any).value;
            const valueDisplay = document.getElementById('brightnessValue');
            if (valueDisplay) valueDisplay.textContent = value;
        });

        contrastSlider?.addEventListener('sl-change', (e: CustomEvent) => {
            const value = (e.target as any).value;
            const valueDisplay = document.getElementById('contrastValue');
            if (valueDisplay) valueDisplay.textContent = value;
        });

        saturationSlider?.addEventListener('sl-change', (e: CustomEvent) => {
            const value = (e.target as any).value;
            const valueDisplay = document.getElementById('saturationValue');
            if (valueDisplay) valueDisplay.textContent = value;
        });

        applyBtn?.addEventListener('click', () => this.applyEdits());
    }

    private initializeTrimming(): void {
        // Setup video reference when playback starts
        const playbackElement = document.getElementById('playback') as HTMLVideoElement;
        if (playbackElement) {
            playbackElement.addEventListener('loadedmetadata', () => {
                // MediaRecorder output has no duration until it has been scanned.
                if (playbackElement.duration === Infinity) {
                    void ensureDuration(playbackElement).then(() => this.setupVideoForTrimming(playbackElement));
                } else {
                    this.setupVideoForTrimming(playbackElement);
                }
            });
        }

        // Trim handle events
        const trimStartHandle = document.getElementById('trimStartHandle');
        const trimEndHandle = document.getElementById('trimEndHandle');
        const timelineTrack = document.getElementById('timelineTrack');
        const previewTrimBtn = document.getElementById('previewTrimBtn');
        const applyTrimBtn = document.getElementById('applyTrimBtn');

        // Drag events for trim handles
        if (trimStartHandle && timelineTrack) {
            this.setupDragHandle(trimStartHandle, timelineTrack, 'start');
        }
        if (trimEndHandle && timelineTrack) {
            this.setupDragHandle(trimEndHandle, timelineTrack, 'end');
        }

        // Scrubber drag
        if (timelineTrack) {
            this.setupScrubber(timelineTrack);
        }

        // Preview and apply buttons
        previewTrimBtn?.addEventListener('click', () => this.previewTrim());
        applyTrimBtn?.addEventListener('click', () => this.applyTrim());
    }

    private initializeOverlays(): void {
        const addTextOverlayBtn = document.getElementById('addTextOverlayBtn');
        const addImageOverlayBtn = document.getElementById('addImageOverlayBtn');
        const applyOverlaysBtn = document.getElementById('applyOverlaysBtn');

        addTextOverlayBtn?.addEventListener('click', () => this.addTextOverlay());
        addImageOverlayBtn?.addEventListener('click', () => this.addImageOverlay());
        applyOverlaysBtn?.addEventListener('click', () => this.applyOverlaysToVideo());
    }

    addTextOverlay(): void {
        const text = prompt('Enter text for overlay:');
        if (!text) return;

        const overlay = {
            id: `overlay_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            type: 'text' as const,
            content: text,
            x: 50,
            y: 50,
            startTime: 0,
            endTime: this.currentVideo?.duration || 10,
        };

        this.overlays.push(overlay);
        this.updateOverlayList();
    }

    addImageOverlay(): void {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                const imageData = event.target?.result as string;
                const overlay = {
                    id: `overlay_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    type: 'image' as const,
                    content: imageData,
                    x: 50,
                    y: 50,
                    startTime: 0,
                    endTime: this.currentVideo?.duration || 10,
                };

                this.overlays.push(overlay);
                this.updateOverlayList();
            };
            reader.readAsDataURL(file);
        };
        input.click();
    }

    updateOverlayList(): void {
        const overlayList = document.getElementById('overlayList');
        if (!overlayList) return;

        if (this.overlays.length === 0) {
            overlayList.innerHTML = '<p class="empty-message">No overlays added yet</p>';
            return;
        }

        overlayList.innerHTML = this.overlays.map((overlay: {
            id: string;
            type: 'text' | 'image';
            content: string;
            x: number;
            y: number;
            startTime: number;
            endTime: number;
        }) => `
            <sl-card class="overlay-item" data-id="${escapeHtml(overlay.id)}">
                <div slot="content">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <strong>${overlay.type === 'text' ? 'Text' : 'Image'}</strong>
                            ${overlay.type === 'text' ? `: "${escapeHtml(overlay.content)}"` : ''}
                        </div>
                        <sl-button size="small" variant="danger" data-remove="${escapeHtml(overlay.id)}">
                            <sl-icon name="x" slot="prefix"></sl-icon>
                            Remove
                        </sl-button>
                    </div>
                    <div style="margin-top: 10px; font-size: 0.85rem; color: var(--sl-color-neutral-500);">
                        Position: (${overlay.x}, ${overlay.y}) | Time: ${this.formatTime(overlay.startTime)} - ${this.formatTime(overlay.endTime)}
                    </div>
                </div>
            </sl-card>
        `).join('');
        overlayList.querySelectorAll<HTMLElement>('[data-remove]').forEach(button => {
            button.addEventListener('click', () => this.removeOverlay(button.dataset.remove!));
        });
    }

    removeOverlay(id: string): void {
        this.overlays = this.overlays.filter(o => o.id !== id);
        this.updateOverlayList();
    }

    updateOverlayPosition(id: string, x: number, y: number): void {
        const overlay = this.overlays.find(o => o.id === id);
        if (overlay) {
            overlay.x = x;
            overlay.y = y;
            this.updateOverlayList();
        }
    }

    updateOverlayTimeRange(id: string, startTime: number, endTime: number): void {
        const overlay = this.overlays.find(o => o.id === id);
        if (overlay) {
            // Validate time range
            if (endTime > startTime) {
                overlay.startTime = startTime;
                overlay.endTime = endTime;
            } else {
                // If invalid, swap values
                overlay.startTime = endTime;
                overlay.endTime = startTime;
            }
            this.updateOverlayList();
        }
    }

    getAllOverlays(): Array<{
        id: string;
        type: 'text' | 'image';
        content: string;
        x: number;
        y: number;
        startTime: number;
        endTime: number;
    }> {
        return [...this.overlays];
    }

    async renderOverlaysOnCanvas(canvas: HTMLCanvasElement, video: HTMLVideoElement, currentTime: number): Promise<void> {
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('Failed to get canvas context');
        }

        // Draw video frame
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Render overlays that are within the current time range
        const activeOverlays = this.overlays.filter(
            overlay => currentTime >= overlay.startTime && currentTime <= overlay.endTime
        );

        for (const overlay of activeOverlays) {
            if (overlay.type === 'text') {
                // Render text overlay
                ctx.font = '24px Arial';
                ctx.fillStyle = 'white';
                ctx.strokeStyle = 'black';
                ctx.lineWidth = 2;
                ctx.strokeText(overlay.content, overlay.x, overlay.y);
                ctx.fillText(overlay.content, overlay.x, overlay.y);
            } else if (overlay.type === 'image') {
                // Render image overlay
                await new Promise<void>((resolve) => {
                    const img = new Image();
                    img.onload = () => {
                        ctx.drawImage(img, overlay.x, overlay.y);
                        resolve();
                    };
                    img.onerror = () => {
                        console.warn('Failed to load overlay image:', overlay.id);
                        resolve(); // Continue even if image fails to load
                    };
                    img.src = overlay.content;
                });
            }
        }
    }

    async applyOverlays(): Promise<Blob> {
        if (this.isProcessing) {
            throw new Error('Processing already in progress, please wait...');
        }
        if (!this.currentVideo) {
            throw new Error('Please load a video first');
        }

        this.isProcessing = true;
        try {
            // Images are decoded up front so that drawing a frame stays synchronous.
            const images = new Map<string, HTMLImageElement>();
            for (const overlay of this.overlays.filter(o => o.type === 'image')) {
                const image = new Image();
                image.src = overlay.content;
                await image.decode();
                images.set(overlay.id, image);
            }
            return await renderVideo(sourceOf(this.currentVideo), {
                filters: this.filters,
                draw: (ctx, time) => {
                    for (const overlay of this.overlays) {
                        if (time < overlay.startTime || time > overlay.endTime) continue;
                        const image = images.get(overlay.id);
                        if (image) {
                            ctx.drawImage(image, overlay.x, overlay.y);
                        } else if (overlay.type === 'text') {
                            ctx.font = '24px Arial';
                            ctx.textAlign = 'left';
                            ctx.fillStyle = 'white';
                            ctx.strokeStyle = 'black';
                            ctx.lineWidth = 2;
                            ctx.strokeText(overlay.content, overlay.x, overlay.y);
                            ctx.fillText(overlay.content, overlay.x, overlay.y);
                        }
                    }
                },
            });
        } finally {
            this.isProcessing = false;
        }
    }

    async applyOverlaysToVideo(): Promise<void> {
        if (this.isProcessing) {
            console.warn('Processing already in progress, please wait...');
            return;
        }

        if (!this.currentVideo) {
            alert('Please load a video first');
            return;
        }

        const applyOverlaysBtn = document.getElementById('applyOverlaysBtn') as any;
        if (applyOverlaysBtn) {
            applyOverlaysBtn.disabled = true;
            applyOverlaysBtn.setAttribute('loading', '');
        }

        try {
            const blob = await this.applyOverlays();
            this.exported(blob);
            
            // Update video source with new blob
            const url = URL.createObjectURL(blob);
            if (this.currentVideo) {
                this.currentVideo.src = url;
                this.currentVideo.load();
            }

            alert('Overlays applied successfully!');
        } catch (error) {
            console.error('Failed to apply overlays:', error);
            alert('Failed to apply overlays. Please try again.');
        } finally {
            this.isProcessing = false;
            if (applyOverlaysBtn) {
                applyOverlaysBtn.disabled = false;
                applyOverlaysBtn.removeAttribute('loading');
            }
        }
    }

    /** The filters are now part of the file, so stop previewing them on top of it. */
    private exported(blob: Blob): void {
        this.clearFilters();
        this.onExport(blob);
    }

    clearFilters(): void {
        this.filters = undefined;
        const playback = document.getElementById('playback');
        if (playback) playback.style.filter = '';
    }

    private setupVideoForTrimming(video: HTMLVideoElement): void {
        this.currentVideo = video;
        const duration = video.duration;
        this.trimStart = 0;
        this.trimEnd = duration;

        this.updateTimelineDisplay();
        this.updateTimeDisplay(0, duration);

        // Update scrubber position as video plays
        video.addEventListener('timeupdate', () => {
            if (!this.isDraggingScrubber) {
                this.currentTime = video.currentTime;
                this.updateScrubberPosition();
            }
        });
    }

    private setupDragHandle(handle: HTMLElement, track: HTMLElement, type: 'start' | 'end'): void {
        let isDragging = false;

        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            isDragging = true;
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging || !this.currentVideo) return;

            const rect = track.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const percent = Math.max(0, Math.min(100, (x / rect.width) * 100));
            const time = (percent / 100) * this.currentVideo.duration;

            if (type === 'start') {
                this.trimStart = Math.min(time, this.trimEnd - 0.1);
            } else {
                this.trimEnd = Math.max(time, this.trimStart + 0.1);
            }

            this.updateTimelineDisplay();
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
        });
    }

    private setupScrubber(track: HTMLElement): void {
        track.addEventListener('mousedown', (e) => {
            if (!this.currentVideo) return;
            
            const rect = track.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const percent = Math.max(0, Math.min(100, (x / rect.width) * 100));
            const time = (percent / 100) * this.currentVideo.duration;

            this.currentVideo.currentTime = time;
            this.currentTime = time;
            this.updateScrubberPosition();
            this.isDraggingScrubber = true;
        });

        document.addEventListener('mousemove', (e) => {
            if (!this.isDraggingScrubber || !this.currentVideo) return;

            const rect = track.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const percent = Math.max(0, Math.min(100, (x / rect.width) * 100));
            const time = (percent / 100) * this.currentVideo.duration;

            this.currentVideo.currentTime = time;
            this.currentTime = time;
            this.updateScrubberPosition();
        });

        document.addEventListener('mouseup', () => {
            this.isDraggingScrubber = false;
        });
    }

    updateTimelineDisplay(): void {
        if (!this.currentVideo) return;

        const startPercent = (this.trimStart / this.currentVideo.duration) * 100;
        const endPercent = (this.trimEnd / this.currentVideo.duration) * 100;
        const width = endPercent - startPercent;

        const trimStartHandle = document.getElementById('trimStartHandle');
        const trimEndHandle = document.getElementById('trimEndHandle');
        const timelineProgress = document.getElementById('timelineProgress');

        if (trimStartHandle) trimStartHandle.style.left = `${startPercent}%`;
        if (trimEndHandle) trimEndHandle.style.left = `${endPercent}%`;
        if (timelineProgress) {
            timelineProgress.style.left = `${startPercent}%`;
            timelineProgress.style.width = `${width}%`;
        }

        this.updateTrimInfo();
    }

    private updateScrubberPosition(): void {
        if (!this.currentVideo) return;

        const percent = (this.currentTime / this.currentVideo.duration) * 100;
        const scrubber = document.getElementById('timelineScrubber');
        if (scrubber) scrubber.style.left = `${percent}%`;

        this.updateTimeDisplay(this.currentTime, this.currentVideo.duration);
    }

    private updateTimeDisplay(current: number, duration: number): void {
        const currentTimeEl = document.getElementById('currentTime');
        const durationEl = document.getElementById('duration');
        
        if (currentTimeEl) currentTimeEl.textContent = this.formatTime(current);
        if (durationEl) durationEl.textContent = this.formatTime(duration);
    }

    updateTrimInfo(): void {
        const trimStartTime = document.getElementById('trimStartTime');
        const trimEndTime = document.getElementById('trimEndTime');
        const trimDuration = document.getElementById('trimDuration');

        if (trimStartTime) trimStartTime.textContent = this.formatTime(this.trimStart);
        if (trimEndTime) trimEndTime.textContent = this.formatTime(this.trimEnd);
        if (trimDuration) trimDuration.textContent = this.formatTime(this.trimEnd - this.trimStart);
    }

    formatTime(seconds: number): string {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    async previewTrim(): Promise<void> {
        if (!this.currentVideo) {
            alert('Please load a video first');
            return;
        }

        // Play the trimmed segment
        this.currentVideo.currentTime = this.trimStart;
        this.currentVideo.addEventListener('timeupdate', () => {
            if (this.currentVideo && this.currentVideo.currentTime >= this.trimEnd) {
                this.currentVideo.pause();
            }
        }, { once: true });

        await this.currentVideo.play();
    }

    async applyTrim(): Promise<void> {
        if (this.isProcessing) {
            console.warn('Processing already in progress, please wait...');
            return;
        }

        if (!this.currentVideo) {
            alert('Please load a video first');
            return;
        }

        const video = this.currentVideo;
        const startTime = this.trimStart;
        const endTime = this.trimEnd;
        const duration = endTime - startTime;

        if (duration <= 0) {
            alert('Invalid trim range');
            return;
        }

        this.isProcessing = true;
        const applyTrimBtn = document.getElementById('applyTrimBtn') as any;
        const previewTrimBtn = document.getElementById('previewTrimBtn') as any;
        if (applyTrimBtn) {
            applyTrimBtn.disabled = true;
            applyTrimBtn.setAttribute('loading', '');
        }
        if (previewTrimBtn) {
            previewTrimBtn.disabled = true;
        }

        try {
            const blob = await renderVideo(sourceOf(video), { start: startTime, end: endTime, filters: this.filters });
            this.exported(blob);
            video.addEventListener('loadedmetadata', () => {
                this.trimStart = 0;
                this.trimEnd = video.duration;
                this.updateTimelineDisplay();
            }, { once: true });
            video.src = URL.createObjectURL(blob);
        } catch (error) {
            console.error('Failed to trim video:', error);
            alert('Failed to trim video. Please try again.');
        } finally {
            this.isProcessing = false;
            if (applyTrimBtn) {
                applyTrimBtn.disabled = false;
                applyTrimBtn.removeAttribute('loading');
            }
            if (previewTrimBtn) {
                previewTrimBtn.disabled = false;
            }
        }
    }

    private async applyEdits(): Promise<void> {
        if (this.isProcessing) {
            console.warn('Processing already in progress, please wait...');
            return;
        }

        const playbackElement = document.getElementById('playback') as HTMLVideoElement;
        if (!playbackElement || playbackElement.style.display === 'none') {
            alert('Please record a video first');
            return;
        }

        const brightness = parseInt((document.getElementById('brightness') as any)?.value || '0');
        const contrast = parseInt((document.getElementById('contrast') as any)?.value || '0');
        const saturation = parseInt((document.getElementById('saturation') as any)?.value || '0');

        console.log('Applying edits:', { brightness, contrast, saturation });

        this.isProcessing = true;
        const applyBtn = document.getElementById('applyEditsBtn') as any;
        if (applyBtn) {
            applyBtn.disabled = true;
            applyBtn.setAttribute('loading', '');
        }

        try {
            await this.processWithCanvas(playbackElement, brightness, contrast, saturation);
        } catch (error) {
            console.error('Error applying edits:', error);
            alert('Failed to apply edits. Please try again.');
        } finally {
            this.isProcessing = false;
            if (applyBtn) {
                applyBtn.disabled = false;
                applyBtn.removeAttribute('loading');
            }
        }
    }

    private async processWithCanvas(
        video: HTMLVideoElement,
        brightness: number,
        contrast: number,
        saturation: number
    ): Promise<void> {
        const filterValue = `
            brightness(${1 + brightness / 100})
            contrast(${1 + contrast / 100})
            saturate(${1 + saturation / 100})
        `.trim();

        // CSS filter for immediate visual feedback (lightweight)
        video.style.filter = filterValue;
        this.filters = { brightness, contrast, saturation };
        console.log('Applied preview filters using native CSS (lightweight):', filterValue);
        
    }
}
