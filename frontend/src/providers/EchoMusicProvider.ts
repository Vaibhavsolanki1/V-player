import { audioEngine } from '../services/audio';
import { getAudioBlob } from '../services/storage';
import type { Track } from '../types/music';
import type { ProviderAdapter } from '../types/player';

/**
 * Echo Music provider adapter (Play-Protect safe — no NotificationListenerService).
 * Plays audio tracks imported from Echo Music downloads stored locally on the device.
 */
export class EchoMusicProvider implements ProviderAdapter {
  readonly id = 'echo' as const;
  readonly displayName = 'Echo Music';

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async connect(): Promise<{ connected: boolean; message: string }> {
    return {
      connected: true,
      message: 'Echo Music ready — import your Echo Music audio files to play them on the deck.',
    };
  }

  async play(track: Track, startPosition = 0): Promise<void> {
    if (!track.localFileKey) {
      throw new Error('Import Echo Music audio files in Library or Settings to play.');
    }

    const blob = await getAudioBlob(track.localFileKey);
    if (!blob) {
      throw new Error('Echo Music track file not found in device storage.');
    }

    await audioEngine.loadAndPlayBlob(blob, startPosition);
  }

  async pause(): Promise<void> {
    audioEngine.pause();
  }

  async resume(): Promise<void> {
    await audioEngine.resume();
  }

  async stop(): Promise<void> {
    audioEngine.stop();
  }

  async seek(seconds: number): Promise<void> {
    audioEngine.seek(seconds);
  }

  setVolume(volume: number): void {
    audioEngine.setVolume(volume);
  }

  setBalance(balance: number): void {
    audioEngine.setBalance(balance);
  }

  setPlaybackRate(rate: number): void {
    audioEngine.setPlaybackRate(rate);
  }
}
