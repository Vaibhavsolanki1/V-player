import React from 'react';
import { DEFAULT_RETRO_ARTWORK } from '../../contexts/LibraryContext';
import { useMusicLibrary } from '../../hooks/useMusicLibrary';
import { usePlayback } from '../../hooks/usePlayback';
import './MusicInfo.css';

export const MusicInfo: React.FC = () => {
  const { currentTrack } = usePlayback();
  const { isFavorite, toggleFavorite } = useMusicLibrary();

  const fav = currentTrack ? isFavorite(currentTrack.id) : false;

  return (
    <>
      <div className="music-info-row">
        <div className="album-art-frame">
          <img
            className="album-art-img"
            src={currentTrack?.artworkUrl || DEFAULT_RETRO_ARTWORK}
            alt={currentTrack ? `${currentTrack.album} cover` : 'No artwork'}
          />
        </div>

        <div className="track-meta">
          <div className="track-title" title={currentTrack?.title ?? 'No Track Loaded'}>
            {currentTrack?.title ?? 'No Track Selected'}
          </div>
          <div className="track-artist" title={currentTrack?.artist ?? ''}>
            {currentTrack?.artist ?? 'Import local tracks in Library'}
          </div>

          <div className="track-sub-row">
            <span className="track-album">
              {currentTrack ? `${currentTrack.album} · ${currentTrack.provider.toUpperCase()}` : 'OFFLINE READY'}
            </span>

            {currentTrack && (
              <button
                type="button"
                className={`fav-heart-btn ${fav ? 'is-fav' : ''}`}
                onClick={() => toggleFavorite(currentTrack.id)}
                aria-pressed={fav}
                aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                title={fav ? 'Favorited' : 'Add to Favorites'}
              >
                <span>{fav ? '♥' : '♡'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="music-info-compact">
        <div className="music-info-compact-text">
          <span className="compact-track-title">
            {currentTrack?.title ?? 'No Track Selected'}
          </span>
          {currentTrack?.artist && (
            <span className="compact-track-artist"> · {currentTrack.artist}</span>
          )}
        </div>
        {currentTrack && (
          <button
            type="button"
            className={`fav-heart-btn ${fav ? 'is-fav' : ''}`}
            onClick={() => toggleFavorite(currentTrack.id)}
            aria-pressed={fav}
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <span>{fav ? '♥' : '♡'}</span>
          </button>
        )}
      </div>
    </>
  );
};

