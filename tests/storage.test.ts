import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VideoStorage } from '../src/storage/video-storage.ts';

// Mock localforage
const store = new Map<string, any>();

vi.mock('localforage', () => {
  return {
    default: {
      createInstance: vi.fn(() => ({
        ready: vi.fn().mockResolvedValue(undefined),
        setItem: vi.fn((key: string, value: any) => {
          store.set(key, value);
          return Promise.resolve(value);
        }),
        getItem: vi.fn((key: string) => {
          return Promise.resolve(store.get(key) || null);
        }),
        removeItem: vi.fn((key: string) => {
          store.delete(key);
          return Promise.resolve();
        }),
        iterate: vi.fn((callback: (value: any, key: string) => void) => {
          store.forEach((value, key) => callback(value, key));
          return Promise.resolve();
        }),
        length: vi.fn(() => Promise.resolve(store.size)),
        clear: vi.fn(() => {
          store.clear();
          return Promise.resolve();
        }),
      })),
    },
  };
});

describe('VideoStorage', () => {
  let storage: VideoStorage;

  beforeEach(async () => {
    // Clear store before each test
    store.clear();
    storage = new VideoStorage();
    await storage.init();
  });

  describe('Video Saving and Loading', () => {
    it('should save a video blob', async () => {
      const blob = new Blob(['test video data'], { type: 'video/webm' });
      const id = await storage.saveVideo(blob, 'test-video');

      expect(id).toBeDefined();
      expect(typeof id).toBe('string');
    });

    it('should retrieve a saved video', async () => {
      const blob = new Blob(['test video data'], { type: 'video/webm' });
      const id = await storage.saveVideo(blob, 'test-video');

      const savedVideo = await storage.getVideo(id);

      expect(savedVideo).not.toBeNull();
      expect(savedVideo?.id).toBe(id);
      expect(savedVideo?.name).toBe('test-video');
      expect(savedVideo?.blob).toBeInstanceOf(Blob);
    });

    it('should delete a video', async () => {
      const blob = new Blob(['test video data'], { type: 'video/webm' });
      const id = await storage.saveVideo(blob, 'test-video');

      await storage.deleteVideo(id);

      const deletedVideo = await storage.getVideo(id);
      expect(deletedVideo).toBeNull();
    });

    it('should list all saved videos', async () => {
      const blob1 = new Blob(['video 1'], { type: 'video/webm' });
      const blob2 = new Blob(['video 2'], { type: 'video/webm' });

      await storage.saveVideo(blob1, 'video-1');
      await storage.saveVideo(blob2, 'video-2');

      const videos = await storage.getAllVideos();
      expect(videos.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Storage Utilities', () => {
    it('should format bytes correctly', () => {
      expect(storage.formatBytes(0)).toBe('0 Bytes');
      expect(storage.formatBytes(1024)).toBe('1 KB');
      expect(storage.formatBytes(1048576)).toBe('1 MB');
      expect(storage.formatBytes(1073741824)).toBe('1 GB');
    });
  });
});
