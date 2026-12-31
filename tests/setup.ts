import { expect, afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/dom';
import '@testing-library/jest-dom';

// Mock MediaRecorder API
class MockMediaRecorder {
  stream: MediaStream;
  mimeType: string;
  state: 'inactive' | 'recording' | 'paused';
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
  private chunks: Blob[] = [];
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(stream: MediaStream, options?: { mimeType?: string }) {
    this.stream = stream;
    this.mimeType = options?.mimeType || 'video/webm';
    this.state = 'inactive';
    this.videoBitsPerSecond = 0;
    this.audioBitsPerSecond = 0;
  }

  start() {
    this.state = 'recording';
    setTimeout(() => {
      if (this.state === 'recording' && this.ondataavailable) {
        const blob = new Blob(['chunk'], { type: 'video/webm' });
        this.ondataavailable({ data: blob } as BlobEvent);
      }
    }, 10);
  }

  stop() {
    this.state = 'inactive';
    if (this.onstop) {
      this.onstop();
    }
  }

  pause() {
    this.state = 'paused';
  }

  resume() {
    if (this.state === 'paused') {
      this.state = 'recording';
    }
  }

  requestData() {}

  addEventListener() {}
  removeEventListener() {}
  dispatchEvent() { return false; }
}

(global as any).MediaRecorder = MockMediaRecorder;
(global.MediaRecorder as any).isTypeSupported = vi.fn(() => true);

// Mock URL.createObjectURL
global.URL.createObjectURL = vi.fn((blob: Blob) => `blob:${blob.size}`) as any;
global.URL.revokeObjectURL = vi.fn();

// Tests that run in the node environment have no DOM.
if (typeof HTMLVideoElement !== 'undefined') {
  // Mock HTMLVideoElement properties
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
    get: function() { return 640; },
    configurable: true,
  });

  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
    get: function() { return 480; },
    configurable: true,
  });

  Object.defineProperty(HTMLVideoElement.prototype, 'duration', {
    get: function() { return 10; },
    configurable: true,
  });

  Object.defineProperty(HTMLVideoElement.prototype, 'currentTime', {
    get: function() { return 0; },
    set: function() {},
    configurable: true,
  });
}

// Cleanup after each test
afterEach(() => {
  // DOM cleanup is handled by happy-dom automatically
  if (typeof document !== 'undefined') document.body.innerHTML = '';
});
