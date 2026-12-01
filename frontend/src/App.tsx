import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LibraryPanel } from './components/Library/LibraryPanel';
import { MusicControls } from './components/MusicControls/MusicControls';
import { MusicInfo } from './components/MusicInfo/MusicInfo';
import { QueuePanel } from './components/Queue/QueuePanel';
import { SearchPanel } from './components/Search/SearchPanel';
import { SettingsPanel } from './components/Settings/SettingsPanel';
import { SourceSelector } from './components/SourceSelector/SourceSelector';
import { VinylPlayer } from './components/VinylPlayer/VinylPlayer';
import { LibraryProvider } from './contexts/LibraryContext';
import { PlayerProvider } from './contexts/PlayerContext';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useMusicLibrary } from './hooks/useMusicLibrary';
import { usePlayback } from './hooks/usePlayback';
import { setAppFullscreen, setKeepScreenAwake } from './mobile/fullscreen';
import { formatDuration } from './services/storage';

const PlayerDeck: React.FC = () => {
  useKeyboardShortcuts();

  const {
    isPlaying,
    currentTrack,
    position,
    duration,
    activePanel,
    setActivePanel,
    statusMessage,
    theme,
    setTheme,
    crtScanlines,
    animationsEnabled,
    screensaverIdleSeconds,
    screensaverKeepAwake,
    nextTrack,
    previousTrack,
    togglePlayPause,
    notify,
  } = usePlayback();

  const { importLocalFiles } = useMusicLibrary();
  const [dimMode, setDimMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isScreensaver, setIsScreensaver] = useState(false);
  const screensaverEnteredAtRef = useRef<number>(0);
  const touchStartX = useRef<number | null>(null);

  const enterScreensaver = useCallback(() => {
    screensaverEnteredAtRef.current = Date.now();
    setIsScreensaver(true);
  }, []);

  const exitScreensaver = useCallback(() => {
    setIsScreensaver(false);
  }, []);

  useEffect(() => {
    void setKeepScreenAwake(isScreensaver && screensaverKeepAwake);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isScreensaver && screensaverKeepAwake) {
        void setKeepScreenAwake(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void setKeepScreenAwake(false);
    };
  }, [isScreensaver, screensaverKeepAwake]);

  useEffect(() => {
    if (isScreensaver || screensaverIdleSeconds <= 0) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        enterScreensaver();
      }, screensaverIdleSeconds * 1000);
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
      'mousemove',
    ];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [enterScreensaver, isScreensaver, screensaverIdleSeconds]);

  useEffect(() => {
    if (!isScreensaver) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (Date.now() - screensaverEnteredAtRef.current < 350) return;
      e.preventDefault();
      e.stopPropagation();
      exitScreensaver();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [exitScreensaver, isScreensaver]);

  useEffect(() => {
    const onFsChange = () => {
      if (!Capacitor.isNativePlatform()) {
        setIsFullscreen(Boolean(document.fullscreenElement));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    await setAppFullscreen(next);
    notify(next ? 'FULLSCREEN VIEW' : 'WINDOWED VIEW');
  };

  const handleResetOrBack = () => {
    if (activePanel !== 'player') {
      setActivePanel('player');
      return;
    }
    if (isPlaying) {
      void togglePlayPause();
    }
    notify('DECK STANDBY');
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) {
      const added = await importLocalFiles(e.dataTransfer.files);
      if (added.length > 0) {
        notify(`IMPORTED ${added.length} TRACK${added.length > 1 ? 'S' : ''}`);
      }
    }
  };

  return (
    <div
      className={`app-viewport ${isFullscreen ? 'is-fullscreen' : ''} ${isScreensaver ? 'is-screensaver' : ''} ${animationsEnabled ? '' : 'reduced-motion'}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDrop(e)}
    >
      {crtScanlines && (
        <div className={`crt-scanlines ${dimMode ? 'is-dim' : ''}`} aria-hidden="true" />
      )}

      {isScreensaver && (
        <div
          className="screensaver-overlay"
          role="button"
          tabIndex={0}
          aria-label="Exit Screen Saver"
          onPointerDown={() => {
            if (Date.now() - screensaverEnteredAtRef.current >= 350) {
              exitScreensaver();
            }
          }}
        >
          <div className="screensaver-info">
            <div className="screensaver-track-title">
              {currentTrack?.title ?? 'NO TRACK LOADED'}
            </div>
            <div className="screensaver-track-sub">
              {currentTrack
                ? `${currentTrack.artist}${duration > 0 ? ` · ${formatDuration(position)} / ${formatDuration(duration)}` : ''}`
                : 'SIDE B STANDBY'}
            </div>
            <div className="screensaver-hint">
              {isPlaying ? 'SPINNING' : 'PAUSED'} · TAP OR PRESS ANY KEY TO WAKE
            </div>
          </div>
        </div>
      )}

      <main className="sideb-chassis" aria-label="SIDE B Music Player">
        <div className="chassis-topbar">
          <div className="chassis-brand">
            <span className={`chassis-brand-dot ${isPlaying ? '' : 'is-standby'}`} />
            <span>SIDE B</span>
          </div>

          <div className="chassis-status-pill" aria-live="polite">
            {statusMessage}
          </div>

          <div className="theme-switcher-group" role="group" aria-label="Colour theme switcher">
            {(['red', 'grey', 'white'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`theme-swatch-btn ${theme === t ? 'is-active' : ''}`}
                onClick={() => setTheme(t)}
                aria-pressed={theme === t}
                title={`Switch to ${t} theme`}
              >
                <span className={`theme-dot is-${t}`} />
                <span>{t}</span>
              </button>
            ))}
          </div>

          <div className="chassis-window-btns">
            <button
              type="button"
              className="win-btn"
              onClick={(e) => {
                e.stopPropagation();
                enterScreensaver();
              }}
              title="Screen Saver Mode"
              aria-label="Screen Saver Mode"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4">
                <circle cx="6" cy="6" r="4.3" />
                <circle cx="6" cy="6" r="1.4" />
              </svg>
            </button>
            <button
              type="button"
              className="win-btn"
              onClick={() => setDimMode((d) => !d)}
              title="Toggle CRT Dimmer"
              aria-label="Toggle CRT Dimmer"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6">
                <line x1="2" y1="9" x2="10" y2="9" />
              </svg>
            </button>
            <button
              type="button"
              className="win-btn"
              onClick={() => void toggleFullscreen()}
              title="Toggle Fullscreen"
              aria-label="Toggle Fullscreen"
              aria-pressed={isFullscreen}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4">
                <rect x="2" y="2" width="8" height="8" />
              </svg>
            </button>
            <button
              type="button"
              className="win-btn"
              onClick={handleResetOrBack}
              title={activePanel !== 'player' ? 'Return to Player' : 'Standby / Pause'}
              aria-label={activePanel !== 'player' ? 'Return to Player' : 'Standby'}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6">
                <line x1="2.5" y1="2.5" x2="9.5" y2="9.5" />
                <line x1="9.5" y1="2.5" x2="2.5" y2="9.5" />
              </svg>
            </button>
          </div>
        </div>

        <div className="chassis-deck">
          {/* Left 45% — Vinyl Turntable */}
          <VinylPlayer />

          {/* Right 55% — Control Panel / Active Subpanel */}
          <section className="deck-bay control-bay" aria-label="Music Control Panel">
            <SourceSelector />

            {activePanel === 'player' && (
              <div
                className="main-player-stage"
                onTouchStart={(e) => {
                  touchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartX.current === null) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                  const delta = endX - touchStartX.current;
                  touchStartX.current = null;
                  if (delta < -55) void nextTrack();
                  else if (delta > 55) void previousTrack();
                }}
              >
                <MusicInfo />
                <MusicControls />
              </div>
            )}

            {activePanel === 'library' && <LibraryPanel />}
            {activePanel === 'queue' && <QueuePanel />}
            {activePanel === 'search' && <SearchPanel />}
            {activePanel === 'settings' && <SettingsPanel />}
          </section>
        </div>
      </main>
    </div>
  );
};

export const App: React.FC = () => (
  <LibraryProvider>
    <PlayerProvider>
      <PlayerDeck />
    </PlayerProvider>
  </LibraryProvider>
);

export default App;

