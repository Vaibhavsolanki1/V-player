import type { MusicProviderId, Track } from './music';

export type RepeatMode = 'off' | 'all' | 'one';

export type TurntableRpm = 16 | 24 | 33 | 45 | 78;

export type ScreensaverIdleSeconds = 0 | 30 | 60 | 180;

export type VinylBgMode = 'mario' | 'album' | 'custom' | 'void';

export type ThemeVariant = 'red' | 'grey' | 'white';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type ActivePanel = 'player' | 'library' | 'queue' | 'search' | 'settings';

export type LibraryTab =
  | 'all'
  | 'recent'
  | 'favorites'
  | 'albums'
  | 'artists'
  | 'playlists';

export interface UserPreferences {
  defaultProvider: MusicProviderId;
  volume: number;
  balance: number; // -1 (Left) to 1 (Right)
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  theme: ThemeVariant;
  animationsEnabled: boolean;
  crtScanlines: boolean;
  turntableRpm: TurntableRpm;
  screensaverIdleSeconds: ScreensaverIdleSeconds;
  screensaverKeepAwake: boolean;
  vinylBgMode: VinylBgMode;
  vinylBgBlur: number;
  vinylCustomBgUrl: string | null;
}

export interface ProviderPlaybackSnapshot {
  status: PlaybackStatus;
  position: number;
  duration: number;
  track: Track | null;
  errorMessage?: string;
}

export interface ProviderAdapter {
  readonly id: MusicProviderId;
  readonly displayName: string;
  isAvailable: () => Promise<boolean>;
  play: (track: Track, startPosition?: number) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  seek: (seconds: number) => Promise<void>;
  setVolume: (volume: number) => void;
  setPlaybackRate?: (rate: number) => void;
  search?: (query: string) => Promise<Track[]>;
}

