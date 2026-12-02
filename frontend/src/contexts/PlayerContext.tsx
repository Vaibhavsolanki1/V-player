import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { initAudioSession } from '../mobile/audioSession';
import {
  dispatchBackgroundMediaCommand,
  externalMedia,
  fetchBackgroundMediaSnapshot,
  fetchOutputDevices,
  getExternalPackageForProvider,
  getProviderLabelForPackage,
  getSystemMediaVolume,
  openSystemAudioOutputSwitcher,
  PKG_APPLE_MUSIC,
  PKG_ECHO_MUSIC,
  selectAudioOutputDevice,
  setSystemMediaVolume,
  supportsBackgroundMediaSync,
  supportsExternalMedia,
  type AudioOutputDevice,
  type ExternalMediaSnapshot,
  type ExternalTrack,
} from '../mobile/externalMedia';
import { registerMediaControls, updateMediaMetadata } from '../mobile/mediaControls';
import { AppleMusicProvider } from '../providers/AppleMusicProvider';
import { EchoMusicProvider } from '../providers/EchoMusicProvider';
import { LocalProvider } from '../providers/LocalProvider';
import { audioEngine } from '../services/audio';
import { DEFAULT_PREFERENCES, getMetaValue, setMetaValue } from '../services/storage';
import type { MusicProviderId, ProviderConnectionStatus, Track } from '../types/music';
import {
  ActivePanel,
  PlaybackStatus,
  ProviderAdapter,
  RepeatMode,
  ScreensaverIdleSeconds,
  ThemeVariant,
  TurntableRpm,
  UserPreferences,
  VinylBgMode,
} from '../types/player';
import { useLibraryContext } from './LibraryContext';

interface PlayerContextValue {
  activeProvider: MusicProviderId;
  playbackStatus: PlaybackStatus;
  isPlaying: boolean;
  currentTrack: Track | null;
  queue: Track[];
  position: number;
  duration: number;
  volume: number;
  balance: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  theme: ThemeVariant;
  turntableRpm: TurntableRpm;
  animationsEnabled: boolean;
  crtScanlines: boolean;
  screensaverIdleSeconds: ScreensaverIdleSeconds;
  screensaverKeepAwake: boolean;
  vinylBgMode: VinylBgMode;
  vinylBgBlur: number;
  vinylCustomBgUrl: string | null;
  eqBars: number[];
  spectrumBars: number[];
  activePanel: ActivePanel;
  statusMessage: string;
  providerStatuses: Record<MusicProviderId, ProviderConnectionStatus>;
  setActivePanel: (panel: ActivePanel) => void;
  selectProvider: (provider: MusicProviderId) => Promise<void>;
  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  nextTrack: () => Promise<void>;
  previousTrack: () => Promise<void>;
  seekTo: (seconds: number) => Promise<void>;
  setVolume: (value: number) => void;
  setBalance: (value: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setTheme: (theme: ThemeVariant) => void;
  toggleRpm: () => void;
  setTurntableRpm: (rpm: TurntableRpm) => void;
  setAnimationsEnabled: (enabled: boolean) => void;
  setCrtScanlines: (enabled: boolean) => void;
  setScreensaverIdleSeconds: (seconds: ScreensaverIdleSeconds) => void;
  setScreensaverKeepAwake: (enabled: boolean) => void;
  setVinylBgMode: (mode: VinylBgMode) => void;
  setVinylBgBlur: (blur: number) => void;
  setVinylCustomBgUrl: (url: string | null) => void;
  addToQueue: (track: Track, playNext?: boolean) => void;
  removeFromQueue: (trackId: string) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  connectExternalProvider: (provider: 'apple' | 'echo') => Promise<void>;
  searchProviderTracks: (query: string) => Promise<Track[]>;
  externalAccessGranted: boolean;
  externalTrack: ExternalTrack | null;
  externalLiveActive: boolean;
  outputDevices: AudioOutputDevice[];
  activeOutputDeviceId: string;
  selectOutputDevice: (deviceId: string) => Promise<void>;
  openSystemOutputSwitcher: () => Promise<void>;
  requestExternalAccess: () => Promise<void>;
  openExternalApp: (packageName?: string) => Promise<void>;
  notify: (message: string) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tracks, recordRecentlyPlayed } = useLibraryContext();

  const localAdapter = useMemo(() => new LocalProvider(), []);
  const appleAdapter = useMemo(() => new AppleMusicProvider(), []);
  const echoAdapter = useMemo(() => new EchoMusicProvider(), []);

