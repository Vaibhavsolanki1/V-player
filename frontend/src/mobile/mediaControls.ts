import { rasterizeArtworkToPng } from '../services/metadata';
import type { Track } from '../types/music';

export type MediaControlCallbacks = {
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeekTo: (seconds: number) => void;
  onSeekBy: (deltaSeconds: number) => void;
};

let lastMetadataKey = '';

/**
 * Synchronizes OS lock-screen, notification, headphone, and Bluetooth media controls
 * using the standard MediaSession API (bridged cleanly on iOS/Android WebView & Capacitor).
 */
export function registerMediaControls(callbacks: MediaControlCallbacks): () => void {
  if (!('mediaSession' in navigator)) {
    return () => {};
  }

  const ms = navigator.mediaSession;
  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // Action unsupported on current platform
    }
  };

  safeSet('play', () => callbacks.onPlay());
  safeSet('pause', () => callbacks.onPause());
  safeSet('stop', () => callbacks.onStop());
  safeSet('nexttrack', () => callbacks.onNext());
  safeSet('previoustrack', () => callbacks.onPrevious());
  safeSet('seekbackward', (details) => {
    callbacks.onSeekBy(-(details.seekOffset ?? 10));
  });
  safeSet('seekforward', (details) => {
    callbacks.onSeekBy(details.seekOffset ?? 10);
  });
  safeSet('seekto', (details) => {
    if (typeof details.seekTime === 'number') {
      callbacks.onSeekTo(details.seekTime);
    }
  });

  return () => {
    safeSet('play', null);
    safeSet('pause', null);
    safeSet('stop', null);
    safeSet('nexttrack', null);
    safeSet('previoustrack', null);
    safeSet('seekbackward', null);
    safeSet('seekforward', null);
    safeSet('seekto', null);
  };
}

export async function updateMediaMetadata(
  track: Track | null,
  isPlaying: boolean,
  positionSeconds: number,
  durationSeconds: number,
): Promise<void> {
  if (!('mediaSession' in navigator)) {
    return;
  }

  const ms = navigator.mediaSession;
  ms.playbackState = isPlaying ? 'playing' : 'paused';

  if (track && 'MediaMetadata' in window) {
    const metadataKey = `${track.id}|${track.title}|${track.artist}|${track.artworkUrl ?? ''}`;
    if (metadataKey !== lastMetadataKey) {
      lastMetadataKey = metadataKey;
      const pngArtwork = track.artworkUrl
        ? await rasterizeArtworkToPng(track.artworkUrl)
        : '';

      ms.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: pngArtwork
          ? [
              { src: pngArtwork, sizes: '256x256', type: 'image/png' },
              { src: pngArtwork, sizes: '512x512', type: 'image/png' },
            ]
          : [],
      });
    }
  }

  if (typeof ms.setPositionState === 'function' && durationSeconds > 0) {
    try {
      ms.setPositionState({
        duration: durationSeconds,
        playbackRate: isPlaying ? 1 : 0,
        position: Math.min(Math.max(0, positionSeconds), durationSeconds),
      });
    } catch {
      // Ignore invalid position updates during track switches
    }
  }
}
