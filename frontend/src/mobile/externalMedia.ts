import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { apiClient, hasConfiguredBackend } from '../services/api';
import type { MusicProviderId } from '../types/music';

export const PKG_APPLE_MUSIC = 'com.apple.android.music';
export const PKG_ECHO_MUSIC = 'echo.music.iad1tya';

export interface ExternalTrack {
  id: string;
  packageName: string;
  appName?: string;
  source?: 'apple' | 'echo' | 'other';
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  positionSeconds: number;
  isPlaying: boolean;
  artworkUrl: string | null;
  canPlay: boolean;
  canPause: boolean;
  canSkipNext: boolean;
  canSkipPrevious: boolean;
  canSeek: boolean;
}

export interface ExternalMediaSnapshot {
  granted: boolean;
  track: ExternalTrack | null;
  sessionsCount?: number;
}

interface ExternalMediaPlugin {
  getAccessStatus(): Promise<{ granted: boolean }>;
  requestAccess(): Promise<void>;
  getSystemVolume(): Promise<{ volume: number; muted: boolean }>;
  setSystemVolume(options: { volume: number; muted: boolean }): Promise<{ volume: number; muted: boolean }>;
  getNowPlaying(options?: { preferredPackage?: string }): Promise<ExternalMediaSnapshot>;
  sendCommand(options: {
    command: 'toggle' | 'play' | 'pause' | 'next' | 'previous' | 'seek';
    positionSeconds?: number;
    preferredPackage?: string;
  }): Promise<void>;
  openSourceApp(options?: { packageName?: string }): Promise<void>;
  addListener(
    eventName: 'nowPlayingChanged',
    listenerFunc: (snapshot: ExternalMediaSnapshot) => void,
  ): Promise<PluginListenerHandle>;
}

export const externalMedia = registerPlugin<ExternalMediaPlugin>('ExternalMedia');

export function supportsExternalMedia(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function supportsDesktopMedia(): boolean {
  return !Capacitor.isNativePlatform() && hasConfiguredBackend();
}

export function supportsBackgroundMediaSync(): boolean {
  return supportsExternalMedia() || supportsDesktopMedia();
}

export async function getSystemMediaVolume(): Promise<{ volume: number; muted: boolean } | null> {
  if (!supportsExternalMedia()) return null;
  try {
    return await externalMedia.getSystemVolume();
  } catch {
    return null;
  }
}

let volumeUpdateInFlight = false;
let pendingVolumeUpdate: { volume: number; muted: boolean } | null = null;

export async function setSystemMediaVolume(volume: number, muted: boolean): Promise<void> {
  if (!supportsExternalMedia()) return;
  pendingVolumeUpdate = { volume, muted };
  if (volumeUpdateInFlight) return;

  volumeUpdateInFlight = true;
  try {
    while (pendingVolumeUpdate) {
      const next = pendingVolumeUpdate;
      pendingVolumeUpdate = null;
      await externalMedia.setSystemVolume(next);
    }
  } catch {
    // Non-fatal
  } finally {
    volumeUpdateInFlight = false;
  }
}

export function getExternalPackageForProvider(provider: MusicProviderId): string | undefined {
  if (provider === 'apple') return PKG_APPLE_MUSIC;
  if (provider === 'echo') return PKG_ECHO_MUSIC;
  return undefined;
}

export function getProviderLabelForPackage(
  packageName?: string | null,
  fallbackAppName?: string,
): string {
  if (packageName === PKG_APPLE_MUSIC) return 'Apple Music';
  if (packageName === PKG_ECHO_MUSIC) return 'Echo Music';
  if (fallbackAppName) return fallbackAppName;
  return 'External Player';
}

export async function fetchBackgroundMediaSnapshot(
  preferredProvider: MusicProviderId,
): Promise<ExternalMediaSnapshot> {
  if (supportsExternalMedia()) {
    const preferredPackage = getExternalPackageForProvider(preferredProvider);
    return externalMedia.getNowPlaying(
      preferredPackage ? { preferredPackage } : undefined,
    );
  }

  if (supportsDesktopMedia()) {
    try {
      const res = await apiClient.getDesktopMedia(preferredProvider);
      if (!res.supported) {
        return { granted: false, track: null, sessionsCount: 0 };
      }
      const s = res.activeSession;
      return {
        granted: true,
        sessionsCount: res.sessions.length,
        track: s
          ? {
              id: s.id,
              packageName: s.id,
              appName: s.appName,
              source: s.source,
              title: s.title,
              artist: s.artist,
              album: s.album,
              durationSeconds: s.durationSeconds,
              positionSeconds: s.positionSeconds,
              isPlaying: s.isPlaying,
              artworkUrl: s.artworkUrl,
              canPlay: s.canPlay,
              canPause: s.canPause,
              canSkipNext: s.canSkipNext,
              canSkipPrevious: s.canSkipPrevious,
              canSeek: s.canSeek,
            }
          : null,
      };
    } catch {
      return { granted: false, track: null, sessionsCount: 0 };
    }
  }

  return { granted: false, track: null, sessionsCount: 0 };
}

export async function dispatchBackgroundMediaCommand(options: {
  command: 'toggle' | 'play' | 'pause' | 'next' | 'previous' | 'seek';
  positionSeconds?: number;
  track?: ExternalTrack | null;
  preferredProvider: MusicProviderId;
}): Promise<void> {
  if (supportsExternalMedia()) {
    await externalMedia.sendCommand({
      command: options.command,
      positionSeconds: options.positionSeconds,
      preferredPackage:
        options.track?.packageName ?? getExternalPackageForProvider(options.preferredProvider),
    });
    return;
  }

  if (supportsDesktopMedia()) {
    await apiClient.sendDesktopMediaCommand({
      command: options.command,
      positionSeconds: options.positionSeconds,
      sessionId: options.track?.id,
      preferred: options.preferredProvider,
    });
  }
}