  const adapters = useMemo<Record<MusicProviderId, ProviderAdapter>>(
    () => ({
      local: localAdapter,
      apple: appleAdapter,
      echo: echoAdapter,
    }),
    [localAdapter, appleAdapter, echoAdapter],
  );

  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [activeProvider, setActiveProvider] = useState<MusicProviderId>('local');
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [currentTrack, setCurrentTrack] = useState<Track | null>(tracks[0] ?? null);
  const [queue, setQueue] = useState<Track[]>(tracks);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(tracks[0]?.duration ?? 232);
  const [eqBars, setEqBars] = useState<number[]>([1, 1]);
  const [spectrumBars, setSpectrumBars] = useState<number[]>(new Array(16).fill(1));
  const [activePanel, setActivePanel] = useState<ActivePanel>('player');
  const [statusMessage, setStatusMessage] = useState('LOCAL DECK READY');
  const [providerStatuses, setProviderStatuses] = useState<
    Record<MusicProviderId, ProviderConnectionStatus>
  >({
    local: { provider: 'local', connected: true, message: 'Offline device storage ready' },
    apple: { provider: 'apple', connected: false, message: 'Apple Music app or MusicKit' },
    echo: { provider: 'echo', connected: true, message: 'Echo Music app or imported files' },
  });
  const [externalAccessGranted, setExternalAccessGranted] = useState(false);
  const [externalTrack, setExternalTrack] = useState<ExternalTrack | null>(null);
  const [outputDevices, setOutputDevices] = useState<AudioOutputDevice[]>([]);
  const [activeOutputDeviceId, setActiveOutputDeviceId] = useState<string>('speaker');

  const currentTrackRef = useRef<Track | null>(currentTrack);
  const queueRef = useRef<Track[]>(queue);
  const activeProviderRef = useRef<MusicProviderId>(activeProvider);
  const playbackStatusRef = useRef<PlaybackStatus>(playbackStatus);
  const positionRef = useRef<number>(position);
  const durationRef = useRef<number>(duration);
  const repeatRef = useRef<RepeatMode>(prefs.repeat);
  const shuffleRef = useRef<boolean>(prefs.shuffle);
  const volumeRef = useRef<number>(prefs.volume);
  const mutedRef = useRef<boolean>(prefs.muted);
  const lastUserSeekAtRef = useRef<number>(0);
  const lastUserVolumeAtRef = useRef<number>(0);

  currentTrackRef.current = currentTrack;
  queueRef.current = queue;
  activeProviderRef.current = activeProvider;
  playbackStatusRef.current = playbackStatus;
  positionRef.current = position;
  durationRef.current = duration;
  repeatRef.current = prefs.repeat;
  shuffleRef.current = prefs.shuffle;
  volumeRef.current = prefs.volume;
  mutedRef.current = prefs.muted;

  const notify = useCallback((message: string) => {
    setStatusMessage(message);
  }, []);

