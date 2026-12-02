import React, { useEffect, useMemo, useState } from 'react';
import { DEFAULT_RETRO_ARTWORK } from '../../contexts/LibraryContext';
import { useMusicLibrary } from '../../hooks/useMusicLibrary';
import { usePlayback } from '../../hooks/usePlayback';
import { formatDuration } from '../../services/storage';
import type { Track } from '../../types/music';
import '../Library/LibraryPanel.css';

export const SearchPanel: React.FC = () => {
  const { searchLibrary } = useMusicLibrary();
  const { activeProvider, playTrack, addToQueue, searchProviderTracks } = usePlayback();
  const [query, setQuery] = useState('');
  const [remoteSongs, setRemoteSongs] = useState<Track[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);

  const localResults = useMemo(
    () => searchLibrary(query, activeProvider),
    [searchLibrary, query, activeProvider],
  );

  useEffect(() => {
    if (activeProvider !== 'apple') {
      setRemoteSongs([]);
      setIsSearchingRemote(false);
      return;
    }

    const q = query.trim();
    if (!q) {
      setRemoteSongs([]);
      setIsSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setIsSearchingRemote(true);
    const timer = window.setTimeout(() => {
      void searchProviderTracks(q)
        .then((tracks) => {
          if (!cancelled) {
            setRemoteSongs(tracks);
            setIsSearchingRemote(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setRemoteSongs([]);
            setIsSearchingRemote(false);
          }
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeProvider, query, searchProviderTracks]);

  const songs = activeProvider === 'apple' ? remoteSongs : localResults.songs;

  return (
    <div className="panel-container">
      <div className="panel-header">
        <span className="panel-title">Search · {activeProvider.toUpperCase()}</span>
      </div>

      <input
        type="search"
        className="retro-input"
        style={{ flex: 'none' }}
        placeholder={
          activeProvider === 'apple'
            ? 'Search Apple Music catalog (requires authorization)...'
            : `Search songs, artists, albums, playlists in ${activeProvider}...`
        }
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />

      <div className="panel-scroll">
        {isSearchingRemote ? (
          <div className="empty-state">Searching Apple Music catalog...</div>
        ) : songs.length === 0 && localResults.playlists.length === 0 ? (
          <div className="empty-state">
            {activeProvider === 'apple' && !query.trim()
              ? 'Type a song or artist name to search Apple Music.'
              : `No matching results in ${activeProvider.toUpperCase()}.`}
          </div>
        ) : (
          <>
            {songs.map((track) => (
              <div key={track.id} className="track-row">
                <img
                  className="track-row-thumb"
                  src={track.artworkUrl || DEFAULT_RETRO_ARTWORK}
                  alt=""
                  loading="lazy"
                  onClick={() => void playTrack(track, songs)}
                />
                <button
                  type="button"
                  className="track-row-main"
                  onClick={() => void playTrack(track, songs)}
                >
                  <span className="track-row-title">{track.title}</span>
                  <span className="track-row-sub">
                    {track.artist} · {track.album} · {formatDuration(track.duration)}
                  </span>
                </button>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => addToQueue(track, false)}
                >
                  +Q
                </button>
              </div>
            ))}

            {activeProvider !== 'apple' && localResults.artists.length > 0 && (
              <div className="group-card">
                <span className="track-row-sub">
                  Artists: {localResults.artists.slice(0, 4).join(', ')}
                </span>
              </div>
            )}

            {activeProvider !== 'apple' && localResults.albums.length > 0 && (
              <div className="group-card">
                <span className="track-row-sub">
                  Albums: {localResults.albums.slice(0, 4).join(', ')}
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
