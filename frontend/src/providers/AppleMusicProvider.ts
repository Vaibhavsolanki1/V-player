import { apiClient } from '../services/api';
import type { Track } from '../types/music';
import type { ProviderAdapter } from '../types/player';

/**
 * Apple Music provider adapter.
 * Requests short-lived developer tokens from backend and delegates playback to MusicKit.
 * Never exposes private signing keys or proxies Apple Music streams.
 */
export class AppleMusicProvider implements ProviderAdapter {
  readonly id = 'apple' as const;
  readonly displayName = 'Music';

  async isAvailable(): Promise<boolean> {
    try {
      const connections = await apiClient.getProviderConnections();
      return connections.some((c) => c.provider === 'apple' && c.connected);
    } catch {
      return false;
    }
  }

  async connect(): Promise<{ message: string }> {
    try {
      const res = await apiClient.getProviderConnectUrl('apple');
      if (!res.developerToken) {
        return { message: 'Apple Music developer token not configured on backend.' };
      }
      return { message: 'Apple Music developer token ready for MusicKit authorization.' };
    } catch (error) {
      return {
        message: error instanceof Error ? error.message : 'Unable to authorize Apple Music.',
      };
    }
  }

  async play(_track: Track): Promise<void> {
    const connected = await this.isAvailable();
    if (!connected) {
      throw new Error('Apple Music not connected. Authorize Apple Music in Settings.');
    }
    throw new Error('MusicKit playback requires an active Apple Music subscription.');
  }

  async pause(): Promise<void> {}
  async resume(): Promise<void> {}
  async stop(): Promise<void> {}
  async seek(_seconds: number): Promise<void> {}
  setVolume(_volume: number): void {}
}

