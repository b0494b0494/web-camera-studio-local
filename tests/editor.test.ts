import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VideoEditor } from '../src/ui/editor.ts';

describe('VideoEditor', () => {
  let editor: VideoEditor;

  beforeEach(() => {
    // Reset DOM
    document.body.innerHTML = '';
    
    // Create minimal HTML structure for editor
    const playback = document.createElement('video');
    playback.id = 'playback';
    playback.style.display = 'block';
    document.body.appendChild(playback);

    // Create editor controls
    const brightnessSlider = document.createElement('input');
    brightnessSlider.type = 'range';
    brightnessSlider.min = '-100';
    brightnessSlider.id = 'brightness';
    brightnessSlider.value = '0';
    document.body.appendChild(brightnessSlider);

    const contrastSlider = document.createElement('input');
    contrastSlider.type = 'range';
    contrastSlider.min = '-100';
    contrastSlider.id = 'contrast';
    contrastSlider.value = '0';
    document.body.appendChild(contrastSlider);

    const saturationSlider = document.createElement('input');
    saturationSlider.type = 'range';
    saturationSlider.min = '-100';
    saturationSlider.id = 'saturation';
    saturationSlider.value = '0';
    document.body.appendChild(saturationSlider);

    const applyBtn = document.createElement('button');
    applyBtn.id = 'applyEditsBtn';
    document.body.appendChild(applyBtn);

    editor = new VideoEditor();
  });

  describe('Button Click Protection', () => {
    it('should prevent multiple simultaneous processing requests', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      
      // Mock WASM loading and processWithCanvas to simulate slow processing
      let processCount = 0;
      
      (editor as any).loadWASMIfAvailable = vi.fn().mockResolvedValue(false);
      (editor as any).processWithCanvas = vi.fn(async () => {
        processCount++;
        await new Promise(resolve => setTimeout(resolve, 50));
      });

      // Simulate applyEdits calls in quick succession
      const firstCall = (editor as any).applyEdits();
      
      // Immediately trigger second call (should be prevented)
      await new Promise(resolve => setTimeout(resolve, 5));
      const secondCall = (editor as any).applyEdits();
      
      await Promise.all([firstCall, secondCall]);
      
      // Wait a bit more to ensure all processing completes
      await new Promise(resolve => setTimeout(resolve, 60));
      
      // Should only process once (second call should return early)
      expect(processCount).toBe(1);
    });

    it('should disable button during processing', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      const applyBtn = document.getElementById('applyEditsBtn') as any;
      
      // Mock fast processing and WASM loading
      (editor as any).loadWASMIfAvailable = vi.fn().mockResolvedValue(false);
      (editor as any).processWithCanvas = vi.fn(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
      });

      // Start processing
      const processPromise = (editor as any).applyEdits();

      // Check button is disabled during processing
      await new Promise(resolve => setTimeout(resolve, 5));
      expect(applyBtn.disabled).toBe(true);
      expect((editor as any).isProcessing).toBe(true);

      // Wait for processing to complete
      await processPromise;
      
      // Button should be re-enabled and flag reset
      expect(applyBtn.disabled).toBe(false);
      expect((editor as any).isProcessing).toBe(false);
    }, 10000);
  });

  describe('Error Handling', () => {
    it('should reset processing flag even when error occurs', async () => {
      const playback = document.getElementById('playback') as HTMLVideoElement;
      const applyBtn = document.getElementById('applyEditsBtn') as any;

      // Mock WASM loading and error in processing
      (editor as any).loadWASMIfAvailable = vi.fn().mockResolvedValue(false);
      (editor as any).processWithCanvas = vi.fn(async () => {
        throw new Error('Processing failed');
      });
      
      try {
        await (editor as any).applyEdits();
      } catch (error) {
        // Error is expected
      }

      // Wait a bit for finally block to execute
      await new Promise(resolve => setTimeout(resolve, 20));

      // Processing flag should be reset
      expect((editor as any).isProcessing).toBe(false);
      expect(applyBtn.disabled).toBe(false);
    }, 10000);
  });
});
