// Recordings kept in the browser (IndexedDB). Nothing leaves the machine.
import { IndexedDbStore, type RecordStore } from './record-store.ts';

export interface SavedVideo {
    id: string;
    name: string;
    blob: Blob;
    createdAt: number;
    duration?: number;
    thumbnail?: string;
}

export class VideoStorage {
    private readonly store: RecordStore<SavedVideo>;

    constructor(store: RecordStore<SavedVideo> = new IndexedDbStore('WebCameraStudio', 'web-camera-studio-recordings')) {
        this.store = store;
    }

    async init(): Promise<void> {
        try {
            await this.store.ready();
            console.log('Video storage initialized');
        } catch (error) {
            throw new Error('Failed to initialize storage');
        }
    }

    async saveVideo(blob: Blob, name?: string): Promise<string> {
        const video: SavedVideo = {
            id: `video_${Date.now()}_${crypto.randomUUID()}`,
            name: name || `Recording ${new Date().toLocaleString()}`,
            blob: blob,
            createdAt: Date.now(),
        };

        try {
            await this.store.set(video.id, video);
            console.log('Video saved with ID:', video.id);
            return video.id;
        } catch (error) {
            throw new Error('Failed to save video');
        }
    }

    async getAllVideos(): Promise<SavedVideo[]> {
        try {
            const videos = await this.store.getAll();

            // Sort by createdAt descending (newest first)
            videos.sort((a, b) => b.createdAt - a.createdAt);
            return videos;
        } catch (error) {
            throw new Error('Failed to load videos');
        }
    }

    async getVideo(id: string): Promise<SavedVideo | null> {
        try {
            return await this.store.get(id);
        } catch (error) {
            throw new Error('Failed to get video');
        }
    }

    async deleteVideo(id: string): Promise<void> {
        try {
            await this.store.delete(id);
        } catch (error) {
            throw new Error('Failed to delete video');
        }
    }

    async getStorageUsage(): Promise<{ used: number; available: number }> {
        if ('storage' in navigator && 'estimate' in navigator.storage) {
            const estimate = await navigator.storage.estimate();
            return {
                used: estimate.usage || 0,
                available: estimate.quota || 0,
            };
        }
        return { used: 0, available: 0 };
    }

    formatBytes(bytes: number): string {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }

    async clearAll(): Promise<void> {
        try {
            await this.store.clear();
        } catch (error) {
            throw new Error('Failed to clear storage');
        }
    }
}
