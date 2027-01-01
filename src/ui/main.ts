import { VideoRecorder } from '../media/recorder.ts';
import { VideoEditor } from './editor.ts';
import { VideoStorage, type SavedVideo } from '../storage/video-storage.ts';
import { setupAgentPanel } from './agent-panel.ts';
import './shoelace.ts';
import './style.css';

class App {
    private recorder: VideoRecorder;
    // Editor initialized for edit controls (sliders, buttons) but not directly referenced
    // @ts-ignore - Editor is used indirectly via its constructor which sets up event listeners
    private editor: VideoEditor;
    private storage: VideoStorage;
    private currentRecordingBlob: Blob | null = null;
    private libraryUrls: string[] = [];
    // Taken from index.html once: rendering the list removes it from the page.
    private readonly libraryEmpty = document.querySelector('#libraryList .empty-state') as HTMLElement;

    constructor() {
        this.recorder = new VideoRecorder();
        this.editor = new VideoEditor(); // Initialize editor for edit controls
        this.editor.onExport = blob => (this.currentRecordingBlob = blob);
        this.storage = new VideoStorage();
        this.initializeUI();
        setupAgentPanel({
            save: async (blob, name) => {
                await this.storage.saveVideo(blob, name);
                await this.loadLibrary();
            },
        });
    }


    private initializeUI(): void {
        const startBtn = document.getElementById('startBtn') as HTMLButtonElement;
        const stopBtn = document.getElementById('stopBtn') as HTMLButtonElement;
        const playBtn = document.getElementById('playBtn') as HTMLButtonElement;
        const downloadBtn = document.getElementById('downloadBtn') as HTMLButtonElement;

        startBtn?.addEventListener('click', () => this.startRecording());
        stopBtn?.addEventListener('click', () => this.stopRecording());
        playBtn?.addEventListener('click', () => this.playRecording());
        downloadBtn?.addEventListener('click', () => this.downloadRecording());
        
        const saveBtn = document.getElementById('saveBtn') as HTMLButtonElement;
        saveBtn?.addEventListener('click', () => this.saveRecording());

        // Recording mode toggle (Shoelace radio group)
        const recordingModeGroup = document.querySelector('sl-radio-group[name="recordingMode"]') as any;
        if (recordingModeGroup) {
            recordingModeGroup.addEventListener('sl-change', (e: CustomEvent) => {
                const target = e.target as any;
                if (target) {
                    const mode = target.value;
                    this.toggleRecordingMode(mode);
                }
            });
        }

        // Load device list
        this.loadDevices();
        
        // Initialize storage and load library
        this.storage.init().then(() => {
            this.loadLibrary();
        }).catch(err => {
            console.error('Failed to initialize storage:', err);
        });
    }

    private toggleRecordingMode(mode: string): void {
        const deviceSelection = document.getElementById('deviceSelection') as HTMLElement;
        const screenOptions = document.getElementById('screenOptions') as HTMLElement;

        if (mode === 'screen') {
            deviceSelection.style.display = 'none';
            screenOptions.style.display = 'block';
        } else {
            deviceSelection.style.display = 'flex';
            screenOptions.style.display = 'none';
        }
    }

    private async startRecording(): Promise<void> {
        try {
            // Get selected recording mode (Shoelace)
            const modeRadioGroup = document.querySelector('sl-radio-group[name="recordingMode"]') as any;
            const mode = modeRadioGroup?.value === 'screen' ? 'screen' : 'camera';
            
            this.editor.clearFilters();
            await this.recorder.start(mode);
            this.updateUIState('recording');
        } catch (error: any) {
            console.error('Failed to start recording:', error);
            
            // Show detailed error message to user
            const errorMessage = error.message || 'Failed to start recording. Please check permissions.';
            alert(errorMessage);
            
            // Log original error if available
            if (error.originalError) {
                console.error('Original error:', error.originalError);
            }
        }
    }

