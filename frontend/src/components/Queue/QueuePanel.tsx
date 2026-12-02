import React, { useState } from 'react';
import { DEFAULT_RETRO_ARTWORK } from '../../contexts/LibraryContext';
import { usePlayback } from '../../hooks/usePlayback';
import { formatDuration } from '../../services/storage';
import '../Library/LibraryPanel.css';

export const QueuePanel: React.FC = () => {
  const {
    queue,
    currentTrack,
    playTrack,
    removeFromQueue,
    reorderQueue,
    clearQueue,
  } = usePlayback();

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  return (
    <div className="panel-container">
      <div className="panel-header">
        <span className="panel-title">Playback Queue ({queue.length})</span>
        <button type="button" className="retro-btn is-danger" onClick={clearQueue}>
          Clear Upcoming
        </button>
      </div>

      <div className="panel-scroll">
        {queue.length === 0 ? (
          <div className="empty-state">Queue is empty. Select a track from Library.</div>
        ) : (
          queue.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id;
            return (
              <div
                key={`${track.id}-${idx}`}
                className={`track-row ${isCurrent ? 'is-current' : ''}`}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    reorderQueue(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
              >
                <img
                  className="track-row-thumb"
                  src={track.artworkUrl || DEFAULT_RETRO_ARTWORK}
                  alt=""
                  loading="lazy"
                  onClick={() => void playTrack(track)}
                />
                <button
                  type="button"
                  className="track-row-main"
                  onClick={() => void playTrack(track)}
                >
                  <span className="track-row-title">
                    {isCurrent ? '▶ ' : `${idx + 1}. `}
                    {track.title}
                  </span>
                  <span className="track-row-sub">
                    {track.artist} · {formatDuration(track.duration)}
                  </span>
                </button>
                <div className="track-row-actions">
                  <button
                    type="button"
                    className="mini-btn"
                    disabled={idx === 0}
                    onClick={() => reorderQueue(idx, idx - 1)}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="mini-btn"
                    disabled={idx === queue.length - 1}
                    onClick={() => reorderQueue(idx, idx + 1)}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => removeFromQueue(track.id)}
                    title="Remove from queue"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

