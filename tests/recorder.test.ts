import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VideoRecorder } from '../src/js/recorder';

describe('VideoRecorder', () => {
  let recorder: VideoRecorder;

  beforeEach(() => {
    recorder = new VideoRecorder();
    
    // Mock navigator.mediaDevices
    global.navigator = {
      ...global.navigator,
      mediaDevices: {
        getUserMedia: vi.fn(),
        getDisplayMedia: vi.fn(),
        enumerateDevices: vi.fn(),
      } as any,
    } as Navigator;
  });

  describe('Recording State Management', () => {
    it('should prevent multiple start calls when already recording', async () => {
      // Mock successful media stream
      const mockTracks = [
        { stop: vi.fn(), kind: 'video', enabled: true },
        { stop: vi.fn(), kind: 'audio', enabled: true },
      ];
      
      const mockStream = {
        getTracks: () => mockTracks,
        getVideoTracks: () => [mockTracks[0]],
        getAudioTracks: () => [mockTracks[1]],
      } as any;

      (navigator.mediaDevices.getUserMedia as any).mockResolvedValue(mockStream);

      // First start should succeed
      await recorder.start('camera');

      // Second start should be prevented (isRecording flag)
      // Note: This might not throw, but should be prevented by internal state
      const secondStart = recorder.start('camera');
      await expect(secondStart).rejects.toThrow();
    });

    it('should stop recording properly', async () => {
      const mockTracks = [
        { stop: vi.fn(), kind: 'video', enabled: true },
        { stop: vi.fn(), kind: 'audio', enabled: true },
      ];
      
      const mockStream = {
        getTracks: () => mockTracks,
        getVideoTracks: () => [mockTracks[0]],
        getAudioTracks: () => [mockTracks[1]],
      } as any;

      (navigator.mediaDevices.getUserMedia as any).mockResolvedValue(mockStream);

      await recorder.start('camera');
      await recorder.stop();

      // All tracks should be stopped
      mockTracks.forEach((track: any) => {
        expect(track.stop).toHaveBeenCalled();
      });
    });
  });
});