  const updatePrefs = useCallback((updater: (prev: UserPreferences) => UserPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      void setMetaValue('user_preferences', next);
      return next;
    });
  }, []);

  // Load saved preferences on startup (supports both landscape and portrait rotation)
  useEffect(() => {
    void (async () => {
      const saved = await getMetaValue<UserPreferences>('user_preferences', DEFAULT_PREFERENCES);
      const merged = { ...DEFAULT_PREFERENCES, ...saved };
      const validProvider: MusicProviderId =
        merged.defaultProvider === 'local' ||
          merged.defaultProvider === 'apple' ||
          merged.defaultProvider === 'echo'
          ? merged.defaultProvider
          : 'local';
      const validRpms: TurntableRpm[] = [16, 24, 33, 45, 78];
      const validRpm: TurntableRpm = validRpms.includes(merged.turntableRpm)
        ? merged.turntableRpm
        : 33;
      const validIdleOptions: ScreensaverIdleSeconds[] = [0, 30, 60, 180];
      const validIdle: ScreensaverIdleSeconds = validIdleOptions.includes(
        merged.screensaverIdleSeconds,
      )
        ? merged.screensaverIdleSeconds
        : DEFAULT_PREFERENCES.screensaverIdleSeconds;
      const validBgModes: VinylBgMode[] = ['mario', 'album', 'custom', 'void'];
      const validBgMode: VinylBgMode = validBgModes.includes(merged.vinylBgMode)
        ? merged.vinylBgMode
        : DEFAULT_PREFERENCES.vinylBgMode;
      const validBlur =
        typeof merged.vinylBgBlur === 'number' && Number.isFinite(merged.vinylBgBlur)
          ? Math.max(0, Math.min(28, merged.vinylBgBlur))
          : DEFAULT_PREFERENCES.vinylBgBlur;
      const normalized = {
        ...merged,
        defaultProvider: validProvider,
        turntableRpm: validRpm,
        screensaverIdleSeconds: validIdle,
        screensaverKeepAwake: Boolean(merged.screensaverKeepAwake),
        vinylBgMode: validBgMode,
        vinylBgBlur: validBlur,
        vinylCustomBgUrl:
          typeof merged.vinylCustomBgUrl === 'string' && merged.vinylCustomBgUrl
            ? merged.vinylCustomBgUrl
            : null,
      };
      setPrefs(normalized);
      setActiveProvider(validProvider);
      localAdapter.setVolume(
        supportsExternalMedia()
          ? normalized.muted
            ? 0
            : 1
          : normalized.muted
            ? 0
            : normalized.volume,
      );
      localAdapter.setBalance(normalized.balance);
      echoAdapter.setBalance(normalized.balance);
      localAdapter.setPlaybackRate(1);

      const sysVol = await getSystemMediaVolume();
      if (sysVol) {
        setPrefs((p) => ({ ...p, volume: sysVol.volume, muted: sysVol.muted }));
      }
    })();
  }, [localAdapter]);

  // Keep default queue populated when tracks load or get imported
  useEffect(() => {
    if (tracks.length > 0 && queue.length === 0) {
      setQueue(tracks);
    }
    if (!currentTrack && tracks.length > 0) {
      setCurrentTrack(tracks[0]);
      setDuration(tracks[0].duration);
    }
  }, [tracks, queue.length, currentTrack]);

  // Keep audio volume & RPM synchronized
  useEffect(() => {
    const effectiveVolume = prefs.muted ? 0 : prefs.volume;
    const adapterVolume =
      supportsExternalMedia() && (activeProvider === 'local' || activeProvider === 'echo')
        ? prefs.muted
          ? 0
          : 1
        : effectiveVolume;
    adapters[activeProvider].setVolume(adapterVolume);
  }, [prefs.volume, prefs.muted, activeProvider, adapters]);

  useEffect(() => {
    localAdapter.setPlaybackRate(1);
    echoAdapter.setPlaybackRate(1);
  }, [localAdapter, echoAdapter]);

  useEffect(() => {
    localAdapter.setBalance(prefs.balance);
    echoAdapter.setBalance(prefs.balance);
  }, [prefs.balance, localAdapter, echoAdapter]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
  }, [prefs.theme]);

  const externalLiveActive = Boolean(
    supportsBackgroundMediaSync() &&
    externalAccessGranted &&
    externalTrack &&
    playbackStatus !== 'playing' &&
    (activeProvider !== 'local' || externalTrack.isPlaying),
  );

  const externalLiveActiveRef = useRef<boolean>(externalLiveActive);
  const externalTrackRef = useRef<ExternalTrack | null>(externalTrack);
  externalLiveActiveRef.current = externalLiveActive;
  externalTrackRef.current = externalTrack;

  const effectiveIsPlaying = externalLiveActive
    ? Boolean(externalTrack?.isPlaying)
    : playbackStatus === 'playing';

  const effectiveTrack: Track | null = useMemo(() => {
    if (externalLiveActive && externalTrack) {
      const extProvider: MusicProviderId =
        externalTrack.packageName === PKG_APPLE_MUSIC
          ? 'apple'
          : externalTrack.packageName === PKG_ECHO_MUSIC
            ? 'echo'
            : activeProvider;
      return {
        id: externalTrack.id,
        provider: extProvider,
        title: externalTrack.title,
        artist: externalTrack.artist,
        album: externalTrack.album,
        duration: externalTrack.durationSeconds || 180,
        artworkUrl: externalTrack.artworkUrl ?? undefined,
        addedAt: Date.now(),
      };
    }
    return currentTrack;
  }, [externalLiveActive, externalTrack, activeProvider, currentTrack]);

  // Poll & listen to Android or PC background media sessions (follows selected tab)
  useEffect(() => {
    if (!supportsBackgroundMediaSync()) return;

    let mounted = true;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const applySnapshot = (snapshot: ExternalMediaSnapshot) => {
      if (!mounted) return;
      setExternalAccessGranted(snapshot.granted);
      setExternalTrack(snapshot.track);

      if (snapshot.granted && snapshot.track) {
        if (
          snapshot.track.packageName === PKG_APPLE_MUSIC ||
          snapshot.track.source === 'apple'
        ) {
          setProviderStatuses((prev) => ({
            ...prev,
            apple: {
              provider: 'apple',
              connected: true,
              message: `Synced: ${snapshot.track?.title}`,
            },
          }));
        } else if (
          snapshot.track.packageName === PKG_ECHO_MUSIC ||
          snapshot.track.source === 'echo'
        ) {
          setProviderStatuses((prev) => ({
            ...prev,
            echo: {
              provider: 'echo',
              connected: true,
              message: `Synced: ${snapshot.track?.title}`,
            },
          }));
        }
      }
    };

    const refreshExternal = async () => {
      try {
        const snap = await fetchBackgroundMediaSnapshot(activeProviderRef.current);
        applySnapshot(snap);
        if (supportsExternalMedia() && Date.now() - lastUserVolumeAtRef.current > 900) {
          const sysVol = await getSystemMediaVolume();
          if (sysVol) {
            setPrefs((p) => {
              if (Math.abs(p.volume - sysVol.volume) < 0.01 && p.muted === sysVol.muted) {
                return p;
              }
              return { ...p, volume: sysVol.volume, muted: sysVol.muted };
            });
          }
        }
      } catch {
        // Ignore transient bridge/backend errors
      }
    };

    void refreshExternal();
    const pollTimer = window.setInterval(() => void refreshExternal(), 1800);
    if (supportsExternalMedia()) {
      void externalMedia
        .addListener('nowPlayingChanged', applySnapshot)
        .then((h) => {
          if (mounted) listenerHandle = h;
          else void h.remove();
        })
        .catch(() => { });
    }

    return () => {
      mounted = false;
      window.clearInterval(pollTimer);
      if (listenerHandle) void listenerHandle.remove();
    };
  }, [activeProvider]);

  // Listen to live Android phone volume changes and connected audio output devices
  useEffect(() => {
    let mounted = true;
    let volHandle: { remove: () => Promise<void> } | null = null;
    let devHandle: { remove: () => Promise<void> } | null = null;

    const applyDeviceSnap = (snap: { activeDeviceId: string; devices: AudioOutputDevice[] }) => {
      if (!mounted) return;
      setOutputDevices(snap.devices);
      setActiveOutputDeviceId(snap.activeDeviceId);
    };

    void fetchOutputDevices().then(applyDeviceSnap);

    if (supportsExternalMedia()) {
      void externalMedia
        .addListener('volumeChanged', (sysVol) => {
          if (!mounted) return;
          if (Date.now() - lastUserVolumeAtRef.current <= 450) return;
          setPrefs((p) => {
            if (Math.abs(p.volume - sysVol.volume) < 0.01 && p.muted === sysVol.muted) {
              return p;
            }
            return { ...p, volume: sysVol.volume, muted: sysVol.muted };
          });
        })
        .then((h) => {
          if (mounted) volHandle = h;
          else void h.remove();
        })
        .catch(() => { });

      void externalMedia
        .addListener('audioDevicesChanged', applyDeviceSnap)
        .then((h) => {
          if (mounted) devHandle = h;
          else void h.remove();
        })
        .catch(() => { });
    }

    const onWebDeviceChange = () => {
      void fetchOutputDevices().then(applyDeviceSnap);
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', onWebDeviceChange);

    return () => {
      mounted = false;
      if (volHandle) void volHandle.remove();
      if (devHandle) void devHandle.remove();
      navigator.mediaDevices?.removeEventListener?.('devicechange', onWebDeviceChange);
    };
  }, []);

  // Keep progress bar & visualiser animated while Apple/Echo external audio plays
  useEffect(() => {
    if (!externalLiveActive || !externalTrack) return;

    if (Date.now() - lastUserSeekAtRef.current > 2400) {
      setPosition(externalTrack.positionSeconds || 0);
    }
    if (externalTrack.durationSeconds > 0) {
      setDuration(externalTrack.durationSeconds);
    }
    setStatusMessage(
      `${externalTrack.isPlaying ? 'LIVE' : 'PAUSED'} · ${getProviderLabelForPackage(externalTrack.packageName, externalTrack.appName).toUpperCase()}: ${externalTrack.title.toUpperCase()}`,
    );

    if (!externalTrack.isPlaying) {
      setEqBars([1, 1]);
      setSpectrumBars(new Array(16).fill(1));
      return;
    }

    const tick = window.setInterval(() => {
      setPosition((p) => {
        const max = externalTrack.durationSeconds || p + 1;
        return Math.min(max, p + 0.5);
      });
      const t = Date.now() / 180;
      setEqBars([
        3 + Math.round(Math.abs(Math.sin(t * 1.4)) * 6),
        3 + Math.round(Math.abs(Math.cos(t * 1.1)) * 6),
      ]);
      setSpectrumBars(
        Array.from({ length: 16 }, (_, i) =>
          Math.max(1, Math.min(8, Math.round(2 + Math.abs(Math.sin(t + i * 0.55)) * 6))),
        ),
      );
    }, 450);

    return () => window.clearInterval(tick);
  }, [externalLiveActive, externalTrack]);

  const requestExternalAccess = useCallback(async () => {
    try {
      await externalMedia.requestAccess();
      setStatusMessage('ENABLE NOTIFICATION ACCESS FOR V PLAYER IN ANDROID SETTINGS');
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message.toUpperCase() : 'UNABLE TO OPEN ANDROID SETTINGS',
      );
    }
  }, []);

  const openExternalApp = useCallback(async (packageName?: string) => {
    try {
      const targetPkg =
        packageName ??
        externalTrack?.packageName ??
        getExternalPackageForProvider(activeProviderRef.current);
      await externalMedia.openSourceApp(targetPkg ? { packageName: targetPkg } : undefined);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message.toUpperCase() : 'UNABLE TO OPEN MUSIC APP',
      );
    }
  }, [externalTrack]);

  const playTrack = useCallback(
    async (track: Track, newQueue?: Track[]) => {
      const adapter = adapters[track.provider];
      if (newQueue) {
        setQueue(newQueue);
      } else if (!queueRef.current.some((t) => t.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }

      setActiveProvider(track.provider);
      setCurrentTrack(track);
      setDuration(track.duration);
      setPosition(0);
      setPlaybackStatus('loading');
      setStatusMessage(`LOADING: ${track.title.toUpperCase()}`);

      try {
        const adapterVol =
          supportsExternalMedia() && (track.provider === 'local' || track.provider === 'echo')
            ? mutedRef.current
              ? 0
              : 1
            : mutedRef.current
              ? 0
              : volumeRef.current;
        adapter.setVolume(adapterVol);
        await adapter.play(track, 0);
        setPlaybackStatus('playing');
        setStatusMessage(`PLAYING: ${track.title.toUpperCase()}`);
        recordRecentlyPlayed(track.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to play track';
        setPlaybackStatus('error');
        setStatusMessage(msg.toUpperCase());
      }
    },
    [adapters, recordRecentlyPlayed],
  );

  const nextTrack = useCallback(async () => {
    if (externalLiveActiveRef.current) {
      try {
        await dispatchBackgroundMediaCommand({
          command: 'next',
          track: externalTrackRef.current,
          preferredProvider: activeProviderRef.current,
        });
        window.setTimeout(() => {
          void fetchBackgroundMediaSnapshot(activeProviderRef.current).then((snap) => {
            setExternalAccessGranted(snap.granted);
            setExternalTrack(snap.track);
          });
        }, 320);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message.toUpperCase() : 'NEXT UNSUPPORTED');
      }
      return;
    }

    const list = queueRef.current;
    if (list.length === 0) return;

    const current = currentTrackRef.current;
    if (repeatRef.current === 'one' && current) {
      await playTrack(current);
      return;
    }

    if (shuffleRef.current && list.length > 1) {
      const candidates = list.filter((t) => t.id !== current?.id);
      const randomTrack = candidates[Math.floor(Math.random() * candidates.length)];
      if (randomTrack) await playTrack(randomTrack);
      return;
    }

    const idx = current ? list.findIndex((t) => t.id === current.id) : -1;
    const nextIdx = idx + 1;
    if (nextIdx < list.length) {
      await playTrack(list[nextIdx]);
    } else if (repeatRef.current === 'all') {
      await playTrack(list[0]);
    } else {
      adapters[activeProviderRef.current].stop();
      setPlaybackStatus('paused');
      setPosition(0);
      setStatusMessage('END OF QUEUE');
    }
  }, [adapters, playTrack]);

  const previousTrack = useCallback(async () => {
    if (externalLiveActiveRef.current) {
      try {
        await dispatchBackgroundMediaCommand({
          command: 'previous',
          track: externalTrackRef.current,
          preferredProvider: activeProviderRef.current,
        });
        window.setTimeout(() => {
          void fetchBackgroundMediaSnapshot(activeProviderRef.current).then((snap) => {
            setExternalAccessGranted(snap.granted);
            setExternalTrack(snap.track);
          });
        }, 320);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message.toUpperCase() : 'PREV UNSUPPORTED');
      }
      return;
    }

    if (positionRef.current > 4) {
      await adapters[activeProviderRef.current].seek(0);
      setPosition(0);
      return;
    }

    const list = queueRef.current;
    if (list.length === 0) return;
    const current = currentTrackRef.current;
    const idx = current ? list.findIndex((t) => t.id === current.id) : 0;
    const prevIdx = idx > 0 ? idx - 1 : list.length - 1;
    await playTrack(list[prevIdx]);
  }, [adapters, playTrack]);

  const togglePlayPause = useCallback(async () => {
    if (externalLiveActiveRef.current) {
      try {
        await dispatchBackgroundMediaCommand({
          command: 'toggle',
          track: externalTrackRef.current,
          preferredProvider: activeProviderRef.current,
        });
        window.setTimeout(() => {
          void fetchBackgroundMediaSnapshot(activeProviderRef.current).then((snap) => {
            setExternalAccessGranted(snap.granted);
            setExternalTrack(snap.track);
          });
        }, 250);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message.toUpperCase() : 'TOGGLE FAILED');
      }
      return;
    }

    const track = currentTrackRef.current ?? queueRef.current[0] ?? null;
    if (!track) {
      setStatusMessage('NO LOCAL MUSIC FOUND — IMPORT TRACKS IN LIBRARY');
      return;
    }

    const adapter = adapters[track.provider];
    if (playbackStatusRef.current === 'playing') {
      await adapter.pause();
      setPlaybackStatus('paused');
      setStatusMessage('PAUSED');
      return;
    }

    if (playbackStatusRef.current === 'paused' && positionRef.current > 0) {
      try {
        await adapter.resume();
        setPlaybackStatus('playing');
        setStatusMessage(`PLAYING: ${track.title.toUpperCase()}`);
      } catch {
        await playTrack(track);
      }
      return;
    }

    await playTrack(track);
  }, [adapters, playTrack]);

  const seekTo = useCallback(
    async (seconds: number) => {
      const clamped = Math.max(0, Math.min(seconds, durationRef.current || seconds));
      lastUserSeekAtRef.current = Date.now();
      setPosition(clamped);

      if (externalLiveActiveRef.current) {
        try {
          await dispatchBackgroundMediaCommand({
            command: 'seek',
            positionSeconds: clamped,
            track: externalTrackRef.current,
            preferredProvider: activeProviderRef.current,
          });
        } catch (err) {
          setStatusMessage(err instanceof Error ? err.message.toUpperCase() : 'SEEK UNSUPPORTED');
        }
        return;
      }

      await adapters[activeProviderRef.current].seek(clamped);
    },
    [adapters],
  );

  // Wire independent audio engine events
  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (pos, dur) => {
        setPosition(pos);
        if (dur > 0) setDuration(dur);
      },
      onEnded: () => {
        void nextTrack();
      },
      onPlaying: () => {
        setPlaybackStatus('playing');
      },
      onPaused: () => {
        setPlaybackStatus((prev) => (prev === 'idle' ? 'idle' : 'paused'));
      },
      onError: (msg) => {
        setPlaybackStatus('error');
        setStatusMessage(msg.toUpperCase());
      },
      onFrequencySample: (bars, spectrum) => {
        setEqBars(bars);
        setSpectrumBars(spectrum);
      },
    });
  }, [nextTrack]);

  // Wire OS lock-screen, Bluetooth & headphone media controls + background session
  useEffect(() => {
    const cleanupSession = initAudioSession({
      onInterruption: (event) => {
        if (event === 'route-changed') {
          setStatusMessage('AUDIO OUTPUT CHANGED');
        } else if (event === 'ended') {
          if (activeProviderRef.current === 'local' || activeProviderRef.current === 'echo') {
            const snap = audioEngine.getPlaybackSnapshot();
            if (snap.hasSource) {
              setPosition(snap.position);
              if (snap.duration > 0) setDuration(snap.duration);
              setPlaybackStatus(snap.isPlaying ? 'playing' : 'paused');
            }
          }
          void getSystemMediaVolume().then((sysVol) => {
            if (sysVol) {
              setPrefs((p) => ({ ...p, volume: sysVol.volume, muted: sysVol.muted }));
            }
          });
        }
      },
    });

    const cleanupMedia = registerMediaControls({
      onPlay: () => {
        if (playbackStatusRef.current !== 'playing') void togglePlayPause();
      },
      onPause: () => {
        if (playbackStatusRef.current === 'playing') void togglePlayPause();
      },
      onStop: () => {
        void adapters[activeProviderRef.current].stop();
        setPlaybackStatus('paused');
        setPosition(0);
        setStatusMessage('STOPPED');
      },
      onNext: () => void nextTrack(),
      onPrevious: () => void previousTrack(),
      onSeekTo: (sec) => {
        void seekTo(sec);
      },
      onSeekBy: (delta) => {
        const nextPos = Math.max(
          0,
          Math.min(positionRef.current + delta, durationRef.current || positionRef.current + delta),
        );
        void seekTo(nextPos);
      },
    });

    return () => {
      cleanupSession();
      cleanupMedia();
    };
  }, [adapters, nextTrack, previousTrack, seekTo, togglePlayPause]);

  // Keep lock-screen metadata, album artwork & playback position synchronized
  useEffect(() => {
    void updateMediaMetadata(currentTrack, playbackStatus === 'playing', position, duration);
  }, [currentTrack, playbackStatus, position, duration]);

  const selectProvider = useCallback(
    async (provider: MusicProviderId) => {
      setActiveProvider(provider);
      updatePrefs((p) => ({ ...p, defaultProvider: provider }));

      if (provider === 'local') {
        setStatusMessage('SOURCE: LOCAL LIBRARY');
        return;
      }

      const available = await adapters[provider].isAvailable();
      setProviderStatuses((prev) => ({
        ...prev,
        [provider]: {
          provider,
          connected: available,
          message: available
            ? `${adapters[provider].displayName} connected`
            : `${adapters[provider].displayName} disconnected — open Settings to connect`,
        },
      }));

      setStatusMessage(
        available
          ? `SOURCE: ${adapters[provider].displayName.toUpperCase()}`
          : `${adapters[provider].displayName.toUpperCase()} NOT CONNECTED`,
      );
    },
    [adapters, updatePrefs],
  );

  const connectExternalProvider = useCallback(
    async (provider: 'apple' | 'echo') => {
      if (provider === 'echo') {
        const res = await echoAdapter.connect();
        setProviderStatuses((prev) => ({
          ...prev,
          echo: {
            provider: 'echo',
            connected: res.connected,
            message: res.message,
          },
        }));
        setStatusMessage(res.message.toUpperCase());
      } else {
        const res = await appleAdapter.connect();
        setProviderStatuses((prev) => ({
          ...prev,
          apple: {
            provider: 'apple',
            connected: res.connected,
            message: res.message,
          },
        }));
        setStatusMessage(res.message.toUpperCase());
      }
    },
    [appleAdapter, echoAdapter],
  );

  const searchProviderTracks = useCallback(
    async (query: string): Promise<Track[]> => {
      const adapter = adapters[activeProvider];
      if (!adapter.search) return [];
      return adapter.search(query);
    },
    [activeProvider, adapters],
  );

  const setVolume = useCallback(
    (value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      const nextMuted = clamped === 0;
      lastUserVolumeAtRef.current = Date.now();
      updatePrefs((p) => ({ ...p, volume: clamped, muted: nextMuted }));
      const provider = activeProviderRef.current;
      const adapterVol =
        supportsExternalMedia() && (provider === 'local' || provider === 'echo')
          ? nextMuted
            ? 0
            : 1
          : nextMuted
            ? 0
            : clamped;
      adapters[provider].setVolume(adapterVol);
      void setSystemMediaVolume(clamped, nextMuted);
    },
    [adapters, updatePrefs],
  );

  const setBalance = useCallback(
    (value: number) => {
      const clamped = Math.max(-1, Math.min(1, Math.round(value * 20) / 20));
      updatePrefs((p) => ({ ...p, balance: clamped }));
      localAdapter.setBalance(clamped);
      echoAdapter.setBalance(clamped);
      const label =
        clamped === 0
          ? 'CENTER'
          : clamped < 0
            ? `L ${Math.round(Math.abs(clamped) * 100)}%`
            : `R ${Math.round(clamped * 100)}%`;
      setStatusMessage(
        externalLiveActiveRef.current
          ? `BALANCE: ${label} (LOCAL AUDIO ONLY)`
          : `BALANCE: ${label}`,
      );
    },
    [echoAdapter, localAdapter, updatePrefs],
  );

  const toggleMute = useCallback(() => {
    lastUserVolumeAtRef.current = Date.now();
    updatePrefs((p) => {
      const nextMuted = !p.muted;
      const provider = activeProviderRef.current;
      const adapterVol =
        supportsExternalMedia() && (provider === 'local' || provider === 'echo')
          ? nextMuted
            ? 0
            : 1
          : nextMuted
            ? 0
            : p.volume;
      adapters[provider].setVolume(adapterVol);
      void setSystemMediaVolume(p.volume, nextMuted);
      return { ...p, muted: nextMuted };
    });
  }, [adapters, updatePrefs]);

  const selectOutputDevice = useCallback(async (deviceId: string) => {
    const snap = await selectAudioOutputDevice(deviceId);
    setOutputDevices(snap.devices);
    setActiveOutputDeviceId(snap.activeDeviceId);
    const chosen = snap.devices.find((d) => d.id === deviceId);
    if (snap.openedSystemPicker) {
      setStatusMessage('CHOOSE AUDIO OUTPUT IN SYSTEM SHEET');
    } else if (chosen) {
      setStatusMessage(`OUTPUT: ${chosen.name.toUpperCase()}`);
    }
  }, []);

  const openSystemOutputSwitcher = useCallback(async () => {
    const opened = await openSystemAudioOutputSwitcher();
    if (!opened) {
      setStatusMessage('CONNECT BLUETOOTH OR HEADPHONES TO SWITCH');
    }
  }, []);

  const setTheme = useCallback(
    (theme: ThemeVariant) => {
      updatePrefs((p) => ({ ...p, theme }));
      setStatusMessage(`THEME: ${theme.toUpperCase()}`);
    },
    [updatePrefs],
  );

  const toggleShuffle = useCallback(() => {
    updatePrefs((p) => {
      const next = !p.shuffle;
      setStatusMessage(next ? 'SHUFFLE ON' : 'SHUFFLE OFF');
      return { ...p, shuffle: next };
    });
  }, [updatePrefs]);

  const cycleRepeat = useCallback(() => {
    updatePrefs((p) => {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const next = order[(order.indexOf(p.repeat) + 1) % order.length];
      setStatusMessage(`REPEAT: ${next.toUpperCase()}`);
      return { ...p, repeat: next };
    });
  }, [updatePrefs]);

  const toggleRpm = useCallback(() => {
    const order: TurntableRpm[] = [16, 24, 33, 45, 78];
    updatePrefs((p) => {
      const idx = order.indexOf(p.turntableRpm);
      const next = order[(idx + 1) % order.length];
      setStatusMessage(`VINYL ROTATION: ${next} RPM`);
      return { ...p, turntableRpm: next };
    });
  }, [updatePrefs]);

  const setTurntableRpm = useCallback(
    (rpm: TurntableRpm) => {
      updatePrefs((p) => ({ ...p, turntableRpm: rpm }));
      setStatusMessage(`VINYL ROTATION: ${rpm} RPM`);
    },
    [updatePrefs],
  );

  const setAnimationsEnabled = useCallback(
    (enabled: boolean) => updatePrefs((p) => ({ ...p, animationsEnabled: enabled })),
    [updatePrefs],
  );

  const setCrtScanlines = useCallback(
    (enabled: boolean) => updatePrefs((p) => ({ ...p, crtScanlines: enabled })),
    [updatePrefs],
  );

  const setScreensaverIdleSeconds = useCallback(
    (seconds: ScreensaverIdleSeconds) => {
      updatePrefs((p) => ({ ...p, screensaverIdleSeconds: seconds }));
      setStatusMessage(
        seconds === 0 ? 'SCREEN SAVER AUTO-IDLE: OFF' : `SCREEN SAVER AUTO-IDLE: ${seconds}S`,
      );
    },
    [updatePrefs],
  );

  const setScreensaverKeepAwake = useCallback(
    (enabled: boolean) => {
      updatePrefs((p) => ({ ...p, screensaverKeepAwake: enabled }));
      setStatusMessage(enabled ? 'SCREEN SAVER WAKE LOCK: ON' : 'SCREEN SAVER WAKE LOCK: OFF');
    },
    [updatePrefs],
  );

  const setVinylBgMode = useCallback(
    (mode: VinylBgMode) => {
      updatePrefs((p) => ({ ...p, vinylBgMode: mode }));
      const label =
        mode === 'mario'
          ? '8-BIT RETRO'
          : mode === 'album'
            ? 'ALBUM ART'
            : mode === 'custom'
              ? 'CUSTOM PHOTO'
              : 'PURE DARK';
      setStatusMessage(`BACKGROUND: ${label}`);
    },
    [updatePrefs],
  );

  const setVinylBgBlur = useCallback(
    (blur: number) => {
      const clamped = Math.max(0, Math.min(28, Math.round(blur)));
      updatePrefs((p) => ({ ...p, vinylBgBlur: clamped }));
    },
    [updatePrefs],
  );

  const setVinylCustomBgUrl = useCallback(
    (url: string | null) => {
      updatePrefs((p) => ({
        ...p,
        vinylCustomBgUrl: url,
        vinylBgMode: url ? 'custom' : p.vinylBgMode === 'custom' ? 'mario' : p.vinylBgMode,
      }));
      setStatusMessage(url ? 'CUSTOM BACKGROUND APPLIED' : 'CUSTOM BACKGROUND REMOVED');
    },
    [updatePrefs],
  );

  const addToQueue = useCallback((track: Track, playNext = false) => {
    setQueue((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      if (playNext && currentTrackRef.current) {
        const idx = filtered.findIndex((t) => t.id === currentTrackRef.current?.id);
        const copy = [...filtered];
        copy.splice(idx + 1, 0, track);
        return copy;
      }
      return [...filtered, track];
    });
    setStatusMessage(playNext ? `PLAY NEXT: ${track.title.toUpperCase()}` : `QUEUED: ${track.title.toUpperCase()}`);
  }, []);

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  }, []);

  const clearQueue = useCallback(() => {
    setQueue(currentTrackRef.current ? [currentTrackRef.current] : []);
    setStatusMessage('QUEUE CLEARED');
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        activeProvider,
        playbackStatus,
        isPlaying: effectiveIsPlaying,
        currentTrack: effectiveTrack,
        queue,
        position,
        duration,
        volume: prefs.volume,
        balance: prefs.balance,
        muted: prefs.muted,
        shuffle: prefs.shuffle,
        repeat: prefs.repeat,
        theme: prefs.theme,
        turntableRpm: prefs.turntableRpm,
        animationsEnabled: prefs.animationsEnabled,
        crtScanlines: prefs.crtScanlines,
        screensaverIdleSeconds: prefs.screensaverIdleSeconds,
        screensaverKeepAwake: prefs.screensaverKeepAwake,
        vinylBgMode: prefs.vinylBgMode,
        vinylBgBlur: prefs.vinylBgBlur,
        vinylCustomBgUrl: prefs.vinylCustomBgUrl,
        eqBars,
        spectrumBars,
        activePanel,
        statusMessage,
        providerStatuses,
        setActivePanel,
        selectProvider,
        playTrack,
        togglePlayPause,
        nextTrack,
        previousTrack,
        seekTo,
        setVolume,
        setBalance,
        toggleMute,
        toggleShuffle,
        cycleRepeat,
        setTheme,
        toggleRpm,
        setTurntableRpm,
        setAnimationsEnabled,
        setCrtScanlines,
        setScreensaverIdleSeconds,
        setScreensaverKeepAwake,
        setVinylBgMode,
        setVinylBgBlur,
        setVinylCustomBgUrl,
        addToQueue,
        removeFromQueue,
        reorderQueue,
        clearQueue,
        connectExternalProvider,
        searchProviderTracks,
        externalAccessGranted,
        externalTrack,
        externalLiveActive,
        outputDevices,
        activeOutputDeviceId,
        selectOutputDevice,
        openSystemOutputSwitcher,
        requestExternalAccess,
        openExternalApp,
        notify,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayerContext(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayerContext must be used within PlayerProvider');
  return ctx;
}

