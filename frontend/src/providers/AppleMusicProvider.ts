import { apiClient } from '../services/api';
import type { Track } from '../types/music';
import type { ProviderAdapter } from '../types/player';

const APPLE_DEV_TOKEN_KEY = 'sideb_apple_dev_token';
const MUSICKIT_CDN_URL = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';

interface MusicKitInstance {
  isAuthorized: boolean;
  volume: number;
  authorize: () => Promise<string>;
  unauthorize: () => Promise<void>;
  setQueue: (options: { song?: string; url?: string }) => Promise<void>;
  play: () => Promise<void>;
  pause: () => void;
  stop: () => void;
  seekToTime: (seconds: number) => Promise<void>;
  api: {
    music: (path: string, query?: Record<string, string>) => Promise<unknown>;
  };
}

interface MusicKitGlobal {
  configure: (config: {
    developerToken: string;
    app: { name: string; build: string };
  }) => Promise<MusicKitInstance>;
  getInstance: () => MusicKitInstance;
}

export function getSavedAppleDeveloperToken(): string {
  try {
    return (localStorage.getItem(APPLE_DEV_TOKEN_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function setSavedAppleDeveloperToken(token: string): string {
  const trimmed = token.trim();
  try {
    if (trimmed) {
      localStorage.setItem(APPLE_DEV_TOKEN_KEY, trimmed);
    } else {
      localStorage.removeItem(APPLE_DEV_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return trimmed;
}

function getMusicKitGlobal(): MusicKitGlobal | undefined {
  return (window as unknown as { MusicKit?: MusicKitGlobal }).MusicKit;
}

async function loadMusicKitScript(): Promise<MusicKitGlobal> {
  const existing = getMusicKitGlobal();
  if (existing) return existing;

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = MUSICKIT_CDN_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Unable to load Apple MusicKit JS (check internet).'));
    document.head.appendChild(script);
  });

  const loaded = getMusicKitGlobal();
  if (!loaded) {
    throw new Error('Apple MusicKit JS failed to initialize.');
  }
  return loaded;
}

/**
 * Apple Music provider adapter.
 * Requests short-lived developer tokens from backend (or saved MusicKit token)
 * and delegates authorization and playback to official MusicKit JS.
 */
export class AppleMusicProvider implements ProviderAdapter {
  readonly id = 'apple' as const;
  readonly displayName = 'Apple Music';
  private instance: MusicKitInstance | null = null;

  async isAvailable(): Promise<boolean> {
    if (this.instance?.isAuthorized) {
      return true;
    }
    try {
      const connections = await apiClient.getProviderConnections();
      return connections.some((c) => c.provider === 'apple' && c.connected);
    } catch {
      return Boolean(getSavedAppleDeveloperToken());
    }
  }

  async connect(): Promise<{ connected: boolean; message: string }> {
    let developerToken = getSavedAppleDeveloperToken();

    if (!developerToken) {
      try {
        const res = await apiClient.getProviderConnectUrl('apple');
        developerToken = res.developerToken?.trim() ?? '';
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Unable to reach backend for Apple Music token.';
        return { connected: false, message: msg };
      }
    }

    if (!developerToken) {
      return {
        connected: false,
        message: 'Apple Music developer token not configured. Set it on backend or paste token below.',
      };
    }

    try {
      const mk = await loadMusicKitScript();
      const instance = await mk.configure({
        developerToken,
        app: { name: 'SIDE B', build: '1.0.0' },
      });
      this.instance = instance;
      await instance.authorize();
      return {
        connected: Boolean(instance.isAuthorized),
        message: instance.isAuthorized
          ? 'Apple Music authorized via MusicKit.'
          : 'Apple Music authorization cancelled.',
      };
    } catch (error) {
      return {
        connected: false,
        message: error instanceof Error ? error.message : 'Apple Music authorization failed.',
      };
    }
  }

  async play(track: Track): Promise<void> {
    if (!this.instance?.isAuthorized) {
      throw new Error('Apple Music not connected. Authorize Apple Music in Settings.');
    }
    if (!track.providerTrackId) {
      throw new Error('Missing Apple Music catalog track ID.');
    }
    await this.instance.setQueue({ song: track.providerTrackId });
    await this.instance.play();
  }

  async pause(): Promise<void> {
    this.instance?.pause();
  }

  async resume(): Promise<void> {
    await this.instance?.play();
  }

  async stop(): Promise<void> {
    this.instance?.stop();
  }

  async seek(seconds: number): Promise<void> {
    await this.instance?.seekToTime(seconds);
  }

  setVolume(volume: number): void {
    if (this.instance) {
      this.instance.volume = Math.max(0, Math.min(1, volume));
    }
  }

  async search(query: string): Promise<Track[]> {
    const q = query.trim();
    if (!q || !this.instance?.isAuthorized) {
      return [];
    }

    try {
      const response = (await this.instance.api.music('/v1/catalog/us/search', {
        term: q,
        types: 'songs',
        limit: '15',
      })) as {
        data?: {
          results?: {
            songs?: {
              data?: Array<{
                id: string;
                attributes?: {
                  name?: string;
                  artistName?: string;
                  albumName?: string;
                  durationInMillis?: number;
                  artwork?: { url?: string };
                };
              }>;
            };
          };
        };
      };

      const songs = response?.data?.results?.songs?.data ?? [];
      return songs.map((song) => {
        const attrs = song.attributes ?? {};
        const artTemplate = attrs.artwork?.url;
        return {
          id: `apple-${song.id}`,
          provider: 'apple' as const,
          providerTrackId: song.id,
          title: attrs.name ?? 'Unknown Track',
          artist: attrs.artistName ?? 'Unknown Artist',
          album: attrs.albumName ?? 'Apple Music',
          duration: Math.round((attrs.durationInMillis ?? 180000) / 1000),
          artworkUrl: artTemplate
            ? artTemplate.replace('{w}', '300').replace('{h}', '300')
            : undefined,
          addedAt: Date.now(),
        };
      });
    } catch {
      return [];
    }
  }
}
