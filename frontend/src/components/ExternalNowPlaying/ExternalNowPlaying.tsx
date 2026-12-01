import React, { useCallback, useEffect, useState } from 'react';
import { DEFAULT_RETRO_ARTWORK } from '../../contexts/LibraryContext';
import {
  externalMedia,
  supportsExternalMedia,
  type ExternalMediaSnapshot,
} from '../../mobile/externalMedia';
import './ExternalNowPlaying.css';

export const ExternalNowPlaying: React.FC = () => {
  const [snapshot, setSnapshot] = useState<ExternalMediaSnapshot | null>(null);
  const [error, setError] = useState('');
  const [requestingAccess, setRequestingAccess] = useState(false);
  const sourceApp = snapshot?.track?.packageName === 'com.spotify.music'
    ? 'Spotify'
    : snapshot?.track?.packageName === 'com.apple.android.music'
      ? 'Apple Music'
      : null;

  const refresh = useCallback(async () => {
    try {
      const current = await externalMedia.getNowPlaying();
      setSnapshot(current);
      setError('');
    } catch (reason) {
      setSnapshot(null);
      setError(reason instanceof Error ? reason.message : 'Unable to read media session.');
    }
  }, []);

  useEffect(() => {
    if (!supportsExternalMedia()) return;

    let active = true;
    let listener: { remove: () => Promise<void> } | undefined;
    const update = (current: ExternalMediaSnapshot) => {
      if (active) {
        setSnapshot(current);
        setError('');
      }
    };

    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 2500);
    void externalMedia
      .addListener('nowPlayingChanged', update)
      .then((handle) => {
        if (active) listener = handle;
        else void handle.remove();
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Unable to listen for media updates.');
        }
      });

    return () => {
      active = false;
      window.clearInterval(intervalId);
      if (listener) void listener.remove();
    };
  }, [refresh]);

  const requestAccess = async () => {
    setRequestingAccess(true);
    setError('');
    try {
      await externalMedia.requestAccess();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to open Android settings.');
    } finally {
      setRequestingAccess(false);
    }
  };

  const sendCommand = async (command: 'toggle' | 'next' | 'previous') => {
    setError('');
    try {
      await externalMedia.sendCommand({ command });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to control external playback.');
    }
  };

  const openSourceApp = async () => {
    setError('');
    try {
      await externalMedia.openSourceApp();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to open music app.');
    }
  };

  if (!supportsExternalMedia()) return null;

  return (
    <section className="external-now-playing" aria-live="polite">
      {!snapshot?.granted ? (
        <div className="external-access-prompt">
          <div>
            <div className="external-now-playing-label">EXTERNAL MEDIA · ANDROID</div>
            <div className="external-now-playing-message">
              Allow notification access to show album art and control music from other apps.
            </div>
            {error && <div className="external-now-playing-error">{error}</div>}
          </div>
          <button
            type="button"
            className="retro-btn"
            onClick={() => void requestAccess()}
            disabled={requestingAccess}
          >
            {requestingAccess ? 'OPENING...' : 'ENABLE'}
          </button>
        </div>
      ) : snapshot.track ? (
        <div className="external-track">
          <img
            className="external-artwork"
            src={snapshot.track.artworkUrl || DEFAULT_RETRO_ARTWORK}
            alt={`${snapshot.track.album} cover`}
          />
          <div className="external-track-info">
            <div className="external-now-playing-label">SYSTEM NOW PLAYING</div>
            <div className="external-track-title" title={snapshot.track.title}>
              {snapshot.track.title}
            </div>
            <div className="external-track-artist" title={snapshot.track.artist}>
              {snapshot.track.artist} · {snapshot.track.album}
            </div>
            {error && <div className="external-now-playing-error">{error}</div>}
          </div>
          <div className="external-transport" aria-label="External playback controls">
            <button
              type="button"
              className="mini-btn"
              aria-label="Previous track"
              disabled={!snapshot.track.canSkipPrevious}
              onClick={() => void sendCommand('previous')}
            >
              PREV
            </button>
            <button
              type="button"
              className="retro-btn is-primary"
              aria-label={snapshot.track.isPlaying ? 'Pause external playback' : 'Resume external playback'}
              disabled={snapshot.track.isPlaying
                ? !snapshot.track.canPause
                : !snapshot.track.canPlay}
              onClick={() => void sendCommand('toggle')}
            >
              {snapshot.track.isPlaying ? 'PAUSE' : 'PLAY'}
            </button>
            <button
              type="button"
              className="mini-btn"
              aria-label="Next track"
              disabled={!snapshot.track.canSkipNext}
              onClick={() => void sendCommand('next')}
            >
              NEXT
            </button>
            {sourceApp && (
              <button
                type="button"
                className="retro-btn"
                aria-label={`Open ${sourceApp}`}
                onClick={() => void openSourceApp()}
              >
                {sourceApp.toUpperCase()} ↗
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="external-idle">
          <span className="external-now-playing-label">EXTERNAL MEDIA · ANDROID</span>
          <span className="external-now-playing-message">
            No music session from another app is active.
          </span>
          {error && <span className="external-now-playing-error">{error}</span>}
        </div>
      )}
    </section>
  );
};
