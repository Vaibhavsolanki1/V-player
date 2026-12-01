import { Capacitor, registerPlugin } from '@capacitor/core';

interface FullscreenNativePlugin {
  setFullscreen(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
}

const FullscreenNative = registerPlugin<FullscreenNativePlugin>('Fullscreen');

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

