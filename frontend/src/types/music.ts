export type MusicProviderId = 'local' | 'spotify' | 'apple';

export interface Track {
  id: string;
  provider: MusicProviderId;
  providerTrackId?: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  artworkUrl?: string;
  localFileKey?: string;
  isDemo?: boolean;
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  artworkUrl?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ProviderConnectionStatus {
  provider: MusicProviderId;
  connected: boolean;
  accountLabel?: string;
  message: string;
}

export interface SearchResults {
  songs: Track[];
  artists: string[];
  albums: string[];
  playlists: Playlist[];
}