    private async stopRecording(): Promise<void> {
        try {
            await this.recorder.stop();
            this.updateUIState('stopped');
        } catch (error) {
            console.error('Failed to stop recording:', error);
        }
    }

    private playRecording(): void {
        this.recorder.play();
    }

    private downloadRecording(): void {
        if (this.currentRecordingBlob) this.recorder.download(this.currentRecordingBlob);
    }

    private async saveRecording(): Promise<void> {
        if (!this.currentRecordingBlob) {
            alert('No recording to save. Please record a video first.');
            return;
        }

        const name = prompt('Enter a name for this recording:', `Recording ${new Date().toLocaleString()}`);
        if (!name) {
            return;
        }

        try {
            const id = await this.storage.saveVideo(this.currentRecordingBlob, name);
            console.log('Video saved with ID:', id);
            alert('Video saved to library!');
            await this.loadLibrary();
        } catch (error) {
            console.error('Failed to save video:', error);
            alert('Failed to save video. Please try again.');
        }
    }

    private async loadLibrary(): Promise<void> {
        try {
            const videos = await this.storage.getAllVideos();
            const libraryList = document.getElementById('libraryList') as HTMLElement;


            this.libraryUrls.forEach(url => URL.revokeObjectURL(url));
            this.libraryUrls = [];
            const items = videos.map(video => this.createLibraryItem(video));
            libraryList.replaceChildren(...(items.length ? items : [this.libraryEmpty]));
        } catch (error) {
            console.error('Failed to load library:', error);
            const libraryList = document.getElementById('libraryList') as HTMLElement;
            libraryList.innerHTML = '<p class="error-message">Failed to load library.</p>';
        }
    }

    async deleteVideo(id: string): Promise<void> {
        if (!confirm('Are you sure you want to delete this recording?')) {
            return;
        }

        try {
            await this.storage.deleteVideo(id);
            await this.loadLibrary();
        } catch (error) {
            console.error('Failed to delete video:', error);
            alert('Failed to delete video.');
        }
    }

