import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { extractAudioMetadata } from '../services/metadata';
import {
  clearLocalLibraryStorage,
  deleteStoredPlaylist,
  deleteStoredTrack,
  getAllPlaylists,
  getAllStoredTracks,
  getMetaValue,
  savePlaylist,
  saveStoredTrack,
  setMetaValue,
} from '../services/storage';
import type { MusicProviderId, Playlist, SearchResults, Track } from '../types/music';

/** Crisp monochrome pixel-art cover matching the retro CRT silhouette aesthetic */
export const DEFAULT_RETRO_ARTWORK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">
      <rect width="32" height="32" fill="#2c2621"/>
      <rect x="0" y="0" width="32" height="10" fill="#6b5e50"/>
      <rect x="2" y="2" width="8" height="3" fill="#b4a38d"/>
      <rect x="20" y="3" width="9" height="4" fill="#c7b7a0"/>
      <rect x="6" y="7" width="14" height="5" fill="#9c8d7a"/>
      <rect x="0" y="10" width="32" height="12" fill="#8d7e6c"/>
      <rect x="19" y="9" width="7" height="4" fill="#dcd0be"/>
      <rect x="11" y="13" width="6" height="5" fill="#181512"/>
      <rect x="10" y="15" width="2" height="3" fill="#181512"/>
      <rect x="16" y="12" width="3" height="2" fill="#181512"/>
      <rect x="9" y="18" width="9" height="14" fill="#12100e"/>
      <rect x="7" y="21" width="3" height="11" fill="#181512"/>
      <rect x="17" y="20" width="3" height="12" fill="#181512"/>
      <rect x="0" y="23" width="8" height="9" fill="#3a322b"/>
      <rect x="22" y="22" width="10" height="10" fill="#3a322b"/>
      <rect x="2" y="24" width="4" height="4" fill="#5c5044"/>
      <rect x="24" y="25" width="5" height="3" fill="#5c5044"/>
    </svg>`,
  );

const DEMO_TRACK: Track = {
  id: 'local-demo-lost-in-the-night',
  provider: 'local',
  title: 'Lost in the Night',
  artist: 'The Midnight',
  album: 'SIDE B Sessions',
  duration: 232,
  artworkUrl: DEFAULT_RETRO_ARTWORK,
  isDemo: true,
  addedAt: 1,
};

function parseFilenameToMeta(fileName: string): { title: string; artist: string } {
  const clean = fileName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const parts = clean.split(' - ');
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim() || 'Unknown Artist',
      title: parts.slice(1).join(' - ').trim() || clean,
    };
  }
  return {
    title: clean || 'Untitled Track',
    artist: 'Local Artist',
  };
}

function probeAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    const done = (dur: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 180);
    };
    probe.onloadedmetadata = () => done(probe.duration);
    probe.onerror = () => done(180);
    probe.src = url;
  });
}

interface LibraryContextValue {
  tracks: Track[];
  playlists: Playlist[];
  favoriteIds: string[];
  recentIds: string[];
  isLoading: boolean;
  importLocalFiles: (
    files: FileList | File[],
    targetProvider?: MusicProviderId,
  ) => Promise<Track[]>;
  removeTrack: (trackId: string) => Promise<void>;
  clearImportedTracks: () => Promise<void>;
  toggleFavorite: (trackId: string) => void;
  isFavorite: (trackId: string) => boolean;
  recordRecentlyPlayed: (trackId: string) => void;
  createPlaylist: (name: string) => Promise<Playlist | null>;
  renamePlaylist: (playlistId: string, name: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  searchLibrary: (query: string, provider: MusicProviderId) => SearchResults;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tracks, setTracks] = useState<Track[]>([DEMO_TRACK]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const [storedTracks, storedPlaylists, storedFavs, storedRecents] = await Promise.all([
        getAllStoredTracks(),
        getAllPlaylists(),
        getMetaValue<string[]>('favorite_ids', []),
        getMetaValue<string[]>('recent_ids', []),
      ]);
      if (!active) return;

      const hasDemo = storedTracks.some((t) => t.id === DEMO_TRACK.id);
      const mergedTracks = hasDemo
        ? storedTracks
        : [DEMO_TRACK, ...storedTracks];

      setTracks(mergedTracks.sort((a, b) => a.addedAt - b.addedAt));
      setPlaylists(storedPlaylists.sort((a, b) => b.updatedAt - a.updatedAt));
      setFavoriteIds(storedFavs);
      setRecentIds(storedRecents);
      setIsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const importLocalFiles = useCallback(
    async (files: FileList | File[], targetProvider: MusicProviderId = 'local') => {
      const fileArray = Array.from(files).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a|aac)$/i.test(f.name),
      );
      const created: Track[] = [];

      for (const file of fileArray) {
        const [duration, tags] = await Promise.all([
          probeAudioDuration(file),
          extractAudioMetadata(file),
        ]);
        const parsed = parseFilenameToMeta(file.name);
        const id = `${targetProvider}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const localFileKey = `blob-${id}`;
        const newTrack: Track = {
          id,
          provider: targetProvider,
          title: tags.title || parsed.title,
          artist: tags.artist || parsed.artist,
          album:
            tags.album || (targetProvider === 'echo' ? 'Echo Music' : 'Local Library'),
          duration,
          artworkUrl: tags.artworkUrl || DEFAULT_RETRO_ARTWORK,
          localFileKey,
          addedAt: Date.now(),
        };
        await saveStoredTrack(newTrack, file);
        created.push(newTrack);
      }

      if (created.length > 0) {
        setTracks((prev) => [...prev, ...created]);
      }
      return created;
    },
    [],
  );

  const removeTrack = useCallback(async (trackId: string) => {
    if (trackId === DEMO_TRACK.id) return;
    setTracks((prev) => {
      const target = prev.find((t) => t.id === trackId);
      if (target) {
        void deleteStoredTrack(target);
      }
      return prev.filter((t) => t.id !== trackId);
    });
    setFavoriteIds((prev) => {
      const next = prev.filter((id) => id !== trackId);
      void setMetaValue('favorite_ids', next);
      return next;
    });
  }, []);

  const clearImportedTracks = useCallback(async () => {
    await clearLocalLibraryStorage();
    setTracks([DEMO_TRACK]);
    setFavoriteIds([]);
    setRecentIds([]);
    await Promise.all([
      setMetaValue('favorite_ids', []),
      setMetaValue('recent_ids', []),
    ]);
  }, []);

  const toggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(trackId);
      const next = exists ? prev.filter((id) => id !== trackId) : [trackId, ...prev];
      void setMetaValue('favorite_ids', next);
      return next;
    });
  }, []);

  const isFavorite = useCallback(
    (trackId: string) => favoriteIds.includes(trackId),
    [favoriteIds],
  );

  const recordRecentlyPlayed = useCallback((trackId: string) => {
    setRecentIds((prev) => {
      const next = [trackId, ...prev.filter((id) => id !== trackId)].slice(0, 30);
      void setMetaValue('recent_ids', next);
      return next;
    });
  }, []);

  const createPlaylist = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const now = Date.now();
    const playlist: Playlist = {
      id: `pl-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      trackIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await savePlaylist(playlist);
    setPlaylists((prev) => [playlist, ...prev]);
    return playlist;
  }, []);

  const renamePlaylist = useCallback(async (playlistId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const updated = { ...pl, name: trimmed, updatedAt: Date.now() };
        void savePlaylist(updated);
        return updated;
      }),
    );
  }, []);

  const deletePlaylist = useCallback(async (playlistId: string) => {
    await deleteStoredPlaylist(playlistId);
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  const addTrackToPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId || pl.trackIds.includes(trackId)) return pl;
        const updated = {
          ...pl,
          trackIds: [...pl.trackIds, trackId],
          updatedAt: Date.now(),
        };
        void savePlaylist(updated);
        return updated;
      }),
    );
  }, []);

  const removeTrackFromPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const updated = {
          ...pl,
          trackIds: pl.trackIds.filter((id) => id !== trackId),
          updatedAt: Date.now(),
        };
        void savePlaylist(updated);
        return updated;
      }),
    );
  }, []);

  const reorderPlaylistTracks = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= pl.trackIds.length ||
            toIndex >= pl.trackIds.length
          ) {
            return pl;
          }
          const copy = [...pl.trackIds];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          const updated = { ...pl, trackIds: copy, updatedAt: Date.now() };
          void savePlaylist(updated);
          return updated;
        }),
      );
    },
    [],
  );

  const searchLibrary = useCallback(
    (query: string, provider: MusicProviderId): SearchResults => {
      const q = query.trim().toLowerCase();
      const scopedTracks = tracks.filter((t) => t.provider === provider);
      const matchingSongs = q
        ? scopedTracks.filter(
            (t) =>
              t.title.toLowerCase().includes(q) ||
              t.artist.toLowerCase().includes(q) ||
              t.album.toLowerCase().includes(q),
          )
        : scopedTracks;

      const artists = Array.from(new Set(matchingSongs.map((t) => t.artist)));
      const albums = Array.from(new Set(matchingSongs.map((t) => t.album)));
      const matchingPlaylists = q
        ? playlists.filter((p) => p.name.toLowerCase().includes(q))
        : playlists;

      return {
        songs: matchingSongs,
        artists,
        albums,
        playlists: matchingPlaylists,
      };
    },
    [tracks, playlists],
  );

  return (
    <LibraryContext.Provider
      value={{
        tracks,
        playlists,
        favoriteIds,
        recentIds,
        isLoading,
        importLocalFiles,
        removeTrack,
        clearImportedTracks,
        toggleFavorite,
        isFavorite,
        recordRecentlyPlayed,
        createPlaylist,
        renamePlaylist,
        deletePlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        reorderPlaylistTracks,
        searchLibrary,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export function useLibraryContext(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibraryContext must be used within LibraryProvider');
  return ctx;
}

