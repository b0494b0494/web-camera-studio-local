// Local storage manager for video recordings using LocalForage
// LocalForage: MIT License - secure and simple API
// All data stored locally in browser (IndexedDB/WebSQL/localStorage with auto-fallback)

import localforage from 'localforage';

export interface SavedVideo {
    id: string;
    name: string;
    blob: Blob;
    createdAt: number;
    duration?: number;
    thumbnail?: string;
}

export class VideoStorage {
    private store: LocalForage;
    private readonly storeName = 'web-camera-studio-recordings';

    constructor() {
        // Configure LocalForage
        this.store = localforage.createInstance({
            name: 'WebCameraStudio',
            storeName: this.storeName,
            description: 'Video recordings storage',
        });
    }

    async init(): Promise<void> {
        // LocalForage initializes automatically
        // Just verify it's ready
        try {
            await this.store.ready();
            console.log('Video storage initialized');
        } catch (error) {
            throw new Error('Failed to initialize storage');
        }
    }

    async saveVideo(blob: Blob, name?: string): Promise<string> {
        const video: SavedVideo = {
            id: `video_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            name: name || `Recording ${new Date().toLocaleString()}`,
            blob: blob,
            createdAt: Date.now(),
        };

        try {
            await this.store.setItem(video.id, video);
            console.log('Video saved with ID:', video.id);
            return video.id;
        } catch (error) {
            throw new Error('Failed to save video');
        }
    }

    async getAllVideos(): Promise<SavedVideo[]> {
        try {
            const videos: SavedVideo[] = [];
            
            await this.store.iterate((value: SavedVideo) => {
                videos.push(value);
            });

            // Sort by createdAt descending (newest first)
            videos.sort((a, b) => b.createdAt - a.createdAt);
            return videos;
        } catch (error) {
            throw new Error('Failed to load videos');
        }
    }

    async getVideo(id: string): Promise<SavedVideo | null> {
        try {
            const video = await this.store.getItem(id) as SavedVideo | null;
            return video;
        } catch (error) {
            throw new Error('Failed to get video');
        }
    }

    async deleteVideo(id: string): Promise<void> {
        try {
            await this.store.removeItem(id);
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
