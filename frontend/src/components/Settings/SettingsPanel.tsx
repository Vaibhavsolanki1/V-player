import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMusicLibrary } from '../../hooks/useMusicLibrary';
import { usePlayback } from '../../hooks/usePlayback';
import {
  getSavedAppleDeveloperToken,
  setSavedAppleDeveloperToken,
} from '../../providers/AppleMusicProvider';
import {
  PKG_APPLE_MUSIC,
  PKG_ECHO_MUSIC,
  supportsExternalMedia,
} from '../../mobile/externalMedia';
import {
  apiClient,
  getBackendUrl,
  hasConfiguredBackend,
  setBackendUrl,
} from '../../services/api';
import { DEFAULT_PREFERENCES, processBackgroundImageFile } from '../../services/storage';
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
    setTurntableRpm,
    animationsEnabled,
    setAnimationsEnabled,
    crtScanlines,
    setCrtScanlines,
    screensaverIdleSeconds,
    setScreensaverIdleSeconds,
    screensaverKeepAwake,
    setScreensaverKeepAwake,
    vinylBgMode,
    setVinylBgMode,
    vinylBgBlur,
    setVinylBgBlur,
    vinylCustomBgUrl,
    setVinylCustomBgUrl,
    volume,
    setVolume,
    balance,
    setBalance,
    externalAccessGranted,
    outputDevices,
    activeOutputDeviceId,
    selectOutputDevice,
    openSystemOutputSwitcher,
    requestExternalAccess,
    openExternalApp,
    notify,
  } = usePlayback();

  const { tracks, importLocalFiles, clearImportedTracks } = useMusicLibrary();
  const [backendStatus, setBackendStatus] = useState<
    'standalone' | 'checking' | 'connected' | 'offline'
  >(() => (hasConfiguredBackend() ? 'checking' : 'standalone'));
  const [backendMessage, setBackendMessage] = useState(() =>
    hasConfiguredBackend()
      ? 'Checking backend API...'
      : 'Standalone on-device mode (no PC or server needed)',
  );
  const [backendUrlInput, setBackendUrlInput] = useState(() => getBackendUrl());
  const [appleTokenInput, setAppleTokenInput] = useState(() => getSavedAppleDeveloperToken());
  const echoFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const checkBackend = useCallback(async () => {
    if (!hasConfiguredBackend()) {
      setBackendStatus('standalone');
      setBackendMessage('Standalone on-device mode (no PC or server needed)');
      return;
    }

    setBackendStatus('checking');
    setBackendMessage('Checking backend API...');

    try {
      const health = await apiClient.getHealth();
      if (health.status !== 'ok') {
        throw new Error('Backend API returned an unhealthy status.');
      }
      setBackendStatus('connected');
      setBackendMessage('Cloud/API reachable. Local playback remains available offline.');
    } catch (error) {
      setBackendStatus('offline');
      setBackendMessage(
        error instanceof Error ? error.message : 'Unable to reach the backend API.',
      );
    }
  }, []);

  useEffect(() => {
    if (hasConfiguredBackend()) {
      void checkBackend();
    }
  }, [checkBackend]);

  return (
    <div className="panel-container">
      <div className="panel-header">
        <span className="panel-title">System Settings</span>
        <span className="track-row-sub">SIDE B · STANDALONE / OFFLINE READY</span>
      </div>

      <div className="panel-scroll">
        <div className="group-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div className="track-row-main" style={{ cursor: 'default' }}>
              <span className="track-row-title">App Connection Mode</span>
              <span className="track-row-sub">{backendMessage}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span
                className={`mini-btn ${
                  backendStatus === 'connected' || backendStatus === 'standalone' ? 'is-active' : ''
                }`}
              >
                {backendStatus === 'standalone'
                  ? 'STANDALONE'
                  : backendStatus === 'checking'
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
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="url"
              className="retro-input"
              placeholder="Optional Cloud Server URL (e.g. https://side-b-api.onrender.com)"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
            />
            <button
              type="button"
              className="retro-btn is-primary"
              onClick={() => {
                const saved = setBackendUrl(backendUrlInput);
                setBackendUrlInput(saved);
                void checkBackend();
                notify(saved ? `BACKEND SET: ${saved}` : 'BACKEND URL CLEARED');
              }}
            >
              Connect
            </button>
          </div>
        </div>

        {/* Connected Accounts */}
        {supportsExternalMedia() && (
          <div className="group-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div className="track-row-main" style={{ cursor: 'default' }}>
                <span className="track-row-title">Android Live Background Sync</span>
                <span className="track-row-sub">
                  {externalAccessGranted
                    ? 'Active — Apple Music & Echo Music album art and controls sync to the vinyl deck'
                    : 'Grant Notification Access to mirror Apple Music & Echo Music onto the vinyl'}
                </span>
              </div>
              <button
                type="button"
                className={`retro-btn ${externalAccessGranted ? '' : 'is-primary'}`}
                onClick={() => void requestExternalAccess()}
              >
                {externalAccessGranted ? 'Manage' : 'Enable'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="mini-btn"
                onClick={() => void openExternalApp(PKG_APPLE_MUSIC)}
              >
                Open Apple Music ↗
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={() => void openExternalApp(PKG_ECHO_MUSIC)}
              >
                Open Echo Music ↗
              </button>
            </div>
          </div>
        )}

        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Local Storage Engine</span>
            <span className="track-row-sub">{providerStatuses.local.message}</span>
          </div>
          <span className="mini-btn is-active">READY</span>
        </div>

        <div className="group-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div className="track-row-main" style={{ cursor: 'default' }}>
              <span className="track-row-title">Apple Music (MusicKit)</span>
              <span className="track-row-sub">{providerStatuses.apple.message}</span>
            </div>
            <button
              type="button"
              className="retro-btn is-primary"
              onClick={() => {
                setSavedAppleDeveloperToken(appleTokenInput);
                void connectExternalProvider('apple');
              }}
            >
              Authorize
            </button>
          </div>
          <input
            type="password"
            className="retro-input"
            placeholder="Optional Apple MusicKit Developer Token (if backend unset)"
            value={appleTokenInput}
            onChange={(e) => setAppleTokenInput(e.target.value)}
          />
        </div>

        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">
              Echo Music ({tracks.filter((t) => t.provider === 'echo').length} tracks)
            </span>
            <span className="track-row-sub">{providerStatuses.echo.message}</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              ref={echoFileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac"
              multiple
              hidden
              onChange={(e) => {
                const files = e.target.files;
                if (!files || files.length === 0) return;
                void (async () => {
                  const added = await importLocalFiles(files, 'echo');
                  await selectProvider('echo');
                  notify(
                    added.length > 0
                      ? `ECHO MUSIC READY: ${added.length} TRACK${added.length > 1 ? 'S' : ''}`
                      : 'NO SUPPORTED AUDIO FILES FOUND',
                  );
                })();
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="retro-btn is-primary"
              onClick={() => echoFileInputRef.current?.click()}
            >
              Import Tracks
            </button>
            <button
              type="button"
              className="retro-btn"
              onClick={() => void connectExternalProvider('echo')}
            >
              Setup
            </button>
          </div>
        </div>

        {/* Default Provider */}
        <div className="group-card">
          <span className="track-row-title">Default Source</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['local', 'apple', 'echo'] as const).map((p) => (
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
          <span className="track-row-title">Vinyl Rotation Speed</span>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {([16, 24, 33, 45, 78] as const).map((rpm) => (
              <button
                key={rpm}
                type="button"
                className={`mini-btn ${turntableRpm === rpm ? 'is-active' : ''}`}
                onClick={() => setTurntableRpm(rpm)}
              >
                {rpm}
              </button>
            ))}
          </div>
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
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Screen Saver Auto-Idle</span>
            <span className="track-row-sub">
              Hide controls after inactivity & show spinning vinyl
            </span>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {(
              [
                { value: 0, label: 'OFF' },
                { value: 30, label: '30S' },
                { value: 60, label: '1M' },
                { value: 180, label: '3M' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`mini-btn ${screensaverIdleSeconds === opt.value ? 'is-active' : ''}`}
                onClick={() => setScreensaverIdleSeconds(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="group-card">
          <div className="track-row-main" style={{ cursor: 'default' }}>
            <span className="track-row-title">Screen Saver Wake Lock</span>
            <span className="track-row-sub">Keep display awake while Screen Saver is active</span>
          </div>
          <button
            type="button"
            className={`retro-btn ${screensaverKeepAwake ? 'is-primary' : ''}`}
            onClick={() => setScreensaverKeepAwake(!screensaverKeepAwake)}
          >
            {screensaverKeepAwake ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Editable Turntable & Screen Saver Background */}
        <div className="group-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div className="track-row-main" style={{ cursor: 'default' }}>
              <span className="track-row-title">Turntable & Screen Saver Background</span>
              <span className="track-row-sub">
                Choose preset style or upload your own photo
              </span>
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {(
                [
                  { id: 'mario', label: '8-BIT' },
                  { id: 'album', label: 'ALBUM' },
                  { id: 'custom', label: 'PHOTO' },
                  { id: 'void', label: 'DARK' },
                ] as const
              ).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  className={`mini-btn ${vinylBgMode === bg.id ? 'is-active' : ''}`}
                  onClick={() => {
                    if (bg.id === 'custom' && !vinylCustomBgUrl) {
                      bgFileInputRef.current?.click();
                      return;
                    }
                    setVinylBgMode(bg.id);
                  }}
                >
                  {bg.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                ref={bgFileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void (async () => {
                    try {
                      const dataUrl = await processBackgroundImageFile(file);
                      setVinylCustomBgUrl(dataUrl);
                    } catch {
                      notify('UNABLE TO LOAD BACKGROUND IMAGE');
                    }
                  })();
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="retro-btn"
                onClick={() => bgFileInputRef.current?.click()}
              >
                {vinylCustomBgUrl ? 'Change Photo' : 'Choose Photo'}
              </button>
              {vinylCustomBgUrl && (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setVinylCustomBgUrl(null)}
                >
                  Clear
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="track-row-sub">Blur ({vinylBgBlur}px)</span>
              <input
                type="range"
                min={0}
                max={28}
                step={1}
                value={vinylBgBlur}
                onChange={(e) => setVinylBgBlur(Number(e.target.value))}
                style={{ width: 'clamp(70px, 20vw, 95px)', touchAction: 'none' }}
              />
              <button
                type="button"
                className="mini-btn"
                onClick={() => {
                  setVinylBgBlur(DEFAULT_PREFERENCES.vinylBgBlur);
                  notify(`BACKGROUND BLUR RESET: ${DEFAULT_PREFERENCES.vinylBgBlur}PX`);
                }}
              >
                Reset
              </button>
            </div>
          </div>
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
              style={{ width: 'clamp(72px, 22vw, 105px)', touchAction: 'none' }}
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
              style={{ width: 'clamp(72px, 22vw, 105px)', touchAction: 'none' }}
            />
            <button type="button" className="mini-btn" onClick={() => setBalance(0)}>
              Reset
            </button>
          </div>
        </div>

        <div className="group-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div className="track-row-main" style={{ cursor: 'default' }}>
              <span className="track-row-title">Audio Output Device</span>
              <span className="track-row-sub">
                {outputDevices.length > 1
                  ? `${outputDevices.length} outputs connected · Tap device to switch`
                  : outputDevices[0]?.name || 'Phone Speaker'}
              </span>
            </div>
            {supportsExternalMedia() && (
              <button
                type="button"
                className="retro-btn"
                onClick={() => void openSystemOutputSwitcher()}
              >
                Switch Output
              </button>
            )}
          </div>
          {outputDevices.length > 1 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {outputDevices.map((dev) => {
                const isCurrent = dev.id === activeOutputDeviceId || dev.isActive;
                return (
                  <button
                    key={dev.id}
                    type="button"
                    className={`mini-btn ${isCurrent ? 'is-active' : ''}`}
                    onClick={() => void selectOutputDevice(dev.id)}
                  >
                    {dev.name}
                  </button>
                );
              })}
            </div>
          )}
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

