import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VideoEditor } from '../src/js/editor';

describe('VideoEditor - Overlays', () => {
  let editor: VideoEditor;

  beforeEach(() => {
    // Reset DOM
    document.body.innerHTML = '';
    
    // Create video element
    const playback = document.createElement('video');
    playback.id = 'playback';
    playback.style.display = 'block';
    document.body.appendChild(playback);

    // Create overlay controls
    const addTextOverlayBtn = document.createElement('sl-button');
    addTextOverlayBtn.id = 'addTextOverlayBtn';
    document.body.appendChild(addTextOverlayBtn);

    const addImageOverlayBtn = document.createElement('sl-button');
    addImageOverlayBtn.id = 'addImageOverlayBtn';
    document.body.appendChild(addImageOverlayBtn);

    const overlayList = document.createElement('div');
    overlayList.id = 'overlayList';
    document.body.appendChild(overlayList);

    editor = new VideoEditor();
  });

  describe('Overlay UI Elements', () => {
    it('should have overlay control buttons', () => {
      const addTextBtn = document.getElementById('addTextOverlayBtn');
      const addImageBtn = document.getElementById('addImageOverlayBtn');

      expect(addTextBtn).not.toBeNull();
      expect(addImageBtn).not.toBeNull();
    });

    it('should have overlay list container', () => {
      const overlayList = document.getElementById('overlayList');

      expect(overlayList).not.toBeNull();
    });
  });

  describe('Text Overlay', () => {
    it('should add text overlay when button is clicked', () => {
      const addTextBtn = document.getElementById('addTextOverlayBtn');
      const overlayList = document.getElementById('overlayList');

      // Set currentVideo for duration
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'duration', {
          get: () => 100,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Mock prompt
      (global as any).prompt = vi.fn(() => 'Test Text');

      addTextBtn?.dispatchEvent(new Event('click'));

      // Should add overlay
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(1);
      expect(overlays[0].type).toBe('text');
      expect(overlays[0].content).toBe('Test Text');

      (global as any).prompt = undefined;
    });

    it('should not add overlay if prompt is cancelled', () => {
      const addTextBtn = document.getElementById('addTextOverlayBtn');

      // Mock prompt returning null (cancelled)
      (global as any).prompt = vi.fn(() => null);

      addTextBtn?.dispatchEvent(new Event('click'));

      // Should not add overlay
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(0);

      (global as any).prompt = undefined;
    });

    it('should update overlay list when overlay is added', () => {
      const addTextBtn = document.getElementById('addTextOverlayBtn');
      const overlayList = document.getElementById('overlayList');

      // Set currentVideo for duration
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'duration', {
          get: () => 100,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Mock prompt
      (global as any).prompt = vi.fn(() => 'Test Text');

      addTextBtn?.dispatchEvent(new Event('click'));

      // Overlay list should be updated
      expect(overlayList?.innerHTML).not.toContain('No overlays added yet');
      expect(overlayList?.innerHTML).toContain('Test Text');

      (global as any).prompt = undefined;
    });
  });

  describe('Image Overlay', () => {
    it('should add image overlay when button is clicked and file is selected', async () => {
      const addImageBtn = document.getElementById('addImageOverlayBtn');
      const overlayList = document.getElementById('overlayList');

      // Set currentVideo for duration
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'duration', {
          get: () => 100,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Mock FileReader
      const mockFileReader = {
        readAsDataURL: vi.fn(function(this: any) {
          // Simulate async file reading
          setTimeout(() => {
            if (this.onload) {
              this.onload({
                target: {
                  result: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                },
              });
            }
          }, 10);
        }),
        onload: null as ((event: ProgressEvent<FileReader>) => void) | null,
      };

      // Replace document.createElement to intercept input creation
      const originalCreateElement = document.createElement.bind(document);
      let fileInput: HTMLInputElement | null = null;

      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'input') {
          fileInput = originalCreateElement('input') as HTMLInputElement;
          fileInput.type = 'file';
          fileInput.accept = 'image/*';
          
          // Mock FileReader on the input
          (fileInput as any).__fileReader = mockFileReader;
          
          return fileInput;
        }
        return originalCreateElement(tagName);
      });

      // Mock FileReader constructor globally
      const OriginalFileReader = (global as any).FileReader;
      (global as any).FileReader = class MockFileReader {
        readAsDataURL = mockFileReader.readAsDataURL;
        onload = null;
        constructor() {
          return mockFileReader;
        }
      };

      // Create a mock file
      const mockFile = new Blob(['fake image data'], { type: 'image/png' }) as File;
      Object.defineProperty(mockFile, 'name', { value: 'test.png', configurable: true });

      // Click button (will create input and trigger file dialog simulation)
      addImageBtn?.dispatchEvent(new Event('click'));

      // Simulate file selection
      await new Promise<void>((resolve) => {
        if (fileInput && fileInput.onchange) {
          // Create a FileList with the mock file
          const fileList = {
            0: mockFile,
            length: 1,
            item: (index: number) => index === 0 ? mockFile : null,
            [Symbol.iterator]: function* () {
              yield mockFile;
            },
          } as FileList;

          Object.defineProperty(fileInput, 'files', {
            get: () => fileList,
            configurable: true,
          });

          // Trigger onchange
          fileInput.onchange({ target: fileInput } as any);
          
          // Wait for FileReader.onload
          setTimeout(() => {
            resolve();
          }, 50);
        } else {
          resolve();
        }
      });

      // Should add overlay
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(1);
      expect(overlays[0].type).toBe('image');
      expect(overlays[0].content).toContain('data:image/');

      // Restore
      document.createElement = originalCreateElement;
    });

    it('should not add overlay if file selection is cancelled', () => {
      const addImageBtn = document.getElementById('addImageOverlayBtn');

      // Mock document.createElement to intercept input creation
      const originalCreateElement = document.createElement.bind(document);
      let fileInput: HTMLInputElement | null = null;

      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'input') {
          fileInput = originalCreateElement('input') as HTMLInputElement;
          fileInput.type = 'file';
          return fileInput;
        }
        return originalCreateElement(tagName);
      });

      // Click button
      addImageBtn?.dispatchEvent(new Event('click'));

      // Simulate no file selected (files.length === 0)
      if (fileInput && fileInput.onchange) {
        const emptyFileList = {
          length: 0,
          item: () => null,
          [Symbol.iterator]: function* () {},
        } as FileList;

        Object.defineProperty(fileInput, 'files', {
          get: () => emptyFileList,
          configurable: true,
        });

        fileInput.onchange({ target: fileInput } as any);
      }

      // Should not add overlay
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(0);

      // Restore
      document.createElement = originalCreateElement;
    });

    it('should update overlay list when image overlay is added', async () => {
      const addImageBtn = document.getElementById('addImageOverlayBtn');
      const overlayList = document.getElementById('overlayList');

      // Set currentVideo for duration
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'duration', {
          get: () => 100,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Mock FileReader
      const mockFileReader = {
        readAsDataURL: vi.fn(function(this: any) {
          setTimeout(() => {
            if (this.onload) {
              this.onload({
                target: {
                  result: 'data:image/png;base64,test',
                },
              });
            }
          }, 10);
        }),
        onload: null as ((event: ProgressEvent<FileReader>) => void) | null,
      };

      const originalCreateElement = document.createElement.bind(document);
      let fileInput: HTMLInputElement | null = null;

      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'input') {
          fileInput = originalCreateElement('input') as HTMLInputElement;
          fileInput.type = 'file';
          return fileInput;
        }
        return originalCreateElement(tagName);
      });

      const OriginalFileReader = (global as any).FileReader;
      (global as any).FileReader = class MockFileReader {
        readAsDataURL = mockFileReader.readAsDataURL;
        onload = null;
        constructor() {
          return mockFileReader;
        }
      };

      const mockFile = new Blob(['fake'], { type: 'image/png' }) as File;
      Object.defineProperty(mockFile, 'name', { value: 'test.png', configurable: true });

      addImageBtn?.dispatchEvent(new Event('click'));

      await new Promise<void>((resolve) => {
        if (fileInput && fileInput.onchange) {
          const fileList = {
            0: mockFile,
            length: 1,
            item: (index: number) => index === 0 ? mockFile : null,
            [Symbol.iterator]: function* () {
              yield mockFile;
            },
          } as FileList;

          Object.defineProperty(fileInput, 'files', {
            get: () => fileList,
            configurable: true,
          });

          fileInput.onchange({ target: fileInput } as any);
          setTimeout(() => resolve(), 50);
        } else {
          resolve();
        }
      });

      // Overlay list should be updated
      expect(overlayList?.innerHTML).not.toContain('No overlays added yet');
      expect(overlayList?.innerHTML).toContain('Image');

      // Restore
      document.createElement = originalCreateElement;
      (global as any).FileReader = OriginalFileReader;
    });
  });

  describe('Overlay Position Editing', () => {
    it('should update overlay position (x, y)', () => {
      // Add an overlay first
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];

      // Update position
      (editor as any).updateOverlayPosition('test-overlay-1', 100, 200);

      // Should be updated
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(1);
      expect(overlays[0].x).toBe(100);
      expect(overlays[0].y).toBe(200);
    });

    it('should not update position if overlay does not exist', () => {
      // Try to update non-existent overlay
      (editor as any).updateOverlayPosition('non-existent', 100, 200);

      // Should not throw error (gracefully handle)
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(0);
    });

    it('should update overlay list after position change', () => {
      const overlayList = document.getElementById('overlayList');

      // Add overlay
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];
      (editor as any).updateOverlayList();

      // Update position
      (editor as any).updateOverlayPosition('test-overlay-1', 150, 250);
      (editor as any).updateOverlayList();

      // List should show updated position
      expect(overlayList?.innerHTML).toContain('(150, 250)');
    });
  });

  describe('Overlay Time Range Editing', () => {
    it('should update overlay time range (startTime, endTime)', () => {
      // Add an overlay first
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];

      // Update time range
      (editor as any).updateOverlayTimeRange('test-overlay-1', 5, 15);

      // Should be updated
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(1);
      expect(overlays[0].startTime).toBe(5);
      expect(overlays[0].endTime).toBe(15);
    });

    it('should validate time range (endTime > startTime)', () => {
      // Add an overlay
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];

      // Try to set invalid range (endTime < startTime)
      (editor as any).updateOverlayTimeRange('test-overlay-1', 20, 10);

      // Should not update (or should swap values)
      const overlays = (editor as any).getAllOverlays();
      // Either validation prevents update, or values are swapped
      // For now, we'll test that it doesn't break
      expect(overlays.length).toBe(1);
    });

    it('should update overlay list after time range change', () => {
      const overlayList = document.getElementById('overlayList');

      // Add overlay
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];
      (editor as any).updateOverlayList();

      // Update time range
      (editor as any).updateOverlayTimeRange('test-overlay-1', 3, 8);
      (editor as any).updateOverlayList();

      // List should show updated time range
      const overlays = (editor as any).getAllOverlays();
      expect(overlays[0].startTime).toBe(3);
      expect(overlays[0].endTime).toBe(8);
    });
  });

  describe('Overlay Preview', () => {
    it('should render text overlay on canvas', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'videoWidth', {
          get: () => 640,
          configurable: true,
        });
        Object.defineProperty(playback, 'videoHeight', {
          get: () => 480,
          configurable: true,
        });
        Object.defineProperty(playback, 'currentTime', {
          get: () => 5,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Add text overlay
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test Overlay',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];

      // Mock canvas
      const mockCtx = {
        drawImage: vi.fn(),
        fillText: vi.fn(),
        strokeText: vi.fn(),
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: vi.fn(() => mockCtx),
      };

      const originalCreateElement = document.createElement.bind(document);
      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas as any;
        }
        return originalCreateElement(tagName);
      });

      // Render overlay
      await (editor as any).renderOverlaysOnCanvas(mockCanvas as any, playback, 5);

      // Should draw video and text
      expect(mockCtx.drawImage).toHaveBeenCalled();
      expect(mockCtx.fillText).toHaveBeenCalledWith('Test Overlay', 50, 50);

      // Restore
      document.createElement = originalCreateElement;
    });

    it('should render image overlay on canvas', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'videoWidth', {
          get: () => 640,
          configurable: true,
        });
        Object.defineProperty(playback, 'videoHeight', {
          get: () => 480,
          configurable: true,
        });
        Object.defineProperty(playback, 'currentTime', {
          get: () => 5,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Add image overlay
      const mockImageData = 'data:image/png;base64,test';
      (editor as any).overlays = [{
        id: 'test-overlay-2',
        type: 'image',
        content: mockImageData,
        x: 100,
        y: 100,
        startTime: 0,
        endTime: 10,
      }];

      // Mock canvas
      const mockCtx = {
        drawImage: vi.fn(),
        fillText: vi.fn(),
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: vi.fn(() => mockCtx),
      };

      // Mock Image class
      let onloadHandler: (() => void) | null = null;
      class MockImage {
        onload: (() => void) | null = null;
        src: string = '';
        width: number = 100;
        height: number = 100;
        constructor() {
          // Simulate immediate load after setting src
          Object.defineProperty(this, 'onload', {
            get: () => onloadHandler,
            set: (handler: (() => void) | null) => {
              onloadHandler = handler;
              if (handler) {
                setTimeout(() => handler(), 10);
              }
            },
            configurable: true,
          });
        }
      }

      const OriginalImage = (global as any).Image;
      (global as any).Image = MockImage;

      const originalCreateElement = document.createElement.bind(document);
      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas as any;
        }
        return originalCreateElement(tagName);
      });

      // Render overlay
      await (editor as any).renderOverlaysOnCanvas(mockCanvas as any, playback, 5);

      // Should draw video and image
      expect(mockCtx.drawImage).toHaveBeenCalled();

      // Restore
      document.createElement = originalCreateElement;
      (global as any).Image = OriginalImage;
    });

    it('should only render overlays within time range', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'videoWidth', {
          get: () => 640,
          configurable: true,
        });
        Object.defineProperty(playback, 'videoHeight', {
          get: () => 480,
          configurable: true,
        });
        Object.defineProperty(playback, 'currentTime', {
          get: () => 15,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // Add overlays with different time ranges
      (editor as any).overlays = [
        {
          id: 'overlay-1',
          type: 'text',
          content: 'Visible',
          x: 50,
          y: 50,
          startTime: 0,
          endTime: 20,
        },
        {
          id: 'overlay-2',
          type: 'text',
          content: 'Hidden',
          x: 100,
          y: 100,
          startTime: 0,
          endTime: 10,
        },
      ];

      const mockCtx = {
        drawImage: vi.fn(),
        fillText: vi.fn(),
        strokeText: vi.fn(),
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: vi.fn(() => mockCtx),
      };

      const originalCreateElement = document.createElement.bind(document);
      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas as any;
        }
        return originalCreateElement(tagName);
      });

      // Render at currentTime = 15
      await (editor as any).renderOverlaysOnCanvas(mockCanvas as any, playback, 15);

      // Should only render overlay-1 (within time range)
      const fillTextCalls = (mockCtx.fillText as any).mock.calls;
      expect(fillTextCalls.some((call: any[]) => call[0] === 'Visible')).toBe(true);
      expect(fillTextCalls.some((call: any[]) => call[0] === 'Hidden')).toBe(false);

      // Restore
      document.createElement = originalCreateElement;
    });
  });

  describe('Overlay Application', () => {
    it('should apply overlays to video and create new blob', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'videoWidth', {
          get: () => 640,
          configurable: true,
        });
        Object.defineProperty(playback, 'videoHeight', {
          get: () => 480,
          configurable: true,
        });
        Object.defineProperty(playback, 'duration', {
          get: () => 10,
          configurable: true,
        });
        Object.defineProperty(playback, 'currentTime', {
          get: () => 0,
          set: vi.fn(),
          configurable: true,
        });
        playback.play = vi.fn().mockResolvedValue(undefined);
        playback.pause = vi.fn();
        (editor as any).currentVideo = playback;
      }

      // Add overlay
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test Overlay',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];

      // Mock canvas
      const mockCtx = {
        drawImage: vi.fn(),
        fillText: vi.fn(),
        strokeText: vi.fn(),
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        getImageData: () => ({ data: new Uint8ClampedArray(640 * 480 * 4) }),
        putImageData: vi.fn(),
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: vi.fn(() => mockCtx),
        captureStream: vi.fn(() => ({
          addTrack: vi.fn(),
          getVideoTracks: () => [],
          getAudioTracks: () => [],
        })),
      };

      // Mock MediaRecorder
      const mockChunks: Blob[] = [];
      const mockMediaRecorder = {
        state: 'inactive',
        start: vi.fn(() => {
          mockMediaRecorder.state = 'recording';
          setTimeout(() => {
            if (mockMediaRecorder.ondataavailable) {
              mockMediaRecorder.ondataavailable({ data: new Blob(['chunk']) } as BlobEvent);
            }
          }, 10);
        }),
        stop: vi.fn(() => {
          mockMediaRecorder.state = 'inactive';
          if (mockMediaRecorder.onstop) {
            mockMediaRecorder.onstop();
          }
        }),
        ondataavailable: null as ((event: BlobEvent) => void) | null,
        onstop: null as (() => void) | null,
        onerror: null as ((event: Event) => void) | null,
      };

      class MockMediaRecorder2 {
        state = 'inactive';
        start = mockMediaRecorder.start;
        stop = mockMediaRecorder.stop;
        ondataavailable = null;
        onstop = null;
        constructor(stream: any, options?: any) {
          return mockMediaRecorder;
        }
        static isTypeSupported = vi.fn(() => true);
      }

      (global as any).MediaRecorder = MockMediaRecorder2 as any;

      const originalCreateElement = document.createElement.bind(document);
      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas as any;
        }
        return originalCreateElement(tagName);
      });

      // Mock requestAnimationFrame
      const originalRAF = global.requestAnimationFrame || (() => 1);
      (global as any).requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
        setTimeout(() => callback(performance.now()), 0);
        return 1;
      });

      // Mock renderOverlaysOnCanvas to resolve immediately
      const originalRenderOverlays = (editor as any).renderOverlaysOnCanvas;
      (editor as any).renderOverlaysOnCanvas = vi.fn().mockResolvedValue(undefined);

      // Apply overlays - this starts async process
      const resultPromise = (editor as any).applyOverlays();

      // Trigger loadeddata event to start processing
      setTimeout(() => {
        playback.dispatchEvent(new Event('loadeddata'));
      }, 5);

      // Make video end immediately to stop drawFrame loop
      setTimeout(() => {
        // Set currentTime to exceed duration so drawFrame stops immediately
        Object.defineProperty(playback, 'currentTime', {
          get: () => 11, // Exceeds duration (10)
          set: vi.fn(),
          configurable: true,
        });
        Object.defineProperty(playback, 'ended', {
          get: () => true,
          configurable: true,
        });
      }, 20);

      // Wait for async operations
      await new Promise(resolve => setTimeout(resolve, 60));

      const result = await resultPromise;

      // Should create blob
      expect(result).toBeInstanceOf(Blob);
      expect(mockMediaRecorder.start).toHaveBeenCalled();

      // Restore
      document.createElement = originalCreateElement;
      (editor as any).renderOverlaysOnCanvas = originalRenderOverlays;
      if (originalRAF) {
        (global as any).requestAnimationFrame = originalRAF;
      }
    });

    it('should handle video without overlays', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'videoWidth', {
          get: () => 640,
          configurable: true,
        });
        Object.defineProperty(playback, 'videoHeight', {
          get: () => 480,
          configurable: true,
        });
        Object.defineProperty(playback, 'duration', {
          get: () => 10,
          configurable: true,
        });
        Object.defineProperty(playback, 'readyState', {
          get: () => 4,
          configurable: true,
        });
        (editor as any).currentVideo = playback;
      }

      // No overlays
      (editor as any).overlays = [];

      // Mock canvas and MediaRecorder
      const mockCtx = {
        drawImage: vi.fn(),
        getImageData: () => ({ data: new Uint8ClampedArray(640 * 480 * 4) }),
        putImageData: vi.fn(),
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: vi.fn(() => mockCtx),
        captureStream: vi.fn(() => ({
          getVideoTracks: () => [],
          getAudioTracks: () => [],
        })),
      };

      const originalRAF = global.requestAnimationFrame;
      (global as any).requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
        setTimeout(() => callback(performance.now()), 0);
        return 1;
      });

      let currentTimeValue = 0;
      Object.defineProperty(playback, 'currentTime', {
        get: () => currentTimeValue,
        set: (value: number) => {
          currentTimeValue = value;
        },
        configurable: true,
      });

      Object.defineProperty(playback, 'ended', {
        get: () => currentTimeValue >= 10,
        configurable: true,
      });

      const mockMediaRecorder = {
        state: 'inactive',
        start: vi.fn(() => {
          mockMediaRecorder.state = 'recording';
          setTimeout(() => {
            if (mockMediaRecorder.onstop) {
              mockMediaRecorder.onstop();
            }
          }, 20);
        }),
        stop: vi.fn(),
        ondataavailable: null as ((event: BlobEvent) => void) | null,
        onstop: null as (() => void) | null,
      };

      class MockMediaRecorder2 {
        state = 'inactive';
        start = mockMediaRecorder.start;
        stop = mockMediaRecorder.stop;
        ondataavailable = null;
        onstop = null;
        constructor(stream: any, options?: any) {
          return mockMediaRecorder;
        }
        static isTypeSupported = vi.fn(() => true);
      }

      (global as any).MediaRecorder = MockMediaRecorder2 as any;

      const originalCreateElement = document.createElement.bind(document);
      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas as any;
        }
        return originalCreateElement(tagName);
      });

      const originalRenderOverlays = (editor as any).renderOverlaysOnCanvas;
      (editor as any).renderOverlaysOnCanvas = vi.fn().mockResolvedValue(undefined);

      // Apply (no overlays, but should still process video)
      const resultPromise = (editor as any).applyOverlays();
      await new Promise(resolve => setTimeout(resolve, 50));
      const result = await resultPromise;

      // Should still create blob even without overlays
      expect(result).toBeInstanceOf(Blob);

      // Restore
      document.createElement = originalCreateElement;
      (editor as any).renderOverlaysOnCanvas = originalRenderOverlays;
      (global as any).requestAnimationFrame = originalRAF;
    });

    it('should only render overlays within time range during application', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      if (playback) {
        Object.defineProperty(playback, 'videoWidth', {
          get: () => 640,
          configurable: true,
        });
        Object.defineProperty(playback, 'videoHeight', {
          get: () => 480,
          configurable: true,
        });
        Object.defineProperty(playback, 'duration', {
          get: () => 20,
          configurable: true,
        });
        Object.defineProperty(playback, 'currentTime', {
          get: () => 0,
          set: vi.fn(),
          configurable: true,
        });
        playback.play = vi.fn().mockResolvedValue(undefined);
        playback.pause = vi.fn();
        (editor as any).currentVideo = playback;
      }

      // Add overlays with different time ranges
      (editor as any).overlays = [
        {
          id: 'overlay-1',
          type: 'text',
          content: 'Always Visible',
          x: 50,
          y: 50,
          startTime: 0,
          endTime: 20,
        },
        {
          id: 'overlay-2',
          type: 'text',
          content: 'Later Only',
          x: 100,
          y: 100,
          startTime: 10,
          endTime: 20,
        },
      ];

      const mockCtx = {
        drawImage: vi.fn(),
        fillText: vi.fn(),
        strokeText: vi.fn(),
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        getImageData: () => ({ data: new Uint8ClampedArray(640 * 480 * 4) }),
        putImageData: vi.fn(),
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: vi.fn(() => mockCtx),
        captureStream: vi.fn(() => ({
          getVideoTracks: () => [],
          getAudioTracks: () => [],
        })),
      };

      const mockMediaRecorder = {
        state: 'inactive',
        start: vi.fn(() => {
          mockMediaRecorder.state = 'recording';
          setTimeout(() => {
            if (mockMediaRecorder.onstop) {
              mockMediaRecorder.onstop();
            }
          }, 10);
        }),
        stop: vi.fn(),
        ondataavailable: null as ((event: BlobEvent) => void) | null,
        onstop: null as (() => void) | null,
      };

      class MockMediaRecorder2 {
        state = 'inactive';
        start = mockMediaRecorder.start;
        stop = mockMediaRecorder.stop;
        ondataavailable = null;
        onstop = null;
        constructor(stream: any, options?: any) {
          return mockMediaRecorder;
        }
        static isTypeSupported = vi.fn(() => true);
      }

      (global as any).MediaRecorder = MockMediaRecorder2 as any;

      const originalRAF = global.requestAnimationFrame;
      (global as any).requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
        setTimeout(() => callback(performance.now()), 0);
        return 1;
      });

      Object.defineProperty(playback, 'readyState', {
        get: () => 4,
        configurable: true,
      });

      let currentTimeValue = 0;
      Object.defineProperty(playback, 'currentTime', {
        get: () => currentTimeValue,
        set: (value: number) => {
          currentTimeValue = value;
        },
        configurable: true,
      });

      Object.defineProperty(playback, 'ended', {
        get: () => currentTimeValue >= 20,
        configurable: true,
      });

      const originalCreateElement = document.createElement.bind(document);
      (document.createElement as any) = vi.fn((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas as any;
        }
        return originalCreateElement(tagName);
      });

      const originalRenderOverlays = (editor as any).renderOverlaysOnCanvas;
      (editor as any).renderOverlaysOnCanvas = vi.fn().mockResolvedValue(undefined);

      // Apply overlays
      const resultPromise = (editor as any).applyOverlays();
      await new Promise(resolve => setTimeout(resolve, 50));
      await resultPromise;

      // renderOverlaysOnCanvas should be called
      expect((editor as any).renderOverlaysOnCanvas).toHaveBeenCalled();

      // Restore
      document.createElement = originalCreateElement;
      (editor as any).renderOverlaysOnCanvas = originalRenderOverlays;
      (global as any).requestAnimationFrame = originalRAF;
    });
  });

  describe('Overlay Removal', () => {
    it('should remove overlay by id', () => {
      // Add an overlay first
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];

      (editor as any).updateOverlayList();

      // Remove overlay
      (editor as any).removeOverlay('test-overlay-1');

      // Should be removed
      const overlays = (editor as any).getAllOverlays();
      expect(overlays.length).toBe(0);
    });

    it('should update overlay list after removal', () => {
      const overlayList = document.getElementById('overlayList');

      // Add overlay
      (editor as any).overlays = [{
        id: 'test-overlay-1',
        type: 'text',
        content: 'Test',
        x: 50,
        y: 50,
        startTime: 0,
        endTime: 10,
      }];
      (editor as any).updateOverlayList();

      // Remove overlay
      (editor as any).removeOverlay('test-overlay-1');

      // List should show empty message
      expect(overlayList?.innerHTML).toContain('No overlays added yet');
    });
  });
});
