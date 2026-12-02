import React from 'react';
import { usePlayback } from '../../hooks/usePlayback';
import { DEFAULT_PREFERENCES, formatDuration } from '../../services/storage';
import './MusicControls.css';

const VIS_ROWS = 8;

export const MusicControls: React.FC = () => {
  const {
    isPlaying,
    position,
    duration,
    volume,
    balance,
    muted,
    shuffle,
    repeat,
    spectrumBars,
    outputDevices,
    activeOutputDeviceId,
    selectOutputDevice,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seekTo,
    setVolume,
    setBalance,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setActivePanel,
    notify,
  } = usePlayback();

  const progressPct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const effectiveVolume = muted ? 0 : volume;
  const volumePct = effectiveVolume * 100;
  const balanceLabel =
    balance === 0 ? 'C' : balance < 0 ? `L${Math.round(Math.abs(balance) * 100)}` : `R${Math.round(balance * 100)}`;

  return (
    <div className="music-controls-wrap">
      {/* 16-Band Pixelated Music Visualiser */}
      <div className="pixel-visualiser" aria-label="Pixelated music visualiser" role="img">
        {spectrumBars.map((level, colIdx) => {
          const activeLevel = isPlaying ? level : 1;
          return (
            <div key={colIdx} className="vis-col">
              {Array.from({ length: VIS_ROWS }).map((_, rowIdx) => {
                const lit = rowIdx < activeLevel;
                const peak = lit && rowIdx >= VIS_ROWS - 2;
                return (
                  <span
                    key={rowIdx}
                    className={`vis-cell ${lit ? 'is-lit' : ''} ${peak ? 'is-peak' : ''}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Progress & Seek Bar */}
      <div className="progress-section">
        <input
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={0.5}
          value={Math.min(position, Math.max(1, duration))}
          onChange={(e) => void seekTo(Number(e.target.value))}
          aria-label="Seek playback position"
          className="progress-slider"
          style={{
            background: `linear-gradient(to right, var(--track-fill) ${progressPct}%, var(--track-empty) ${progressPct}%)`,
          }}
        />
        <div className="progress-times">
          <span>{formatDuration(position)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Main Transport Row */}
      <div className="transport-row">
        <button
          type="button"
          className={`ctrl-icon-btn ${shuffle ? 'is-active' : ''}`}
          onClick={toggleShuffle}
          aria-pressed={shuffle}
          aria-label="Toggle shuffle"
          title="Shuffle"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
          </svg>
        </button>

        <div className="transport-center">
          <button
            type="button"
            className="ctrl-icon-btn"
            onClick={() => void previousTrack()}
            aria-label="Previous track"
            title="Previous"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <rect x="4" y="5" width="3" height="14" />
              <polygon points="20,5 9,12 20,19" />
            </svg>
          </button>

          <button
            type="button"
            className="play-pause-btn"
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {isPlaying ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" />
                <rect x="14" y="5" width="4" height="14" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="7,4 20,12 7,20" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className="ctrl-icon-btn"
            onClick={() => void nextTrack()}
            aria-label="Next track"
            title="Next"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="4,5 15,12 4,19" />
              <rect x="17" y="5" width="3" height="14" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          className={`ctrl-icon-btn ${repeat !== 'off' ? 'is-active' : ''}`}
          onClick={cycleRepeat}
          aria-label={`Repeat mode: ${repeat}`}
          title={`Repeat: ${repeat}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M17 2l4 4-4 4" />
            <path d="M3 11V9a4 4 0 014-4h14" />
            <path d="M7 22l-4-4 4-4" />
            <path d="M21 13v2a4 4 0 01-4 4H3" />
          </svg>
          {repeat === 'one' && <span className="repeat-one-badge">1</span>}
        </button>
      </div>

      {/* Multi-device audio output selector (only visible when >1 output connected) */}
      {outputDevices.length > 1 && (
        <div className="output-device-strip" role="group" aria-label="Audio output device">
          <span className="output-strip-label">PLAY ON</span>
          <div className="output-strip-pills">
            {outputDevices.map((dev) => {
              const isCurrent = dev.id === activeOutputDeviceId || dev.isActive;
              const badge =
                dev.type === 'bluetooth'
                  ? 'BT'
                  : dev.type === 'wired'
                    ? 'AUX'
                    : dev.type === 'usb'
                      ? 'USB'
                      : 'SPK';
              return (
                <button
                  key={dev.id}
                  type="button"
                  className={`output-device-pill ${isCurrent ? 'is-active' : ''}`}
                  onClick={() => void selectOutputDevice(dev.id)}
                  aria-pressed={isCurrent}
                  title={`Play audio on ${dev.name}`}
                >
                  <span className="output-device-badge">{badge}</span>
                  <span className="output-device-name">{dev.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Volume, Left/Right Balance & Utility Triggers */}
      <div className="bottom-utility-row">
        <div className="audio-sliders-group">
          <div className="volume-group">
            <button
              type="button"
              className="ctrl-icon-btn"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              title={muted ? 'Unmute (M)' : 'Mute (M)'}
            >
              {muted || volume === 0 ? (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3l3.5-3.5-1.4-1.4L15 10.6l-3.5-3.5-1.4 1.4L13.6 12l-3.5 3.5 1.4 1.4L15 13.4l3.5 3.5 1.4-1.4-3.5-3.5z" />
                </svg>
              ) : (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                </svg>
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveVolume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="volume-slider"
              style={{
                background: `linear-gradient(to right, var(--track-fill) ${volumePct}%, var(--track-empty) ${volumePct}%)`,
              }}
            />
            <span className="slider-tag" title="Master Volume">
              {Math.round(volumePct)}%
            </span>
            <button
              type="button"
              className="reset-mini-btn"
              onClick={() => {
                setVolume(DEFAULT_PREFERENCES.volume);
                notify(`VOLUME RESET: ${Math.round(DEFAULT_PREFERENCES.volume * 100)}%`);
              }}
              aria-label="Reset volume to default"
              title="Reset volume"
            >
              RST
            </button>
          </div>

          <div className="balance-group" title="Left / Right Stereo Balance">
            <span className="slider-tag">L/R</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={balance}
              onChange={(e) => setBalance(Number(e.target.value))}
              aria-label="Left and right volume balance"
              className="volume-slider"
            />
            <span className="slider-tag">{balanceLabel}</span>
            <button
              type="button"
              className="reset-mini-btn"
              onClick={() => setBalance(0)}
              aria-label="Reset left and right balance to center"
              title="Reset L/R balance"
            >
              RST
            </button>
          </div>
        </div>

        <div className="quick-actions">
          <button
            type="button"
            className="quick-icon-btn"
            onClick={() => setActivePanel('library')}
            title="Open Library"
            aria-label="Open Library"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M2 3h2v10H2V3zm4 0h2v10H6V3zm4.5.3l3.3 9.2-1.9.7L8.6 4l1.9-.7z" />
            </svg>
          </button>
          <button
            type="button"
            className="quick-icon-btn"
            onClick={() => setActivePanel('search')}
            title="Search"
            aria-label="Open Search"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="7" cy="7" r="4.5" />
              <line x1="10.5" y1="10.5" x2="14" y2="14" />
            </svg>
          </button>
          <button
            type="button"
            className="quick-icon-btn"
            onClick={() => setActivePanel('queue')}
            title="Open Queue"
            aria-label="Open Queue"
          >
            <svg width="18" height="16" viewBox="0 0 18 16" fill="currentColor">
              <rect x="1" y="9" width="2" height="5" />
              <rect x="4" y="5" width="2" height="9" />
              <rect x="7" y="2" width="2" height="12" />
              <rect x="10" y="6" width="2" height="8" />
              <rect x="13" y="4" width="2" height="10" />
              <rect x="16" y="8" width="2" height="6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};
