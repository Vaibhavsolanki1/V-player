import React, { useMemo, useState } from 'react';
import { useMusicLibrary } from '../../hooks/useMusicLibrary';
import { usePlayback } from '../../hooks/usePlayback';
import { formatDuration } from '../../services/storage';
import '../Library/LibraryPanel.css';

export const SearchPanel: React.FC = () => {
  const { searchLibrary } = useMusicLibrary();
  const { activeProvider, playTrack, addToQueue } = usePlayback();
  const [query, setQuery] = useState('');

  const results = useMemo(
    () => searchLibrary(query, activeProvider),
    [searchLibrary, query, activeProvider],
  );

  return (
    <div className="panel-container">
      <div className="panel-header">
        <span className="panel-title">Search · {activeProvider.toUpperCase()}</span>
      </div>

      <input
        type="search"
        className="retro-input"
        style={{ flex: 'none' }}
        placeholder={`Search songs, artists, albums, playlists in ${activeProvider}...`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />

      <div className="panel-scroll">
        {results.songs.length === 0 && results.playlists.length === 0 ? (
          <div className="empty-state">
            No matching results in {activeProvider.toUpperCase()}.
          </div>
        ) : (
          <>
            {results.songs.map((track) => (
              <div key={track.id} className="track-row">
                <button
                  type="button"
                  className="track-row-main"
                  onClick={() => void playTrack(track, results.songs)}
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

            {results.artists.length > 0 && (
              <div className="group-card">
                <span className="track-row-sub">
                  Artists: {results.artists.slice(0, 4).join(', ')}
                </span>
              </div>
            )}

            {results.albums.length > 0 && (
              <div className="group-card">
                <span className="track-row-sub">
                  Albums: {results.albums.slice(0, 4).join(', ')}
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

