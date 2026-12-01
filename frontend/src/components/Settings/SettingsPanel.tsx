import React, { useCallback, useEffect, useState } from 'react';
import { useMusicLibrary } from '../../hooks/useMusicLibrary';
import { usePlayback } from '../../hooks/usePlayback';
import { supportsExternalMedia } from '../../mobile/externalMedia';
import { apiClient } from '../../services/api';
import { DEFAULT_PREFERENCES } from '../../services/storage';
import '../Library/LibraryPanel.css';

export const SettingsPanel: React.FC = () => {
  const {
    activeProvider,
    selectProvider,
    providerStatuses,
    connectExternalProvider,
    theme,
    setTheme,
    turntableRpm,
    toggleRpm,
    animationsEnabled,
    setAnimationsEnabled,
    crtScanlines,
    setCrtScanlines,
    volume,
    setVolume,
    balance,
    setBalance,
    notify,
  } = usePlayback();

  const { tracks, clearImportedTracks } = useMusicLibrary();
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'offline'>(
    'checking',
  );
  const [backendMessage, setBackendMessage] = useState('Checking backend API...');

  const checkBackend = useCallback(async () => {
    setBackendStatus('checking');
    setBackendMessage('Checking backend API...');

    try {
      const health = await apiClient.getHealth();
      if (health.status !== 'ok') {
        throw new Error('Backend API returned an unhealthy status.');
      }
      setBackendStatus('connected');
      setBackendMessage('API reachable. Local playback remains available offline.');
    } catch (error) {
      setBackendStatus('offline');
      setBackendMessage(
        error instanceof Error ? error.message : 'Unable to reach the backend API.',
      );
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  return (
    <div className="panel-container">
      <div className="panel-header">
        <span className="panel-title">System Settings</span>
        <span className="track-row-sub">SIDE B · GUEST / OFFLINE MODE</span>
      </div>

      <div className="panel-scroll">
        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Backend API</span>
            <span className="track-row-sub">{backendMessage}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className={`mini-btn ${backendStatus === 'connected' ? 'is-active' : ''}`}>
              {backendStatus === 'checking'
                ? 'CHECKING'
                : backendStatus === 'connected'
                  ? 'ONLINE'
                  : 'OFFLINE'}
            </span>
            <button
              type="button"
              className="retro-btn"
              onClick={() => void checkBackend()}
              disabled={backendStatus === 'checking'}
            >
              Retry
            </button>
          </div>
        </div>

        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">External Now Playing</span>
            <span className="track-row-sub">
              {supportsExternalMedia()
                ? 'Android system media sessions · enable access from the Player panel'
                : 'System-wide external playback detection is available on Android only'}
            </span>
          </div>
          <span className="mini-btn">
            {supportsExternalMedia() ? 'ANDROID' : 'UNAVAILABLE'}
          </span>
        </div>

        {/* Connected Accounts */}
        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Local Storage Engine</span>
            <span className="track-row-sub">{providerStatuses.local.message}</span>
          </div>
          <span className="mini-btn is-active">READY</span>
        </div>

        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Spotify Account</span>
            <span className="track-row-sub">{providerStatuses.spotify.message}</span>
          </div>
          <button
            type="button"
            className="retro-btn"
            onClick={() => void connectExternalProvider('spotify')}
          >
            Connect
          </button>
        </div>

        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Apple Music (MusicKit)</span>
            <span className="track-row-sub">{providerStatuses.apple.message}</span>
          </div>
          <button
            type="button"
            className="retro-btn"
            onClick={() => void connectExternalProvider('apple')}
          >
            Authorize
          </button>
        </div>

        {/* Default Provider */}
        <div className="group-card">
          <span className="track-row-title">Default Source</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['local', 'spotify', 'apple'] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={`mini-btn ${activeProvider === p ? 'is-active' : ''}`}
                onClick={() => void selectProvider(p)}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Color Theme Switcher */}
        <div className="group-card">
          <span className="track-row-title">Colour Theme</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['red', 'grey', 'white'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`mini-btn ${theme === t ? 'is-active' : ''}`}
                onClick={() => setTheme(t)}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Turntable & Motion Preferences */}
        <div className="group-card">
          <span className="track-row-title">Turntable Speed</span>
          <button type="button" className="retro-btn" onClick={toggleRpm}>
            {turntableRpm} RPM
          </button>
        </div>

        <div className="group-card">
          <span className="track-row-title">Vinyl & Equalizer Animations</span>
          <button
            type="button"
            className={`retro-btn ${animationsEnabled ? 'is-primary' : ''}`}
            onClick={() => setAnimationsEnabled(!animationsEnabled)}
          >
            {animationsEnabled ? 'ENABLED' : 'REDUCED'}
          </button>
        </div>

        <div className="group-card">
          <span className="track-row-title">CRT Scanlines Overlay</span>
          <button
            type="button"
            className={`retro-btn ${crtScanlines ? 'is-primary' : ''}`}
            onClick={() => setCrtScanlines(!crtScanlines)}
          >
            {crtScanlines ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="group-card">
          <span className="track-row-title">Master Volume ({Math.round(volume * 100)}%)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              style={{ width: 95 }}
            />
            <button
              type="button"
              className="mini-btn"
              onClick={() => {
                setVolume(DEFAULT_PREFERENCES.volume);
                notify(`VOLUME RESET: ${Math.round(DEFAULT_PREFERENCES.volume * 100)}%`);
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <div className="group-card">
          <span className="track-row-title">
            Left / Right Balance (
            {balance === 0
              ? 'Center'
              : balance < 0
                ? `L ${Math.round(Math.abs(balance) * 100)}%`
                : `R ${Math.round(balance * 100)}%`}
            )
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={balance}
              onChange={(e) => setBalance(Number(e.target.value))}
              style={{ width: 95 }}
            />
            <button type="button" className="mini-btn" onClick={() => setBalance(0)}>
              Reset
            </button>
          </div>
        </div>

        {/* Local Library Maintenance */}
        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Local Library ({tracks.length} tracks)</span>
            <span className="track-row-sub">Stored locally in IndexedDB · never uploaded</span>
          </div>
          <button
            type="button"
            className="retro-btn is-danger"
            onClick={() => {
              void clearImportedTracks();
              notify('LOCAL LIBRARY CLEARED');
            }}
          >
            Clear
          </button>
        </div>

        {/* Shortcuts & Media Keys */}
        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Keyboard & Headphone Controls</span>
            <span className="track-row-sub">
              Space: Play/Pause · ←/→: Prev/Next · M: Mute · S: Shuffle · R: Repeat · F: Favorite · MediaSession lock-screen & Bluetooth enabled
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