    async downloadVideo(id: string): Promise<void> {
        try {
            const video = await this.storage.getVideo(id);
            if (!video) {
                alert('Video not found.');
                return;
            }

            const url = URL.createObjectURL(video.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${video.name}.webm`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Failed to download video:', error);
            alert('Failed to download video.');
        }
    }

    private createLibraryItem(video: SavedVideo): HTMLElement {
        const url = URL.createObjectURL(video.blob);
        this.libraryUrls.push(url);
        const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
            const node = document.createElement(tag);
            node.className = className;
            node.textContent = text;
            return node;
        };
        const item = el('div', 'library-item');
        const card = document.createElement('sl-card');
        const preview = el('video', 'library-preview');
        preview.src = url;
        preview.controls = true;
        preview.slot = 'header';
        const info = el('div', 'library-info');
        info.append(
            el('div', 'library-name', video.name),
            el('div', 'library-meta', `${this.storage.formatBytes(video.blob.size)} - ${new Date(video.createdAt).toLocaleString()}`),
        );
        const actions = el('div', 'library-actions');
        actions.slot = 'footer';
        for (const [label, run] of [
            ['Delete', () => this.deleteVideo(video.id)],
            ['Download', () => this.downloadVideo(video.id)],
        ] as const) {
            const button = document.createElement('sl-button');
            button.setAttribute('size', 'small');
            button.textContent = label;
            button.addEventListener('click', () => void run());
            actions.append(button);
        }
        card.append(preview, info, actions);
        item.append(card);
        return item;
    }

    private updateUIState(state: 'idle' | 'recording' | 'stopped'): void {
        const startBtn = document.getElementById('startBtn') as any;
        const stopBtn = document.getElementById('stopBtn') as any;
        const playBtn = document.getElementById('playBtn') as any;
        const saveBtn = document.getElementById('saveBtn') as any;
        const downloadBtn = document.getElementById('downloadBtn') as any;
        const editingSection = document.getElementById('editingSection') as HTMLElement;

        switch (state) {
            case 'idle':
                if (startBtn) startBtn.disabled = false;
                if (stopBtn) stopBtn.disabled = true;
                if (playBtn) playBtn.style.display = 'none';
                if (saveBtn) saveBtn.style.display = 'none';
                if (downloadBtn) downloadBtn.style.display = 'none';
                editingSection.style.display = 'none';
                this.currentRecordingBlob = null;
                break;
            case 'recording':
                if (startBtn) startBtn.disabled = true;
                if (stopBtn) stopBtn.disabled = false;
                break;
            case 'stopped':
                if (startBtn) startBtn.disabled = false;
                if (stopBtn) stopBtn.disabled = true;
                if (playBtn) playBtn.style.display = 'inline-block';
                if (saveBtn) saveBtn.style.display = 'inline-block';
                if (downloadBtn) downloadBtn.style.display = 'inline-block';
                editingSection.style.display = 'block';
                // Get the recording blob
                this.currentRecordingBlob = this.recorder.getRecordingBlob();
                break;
        }
    }

    private async loadDevices(): Promise<void> {
        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
                console.warn('MediaDevices API not available');
                return;
            }

            // First, try to enumerate devices without permission (may have limited info)
            let devices = await navigator.mediaDevices.enumerateDevices();
            
            // Check if we have any devices with labels (means permission was already granted)
            const hasLabels = devices.some(device => device.label !== '');
            
            // If no labels, try to get permission by requesting minimal access
            if (!hasLabels && devices.length > 0) {
                try {
                    // Request minimal permissions to get device labels
                    const stream = await navigator.mediaDevices.getUserMedia({ 
                        video: { facingMode: 'user' }, 
                        audio: true 
                    });
                    stream.getTracks().forEach(track => track.stop()); // Stop tracks immediately
                    
                    // Re-enumerate devices now that we have permission
                    devices = await navigator.mediaDevices.enumerateDevices();
                } catch (err: any) {
                    console.warn('Could not access devices for label enumeration:', err);
                    // Continue with devices even if we can't get labels
                }
            }

            const videoSelect = document.getElementById('videoSelect') as any;
            const audioSelect = document.getElementById('audioSelect') as any;

            // Filter devices
            const videoDevices = devices.filter(device => device.kind === 'videoinput');
            const audioDevices = devices.filter(device => device.kind === 'audioinput');

            // Clear existing options (keep default) - Shoelace select
            if (videoSelect) {
                const existingItems = videoSelect.querySelectorAll('sl-option');
                existingItems.forEach((item: any) => {
                    const value = (item as any).value;
                    if (value && value !== '') item.remove();
                });
            }
            if (audioSelect) {
                const existingItems = audioSelect.querySelectorAll('sl-option');
                existingItems.forEach((item: any) => {
                    const value = (item as any).value;
                    if (value && value !== '') item.remove();
                });
            }

            // Add devices (Shoelace menu items)
            videoDevices.forEach(device => {
                const item = document.createElement('sl-option') as any;
                item.setAttribute('value', device.deviceId);
                item.textContent = device.label || `Camera ${videoDevices.indexOf(device) + 1}`;
                videoSelect?.append(item);
            });

            audioDevices.forEach(device => {
                const item = document.createElement('sl-option') as any;
                item.setAttribute('value', device.deviceId);
                item.textContent = device.label || `Microphone ${audioDevices.indexOf(device) + 1}`;
                audioSelect?.append(item);
            });

            // Log device count for debugging
            console.log(`Found ${videoDevices.length} video device(s) and ${audioDevices.length} audio device(s)`);

            // If no devices found, show a helpful message
            if (videoDevices.length === 0 && audioDevices.length === 0) {
                console.warn('No media devices found. This could be because:');
                console.warn('1. No camera/microphone is connected');
                console.warn('2. Running in WSL2/Docker and devices are not accessible');
                console.warn('3. Browser permissions need to be granted');
            }
        } catch (error) {
            console.error('Failed to load devices:', error);
        }
    }
}

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new App());
} else {
    new App();
}
