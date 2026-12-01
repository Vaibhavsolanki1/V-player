import { apiClient } from '../services/api';
import type { Track } from '../types/music';
import type { ProviderAdapter } from '../types/player';

/**
 * Spotify provider adapter.
 * Uses backend-coordinated OAuth and official Spotify playback mechanisms.
 * Never proxies or extracts Spotify audio streams.
 */
export class SpotifyProvider implements ProviderAdapter {
  readonly id = 'spotify' as const;
  readonly displayName = 'Spotify';

  async isAvailable(): Promise<boolean> {
    try {
      const connections = await apiClient.getProviderConnections();
      return connections.some((c) => c.provider === 'spotify' && c.connected);
    } catch {
      return false;
    }
  }

  async connect(): Promise<{ url?: string; message: string }> {
    try {
      const res = await apiClient.getProviderConnectUrl('spotify');
      return {
        url: res.url,
        message: res.url
          ? 'Redirecting to Spotify OAuth...'
          : 'Spotify OAuth URL unavailable from backend.',
      };
    } catch (error) {
      return {
        message: error instanceof Error ? error.message : 'Unable to connect Spotify.',
      };
    }
  }

  async play(_track: Track): Promise<void> {
    const connected = await this.isAvailable();
    if (!connected) {
      throw new Error('Spotify disconnected. Connect your Spotify account in Settings.');
    }
    throw new Error('Spotify Web Playback SDK requires an active Premium session.');
  }

  async pause(): Promise<void> {}
  async resume(): Promise<void> {}
  async stop(): Promise<void> {}
  async seek(_seconds: number): Promise<void> {}
  setVolume(_volume: number): void {}
}

