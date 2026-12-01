import { audioEngine } from '../services/audio';
import { getAudioBlob } from '../services/storage';
import type { Track } from '../types/music';
import type { ProviderAdapter } from '../types/player';

export class LocalProvider implements ProviderAdapter {
  readonly id = 'local' as const;
  readonly displayName = 'Local';

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async play(track: Track, startPosition = 0): Promise<void> {
    if (track.isDemo) {
      await audioEngine.playDemoTrack(track.duration, startPosition);
      return;
    }

    if (!track.localFileKey) {
      throw new Error('Local audio file reference is missing.');
    }

    const blob = await getAudioBlob(track.localFileKey);
    if (!blob) {
      throw new Error('Local audio file not found in device storage.');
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

