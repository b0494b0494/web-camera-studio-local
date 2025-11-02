// Editor will use WASM module for video processing
export class VideoEditor {
    private wasmModule: any = null;

    constructor() {
        this.initializeWASM();
        this.initializeControls();
    }

    private async initializeWASM(): Promise<void> {
        // Skip WASM initialization if module doesn't exist
        // This prevents Vite from trying to resolve the import statically
        console.info('WASM module will be loaded dynamically when needed');
        
        // For now, we'll use JavaScript fallback
        // WASM module can be loaded later when it's built
        this.wasmModule = null;
    }
    
    private async loadWASMIfAvailable(): Promise<boolean> {
        if (this.wasmModule) {
            return true;
        }
        
        try {
            // Use fetch to check if WASM files exist before importing
            const wasmCheckPath = '/wasm-video-processor/pkg/wasm_video_processor.wasm';
            const response = await fetch(wasmCheckPath, { method: 'HEAD' });
            
            if (!response.ok) {
                return false;
            }
            
            // Dynamically construct import path to avoid Vite static analysis
            const modulePath = `/${wasmCheckPath.replace('.wasm', '.js')}`;
            const wasmModule = await fetch(modulePath).then(() => {
                // Use Function constructor to create a dynamic import that Vite can't analyze
                return new Function('path', 'return import(path)')(modulePath);
            });
            
            if (wasmModule) {
                if (typeof wasmModule.default === 'function') {
                    await wasmModule.default();
                }
                this.wasmModule = wasmModule;
                console.log('WASM module loaded successfully');
                return true;
            }
        } catch (error) {
            // Module doesn't exist or failed to load
            console.info('WASM module not available:', error);
        }
        
        return false;
    }

    private initializeControls(): void {
        const brightnessSlider = document.getElementById('brightness') as HTMLInputElement;
        const contrastSlider = document.getElementById('contrast') as HTMLInputElement;
        const saturationSlider = document.getElementById('saturation') as HTMLInputElement;
        const applyBtn = document.getElementById('applyEditsBtn') as HTMLButtonElement;

        // Update value displays
        brightnessSlider?.addEventListener('input', (e) => {
            const value = (e.target as HTMLInputElement).value;
            const valueDisplay = document.getElementById('brightnessValue');
            if (valueDisplay) valueDisplay.textContent = value;
        });

        contrastSlider?.addEventListener('input', (e) => {
            const value = (e.target as HTMLInputElement).value;
            const valueDisplay = document.getElementById('contrastValue');
            if (valueDisplay) valueDisplay.textContent = value;
        });

        saturationSlider?.addEventListener('input', (e) => {
            const value = (e.target as HTMLInputElement).value;
            const valueDisplay = document.getElementById('saturationValue');
            if (valueDisplay) valueDisplay.textContent = value;
        });

        applyBtn?.addEventListener('click', () => this.applyEdits());
    }

    private async applyEdits(): Promise<void> {
        const playbackElement = document.getElementById('playback') as HTMLVideoElement;
        if (!playbackElement || playbackElement.style.display === 'none') {
            alert('Please record a video first');
            return;
        }

        const brightness = parseInt((document.getElementById('brightness') as any)?.value || '0');
        const contrast = parseInt((document.getElementById('contrast') as any)?.value || '0');
        const saturation = parseInt((document.getElementById('saturation') as any)?.value || '0');

        console.log('Applying edits:', { brightness, contrast, saturation });

        // Try to load WASM module if available, otherwise use Canvas API
        const wasmAvailable = await this.loadWASMIfAvailable();
        if (wasmAvailable && this.wasmModule) {
            await this.processWithWASM(playbackElement, brightness, contrast, saturation);
        } else {
            await this.processWithCanvas(playbackElement, brightness, contrast, saturation);
        }
    }

    private async processWithWASM(
        _video: HTMLVideoElement,
        brightness: number,
        contrast: number,
        saturation: number
    ): Promise<void> {
        // TODO: Implement WASM-based processing
        console.log('Processing with WASM:', { brightness, contrast, saturation });
    }

    private async processWithCanvas(
        video: HTMLVideoElement,
        brightness: number,
        contrast: number,
        saturation: number
    ): Promise<void> {
        // Fallback to Canvas API for editing
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
            console.error('Failed to get canvas context');
            return;
        }

        // Apply filters using CSS filters (simple approach)
        const filterValue = `
            brightness(${1 + brightness / 100})
            contrast(${1 + contrast / 100})
            saturate(${1 + saturation / 100})
        `.trim();

        video.style.filter = filterValue;
        console.log('Applied filters:', filterValue);
    }
}
