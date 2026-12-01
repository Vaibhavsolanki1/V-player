import { Capacitor, registerPlugin } from '@capacitor/core';

interface FullscreenNativePlugin {
  setFullscreen(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  setKeepScreenOn(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
}

const FullscreenNative = registerPlugin<FullscreenNativePlugin>('Fullscreen');

let webWakeLock: { release: () => Promise<void> } | null = null;

/**
 * Toggles true fullscreen across both native Android (hides notification/status bar,
 * navigation bar, and extends into display cutout) and standard web browsers.
 */
export async function setAppFullscreen(enabled: boolean): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await FullscreenNative.setFullscreen({ enabled });
      return res.enabled;
    } catch {
      return enabled;
    }
  }

  try {
    if (enabled && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
    } else if (!enabled && document.fullscreenElement) {
      await document.exitFullscreen?.();
    }
  } catch {
    // Non-fatal if browser blocks programmatic fullscreen
  }

  return enabled;
}

/**
 * Keeps the device screen awake while in Screen Saver / ambient playback mode.
 */
export async function setKeepScreenAwake(enabled: boolean): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await FullscreenNative.setKeepScreenOn({ enabled });
    } catch {
      // Non-fatal if plugin call fails
    }
    return;
  }

  try {
    if (enabled) {
      if (!webWakeLock && 'wakeLock' in navigator) {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        webWakeLock = (await nav.wakeLock?.request('screen')) ?? null;
      }
    } else if (webWakeLock) {
      await webWakeLock.release();
      webWakeLock = null;
    }
  } catch {
    // Non-fatal if Wake Lock API is unsupported or denied
  }
}

