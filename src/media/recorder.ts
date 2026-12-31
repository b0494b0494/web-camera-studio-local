export class VideoRecorder {
    private mediaStream: MediaStream | null = null;
    private mediaRecorder: MediaRecorder | null = null;
    private recordedChunks: Blob[] = [];
    private previewElement: HTMLVideoElement | null = null;
    private playbackElement: HTMLVideoElement | null = null;
    private isScreenRecording: boolean = false;
    private isRecording: boolean = false;
    constructor() {
        this.previewElement = document.getElementById('preview') as HTMLVideoElement;
        this.playbackElement = document.getElementById('playback') as HTMLVideoElement;
    }

    async start(mode: 'camera' | 'screen' = 'camera'): Promise<void> {
        if (this.isRecording) {
            throw new Error('Recording is already in progress');
        }

        try {
            this.isScreenRecording = mode === 'screen';
            this.isRecording = true;

            if (mode === 'screen') {
                await this.startScreenRecording();
            } else {
                await this.startCameraRecording();
            }
        } catch (error: any) {
            this.isRecording = false;            console.error('Error starting recording:', error);
            throw error;
        }
    }

    private async startScreenRecording(): Promise<void> {
        // Check if getDisplayMedia is available
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            throw new Error('Screen recording is not supported in this browser. Please use Chrome, Edge, or Firefox.');
        }

        const includeAudioEl = document.getElementById('includeAudio') as any;
        const includeMicEl = document.getElementById('includeMic') as any;
        const includeAudio = includeAudioEl?.checked || false;
        const includeMic = includeMicEl?.checked || false;

        // Request screen sharing
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: {
                displaySurface: 'browser',
                cursor: 'always' as const,
            } as MediaTrackConstraints,
            audio: includeAudio,
        });

        this.mediaStream = displayStream;

        // If microphone should be included, add it to the stream
        if (includeMic) {
            try {
                const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                micStream.getAudioTracks().forEach(track => {
                    this.mediaStream!.addTrack(track);
                });
            } catch (micError) {
                console.warn('Could not add microphone to screen recording:', micError);
            }
        }

        // Handle screen sharing stop (user clicks "Stop sharing")
        displayStream.getVideoTracks()[0].addEventListener('ended', () => {
            console.log('Screen sharing stopped by user');
            if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
                this.stop();
            }
        });

        if (this.previewElement) {
            this.previewElement.srcObject = this.mediaStream;
        }

        this.setupMediaRecorder();
    }

    private async startCameraRecording(): Promise<void> {
        // Check if mediaDevices API is available
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('getUserMedia is not supported in this browser. Please use a modern browser (Chrome, Firefox, Safari, Edge).');
        }

        // Check if HTTPS or localhost (required for camera access)
        if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
            throw new Error('Camera access requires HTTPS. Please access this application via HTTPS or localhost.');
        }

        const videoSelect = document.getElementById('videoSelect') as any;
        const audioSelect = document.getElementById('audioSelect') as any;

        // Build constraints with fallback (Shoelace select)
        const videoDeviceId = videoSelect?.value || '';
        const audioDeviceId = audioSelect?.value || '';
        
        let constraints: MediaStreamConstraints = {
            video: videoDeviceId && videoDeviceId !== ''
                ? {
                    deviceId: { exact: videoDeviceId },
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                }
                : {
                    facingMode: { ideal: 'user' },
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                },
            audio: audioDeviceId && audioDeviceId !== ''
                ? { deviceId: { exact: audioDeviceId } }
                : true,
        };

        // Try with the requested constraints first
        try {
            this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (constraintError: any) {
            console.warn('Failed with specific constraints, trying more permissive:', constraintError);
            
            // Fallback to most permissive constraints
            const fallbackConstraints: MediaStreamConstraints = {
                video: true,
                audio: true,
            };
            
            try {
                this.mediaStream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
                console.log('Successfully accessed media with fallback constraints');
            } catch (fallbackError: any) {
                if (fallbackError.name === 'NotFoundError') {
                    throw new Error('No camera or microphone found. Please check:\n1. Device is connected and powered on\n2. Browser has permission to access camera/microphone\n3. If using WSL2/Docker, devices may not be accessible');
                }
                throw fallbackError;
            }
        }
        
        console.log('Successfully obtained media stream');

        if (this.previewElement) {
            this.previewElement.srcObject = this.mediaStream;
        }

        this.setupMediaRecorder();
    }

    private setupMediaRecorder(): void {
        if (!this.mediaStream) {
            throw new Error('No media stream available');
        }

        // Setup MediaRecorder
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : MediaRecorder.isTypeSupported('video/webm')
            ? 'video/webm'
            : 'video/mp4';

        this.mediaRecorder = new MediaRecorder(this.mediaStream, {
            mimeType,
            videoBitsPerSecond: this.isScreenRecording ? 5000000 : 2500000,
        });

        this.recordedChunks = [];
        if (this.previewElement) this.previewElement.style.display = '';
        if (this.playbackElement) this.playbackElement.style.display = 'none';

        this.mediaRecorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) {
                this.recordedChunks.push(event.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            const blob = new Blob(this.recordedChunks, { type: mimeType });
            if (this.playbackElement) {
                this.playbackElement.src = URL.createObjectURL(blob);
                this.playbackElement.style.display = 'block';
                if (this.previewElement) {
                    this.previewElement.style.display = 'none';
                }
            }
            this.stopStream();
        };

        this.mediaRecorder.start();
        console.log('MediaRecorder started in', this.isScreenRecording ? 'screen' : 'camera', 'mode');
    }

    /** Resolves after the final chunk has arrived, so the blob is complete. */
    async stop(): Promise<void> {
        const recorder = this.mediaRecorder;
        if (!recorder || recorder.state === 'inactive') return;
        await new Promise<void>(resolve => {
            const onstop = recorder.onstop;
            recorder.onstop = event => {
                onstop?.call(recorder, event);
                resolve();
            };
            recorder.stop();
        });
    }

    play(): void {
        if (this.playbackElement) {
            this.playbackElement.play();
        }
    }

    getRecordingBlob(): Blob | null {
        if (this.recordedChunks.length === 0) {
            return null;
        }
        const mimeType = this.mediaRecorder?.mimeType || 'video/webm';
        return new Blob(this.recordedChunks, { type: mimeType });
    }

    /** Downloads `blob`, which is the edited video when there is one. */
    download(blob: Blob | null = this.getRecordingBlob()): void {
        if (!blob) {
            console.warn('No recording available');
            return;
        }

        const mimeType = blob.type || 'video/webm';
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `recording_${Date.now()}.${mimeType.split('/')[1].split(';')[0]}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    private stopStream(): void {
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
            this.mediaStream = null;
        }
        this.isRecording = false;    }
}
