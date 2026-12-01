import { Capacitor } from '@capacitor/core';

export type AudioInterruptionEvent = 'began' | 'ended' | 'route-changed';

export type AudioSessionHandlers = {
  onInterruption?: (event: AudioInterruptionEvent) => void;
};

/**
 * Configures background audio session hooks for Capacitor Android/iOS
 * and handles browser/OS visibility, focus, & audio interruption events.
 */
export function initAudioSession(handlers: AudioSessionHandlers): () => void {
  const platform = Capacitor.getPlatform();

  const onForegroundSync = () => {
    if (document.visibilityState === 'visible') {
      handlers.onInterruption?.('ended');
    }
  };

  const onAudioDeviceChange = () => {
    handlers.onInterruption?.('route-changed');
  };

  document.addEventListener('visibilitychange', onForegroundSync);
  window.addEventListener('focus', onForegroundSync);
  window.addEventListener('pageshow', onForegroundSync);
  navigator.mediaDevices?.addEventListener?.('devicechange', onAudioDeviceChange);

  // Native Capacitor plugin bridge if installed in native shell
  const capAudio = (window as unknown as {
    Capacitor?: {
      Plugins?: {
        AudioSession?: {
          configurePlayback?: (opts: { category: string; background: boolean }) => Promise<void>;
        };
      };
    };
  }).Capacitor?.Plugins?.AudioSession;

  if (platform !== 'web' && capAudio?.configurePlayback) {
    void capAudio.configurePlayback({
      category: 'playback',
      background: true,
    });
  }

  return () => {
    document.removeEventListener('visibilitychange', onForegroundSync);
    window.removeEventListener('focus', onForegroundSync);
    window.removeEventListener('pageshow', onForegroundSync);
    navigator.mediaDevices?.removeEventListener?.('devicechange', onAudioDeviceChange);
  };
}
