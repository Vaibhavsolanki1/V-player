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
import { enforceLandscapeOrientation } from '../mobile/orientation';
import { registerMediaControls, updateMediaMetadata } from '../mobile/mediaControls';
import { AppleMusicProvider } from '../providers/AppleMusicProvider';
import { EchoMusicProvider } from '../providers/EchoMusicProvider';
import { LocalProvider } from '../providers/LocalProvider';
import { audioEngine } from '../services/audio';
import { DEFAULT_PREFERENCES, getMetaValue, setMetaValue } from '../services/storage';
import type { MusicProviderId, ProviderConnectionStatus, Track } from '../types/music';
import type {
  ActivePanel,
  PlaybackStatus,
  ProviderAdapter,
  RepeatMode,
  ThemeVariant,
  UserPreferences,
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
  turntableRpm: 33 | 45;
  animationsEnabled: boolean;
  crtScanlines: boolean;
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
  setAnimationsEnabled: (enabled: boolean) => void;
  setCrtScanlines: (enabled: boolean) => void;
  addToQueue: (track: Track, playNext?: boolean) => void;
  removeFromQueue: (trackId: string) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  connectExternalProvider: (provider: 'apple' | 'echo') => Promise<void>;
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
    apple: { provider: 'apple', connected: false, message: 'Not connected (MusicKit required)' },
    echo: { provider: 'echo', connected: true, message: 'Ready — import Echo Music audio files in Settings or Library' },
  });

  const currentTrackRef = useRef<Track | null>(currentTrack);
  const queueRef = useRef<Track[]>(queue);
  const activeProviderRef = useRef<MusicProviderId>(activeProvider);
  const playbackStatusRef = useRef<PlaybackStatus>(playbackStatus);
  const positionRef = useRef<number>(position);
  const durationRef = useRef<number>(duration);
  const repeatRef = useRef<RepeatMode>(prefs.repeat);
  const shuffleRef = useRef<boolean>(prefs.shuffle);

  currentTrackRef.current = currentTrack;
  queueRef.current = queue;
  activeProviderRef.current = activeProvider;
  playbackStatusRef.current = playbackStatus;
  positionRef.current = position;
  durationRef.current = duration;
  repeatRef.current = prefs.repeat;
  shuffleRef.current = prefs.shuffle;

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

  // Load saved preferences and lock landscape on startup
  useEffect(() => {
    void enforceLandscapeOrientation();
    void (async () => {
      const saved = await getMetaValue<UserPreferences>('user_preferences', DEFAULT_PREFERENCES);
      const merged = { ...DEFAULT_PREFERENCES, ...saved };
      const validProvider: MusicProviderId =
        merged.defaultProvider === 'local' ||
        merged.defaultProvider === 'apple' ||
        merged.defaultProvider === 'echo'
          ? merged.defaultProvider
          : 'local';
      const normalized = { ...merged, defaultProvider: validProvider };
      setPrefs(normalized);
      setActiveProvider(validProvider);
      localAdapter.setVolume(normalized.muted ? 0 : normalized.volume);
      localAdapter.setBalance(normalized.balance);
      localAdapter.setPlaybackRate(normalized.turntableRpm === 45 ? 1.15 : 1);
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
    adapters[activeProvider].setVolume(effectiveVolume);
  }, [prefs.volume, prefs.muted, activeProvider, adapters]);

  useEffect(() => {
    const rate = prefs.turntableRpm === 45 ? 1.15 : 1;
    localAdapter.setPlaybackRate(rate);
    echoAdapter.setPlaybackRate(rate);
  }, [prefs.turntableRpm, localAdapter, echoAdapter]);

  useEffect(() => {
    localAdapter.setBalance(prefs.balance);
    echoAdapter.setBalance(prefs.balance);
  }, [prefs.balance, localAdapter, echoAdapter]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
  }, [prefs.theme]);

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
        adapter.setVolume(prefs.muted ? 0 : prefs.volume);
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
    [adapters, prefs.muted, prefs.volume, recordRecentlyPlayed],
  );

  const nextTrack = useCallback(async () => {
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
    if (position > 4) {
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
  }, [adapters, playTrack, position]);

  const togglePlayPause = useCallback(async () => {
    const track = currentTrackRef.current ?? queueRef.current[0] ?? null;
    if (!track) {
      setStatusMessage('NO LOCAL MUSIC FOUND — IMPORT TRACKS IN LIBRARY');
      return;
    }

    const adapter = adapters[track.provider];
    if (playbackStatus === 'playing') {
      await adapter.pause();
      setPlaybackStatus('paused');
      setStatusMessage('PAUSED');
      return;
    }

    if (playbackStatus === 'paused' && position > 0) {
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
  }, [adapters, playbackStatus, playTrack, position]);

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
        } else if (
          event === 'ended' &&
          (activeProviderRef.current === 'local' || activeProviderRef.current === 'echo')
        ) {
          const snap = audioEngine.getPlaybackSnapshot();
          if (snap.hasSource) {
            setPosition(snap.position);
            if (snap.duration > 0) setDuration(snap.duration);
            setPlaybackStatus(snap.isPlaying ? 'playing' : 'paused');
          }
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
        void adapters[activeProviderRef.current].seek(sec);
        setPosition(sec);
      },
      onSeekBy: (delta) => {
        const nextPos = Math.max(
          0,
          Math.min(positionRef.current + delta, durationRef.current || positionRef.current + delta),
        );
        void adapters[activeProviderRef.current].seek(nextPos);
        setPosition(nextPos);
      },
    });

    return () => {
      cleanupSession();
      cleanupMedia();
    };
  }, [adapters, nextTrack, previousTrack, togglePlayPause]);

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

  const seekTo = useCallback(
    async (seconds: number) => {
      await adapters[activeProvider].seek(seconds);
      setPosition(seconds);
    },
    [activeProvider, adapters],
  );

  const setVolume = useCallback(
    (value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      updatePrefs((p) => ({ ...p, volume: clamped, muted: clamped === 0 ? true : false }));
    },
    [updatePrefs],
  );

  const setBalance = useCallback(
    (value: number) => {
      const clamped = Math.max(-1, Math.min(1, Math.round(value * 20) / 20));
      updatePrefs((p) => ({ ...p, balance: clamped }));
      if (clamped === 0) {
        setStatusMessage('BALANCE: CENTER');
      } else if (clamped < 0) {
        setStatusMessage(`BALANCE: L ${Math.round(Math.abs(clamped) * 100)}%`);
      } else {
        setStatusMessage(`BALANCE: R ${Math.round(clamped * 100)}%`);
      }
    },
    [updatePrefs],
  );

  const toggleMute = useCallback(() => {
    updatePrefs((p) => ({ ...p, muted: !p.muted }));
  }, [updatePrefs]);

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
    updatePrefs((p) => {
      const next: 33 | 45 = p.turntableRpm === 33 ? 45 : 33;
      setStatusMessage(`TURNTABLE SPEED: ${next} RPM`);
      return { ...p, turntableRpm: next };
    });
  }, [updatePrefs]);

  const setAnimationsEnabled = useCallback(
    (enabled: boolean) => updatePrefs((p) => ({ ...p, animationsEnabled: enabled })),
    [updatePrefs],
  );

  const setCrtScanlines = useCallback(
    (enabled: boolean) => updatePrefs((p) => ({ ...p, crtScanlines: enabled })),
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
        isPlaying: playbackStatus === 'playing',
        currentTrack,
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
        setAnimationsEnabled,
        setCrtScanlines,
        addToQueue,
        removeFromQueue,
        reorderQueue,
        clearQueue,
        connectExternalProvider,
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

