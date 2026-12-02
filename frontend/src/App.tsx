import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  const [screensaverPhase, setScreensaverPhase] = useState<'idle' | 'active' | 'exiting'>('idle');
  const screensaverEnteredAtRef = useRef<number>(0);
  const screensaverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screensaverFirstRectRef = useRef<DOMRect | null>(null);
  const screensaverTouchRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const isScreensaver = screensaverPhase === 'active' || screensaverPhase === 'exiting';
  const keepAwakeForPhase = isScreensaver;

  const clearScreensaverTimer = useCallback(() => {
    if (screensaverTimerRef.current) {
      clearTimeout(screensaverTimerRef.current);
      screensaverTimerRef.current = null;
    }
  }, []);

  const enterScreensaver = useCallback(() => {
    clearScreensaverTimer();
    const platterEl = document.querySelector<HTMLElement>('.turntable-platter');
    screensaverFirstRectRef.current = platterEl ? platterEl.getBoundingClientRect() : null;
    screensaverEnteredAtRef.current = Date.now();
    setScreensaverPhase('active');
  }, [clearScreensaverTimer]);

  const finishExitScreensaver = useCallback(() => {
    clearScreensaverTimer();
    const platterEl = document.querySelector<HTMLElement>('.turntable-platter');
    const wrapEl = document.querySelector<HTMLElement>('.turntable-motion-wrap');
    if (platterEl) {
      platterEl.style.removeProperty('--ss-scale');
    }
    if (wrapEl) {
      wrapEl.style.removeProperty('--ss-dx');
      wrapEl.style.removeProperty('--ss-dy');
    }
    screensaverFirstRectRef.current = null;
    setScreensaverPhase('idle');
  }, [clearScreensaverTimer]);

  const exitScreensaver = useCallback(() => {
    clearScreensaverTimer();
    if (!animationsEnabled) {
      finishExitScreensaver();
      return;
    }
    setScreensaverPhase('exiting');
    screensaverTimerRef.current = setTimeout(finishExitScreensaver, 660);
  }, [animationsEnabled, clearScreensaverTimer, finishExitScreensaver]);

  useLayoutEffect(() => {
    if (screensaverPhase !== 'active') return;
    const platterEl = document.querySelector<HTMLElement>('.turntable-platter');
    const wrapEl = document.querySelector<HTMLElement>('.turntable-motion-wrap');
    const firstRect = screensaverFirstRectRef.current;
    if (!platterEl || !wrapEl || !firstRect) return;

    const lastRect = platterEl.getBoundingClientRect();
    if (lastRect.width <= 0) return;

    const dx = firstRect.left + firstRect.width / 2 - (lastRect.left + lastRect.width / 2);
    const dy = firstRect.top + firstRect.height / 2 - (lastRect.top + lastRect.height / 2);
    const startScale = Math.max(0.25, Math.min(1, firstRect.width / lastRect.width));

    wrapEl.style.setProperty('--ss-dx', `${dx}px`);
    wrapEl.style.setProperty('--ss-dy', `${dy}px`);
    platterEl.style.setProperty('--ss-scale', `${startScale}`);
  }, [screensaverPhase]);

  useEffect(() => clearScreensaverTimer, [clearScreensaverTimer]);

  useEffect(() => {
    void setKeepScreenAwake(keepAwakeForPhase && screensaverKeepAwake);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && keepAwakeForPhase && screensaverKeepAwake) {
        void setKeepScreenAwake(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void setKeepScreenAwake(false);
    };
  }, [keepAwakeForPhase, screensaverKeepAwake]);

  useEffect(() => {
    if (screensaverPhase !== 'idle' || screensaverIdleSeconds <= 0) return;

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
  }, [enterScreensaver, screensaverIdleSeconds, screensaverPhase]);

  useEffect(() => {
    if (screensaverPhase !== 'active') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (Date.now() - screensaverEnteredAtRef.current < 350) return;
      e.preventDefault();
      e.stopPropagation();
      exitScreensaver();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [exitScreensaver, screensaverPhase]);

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
      className={`app-viewport ${isFullscreen ? 'is-fullscreen' : ''} ${isScreensaver ? 'is-screensaver' : ''} screensaver-phase-${screensaverPhase} ${animationsEnabled ? '' : 'reduced-motion'}`}
      onAnimationEnd={(e) => {
        if (screensaverPhase === 'exiting' && e.animationName === 'screensaverMoveBack') {
          finishExitScreensaver();
        }
      }}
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
          aria-label="Screen Saver — swipe to change track or tap to wake"
          onPointerDown={(e) => {
            screensaverTouchRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerCancel={() => {
            screensaverTouchRef.current = null;
          }}
          onPointerUp={(e) => {
            const start = screensaverTouchRef.current;
            screensaverTouchRef.current = null;
            if (screensaverPhase !== 'active' || !start) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
              if (dx < 0) void nextTrack();
              else void previousTrack();
              return;
            }
            if (
              Math.hypot(dx, dy) < 16 &&
              Date.now() - screensaverEnteredAtRef.current >= 350
            ) {
              exitScreensaver();
            }
          }}
        >
          <div className="screensaver-info">
            <div
              className="screensaver-controls"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="screensaver-ctrl-btn"
                onClick={() => void previousTrack()}
                aria-label="Previous track"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="4" y="5" width="3" height="14" />
                  <polygon points="20,5 9,12 20,19" />
                </svg>
              </button>
              <button
                type="button"
                className="screensaver-ctrl-btn is-play"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="5" width="4" height="14" />
                    <rect x="14" y="5" width="4" height="14" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="7,4 20,12 7,20" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                className="screensaver-ctrl-btn"
                onClick={() => void nextTrack()}
                aria-label="Next track"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="4,5 15,12 4,19" />
                  <rect x="17" y="5" width="3" height="14" />
                </svg>
              </button>
            </div>
            <div className="screensaver-track-title">
              {currentTrack?.title ?? 'NO TRACK LOADED'}
            </div>
            <div className="screensaver-track-sub">
              {currentTrack
                ? `${currentTrack.artist}${duration > 0 ? ` · ${formatDuration(position)} / ${formatDuration(duration)}` : ''}`
                : 'SIDE B STANDBY'}
            </div>
            {currentTrack && duration > 0 && (
              <div className="screensaver-progress-track" aria-hidden="true">
                <div
                  className="screensaver-progress-fill"
                  style={{ width: `${Math.max(0, Math.min(100, (position / duration) * 100))}%` }}
                />
              </div>
            )}
            <div className="screensaver-hint">
              {isPlaying ? 'SPINNING' : 'PAUSED'} · SWIPE TO SKIP · TAP SCREEN TO WAKE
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
                  const target = e.target as HTMLElement | null;
                  if (target?.closest('input, button, select, textarea, a, label')) {
                    touchStartRef.current = null;
                    return;
                  }
                  const t = e.touches[0];
                  touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
                }}
                onTouchCancel={() => {
                  touchStartRef.current = null;
                }}
                onTouchEnd={(e) => {
                  const start = touchStartRef.current;
                  touchStartRef.current = null;
                  if (!start) return;
                  const t = e.changedTouches[0];
                  if (!t) return;
                  const dx = t.clientX - start.x;
                  const dy = t.clientY - start.y;
                  if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                    if (dx < 0) void nextTrack();
                    else void previousTrack();
                  }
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

