import { Capacitor } from '@capacitor/core';

export type OrientationResult = {
  locked: boolean;
  platform: string;
  message: string;
};

type CapacitorOrientationPlugin = {
  lock?: (options: { orientation: 'landscape' | 'landscape-primary' }) => Promise<void>;
};

type BrowserScreenOrientation = {
  lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
};

/**
 * Requests landscape lock via Capacitor native bridge when available,
 * falling back to Web Screen Orientation API where supported.
 */
export async function enforceLandscapeOrientation(): Promise<OrientationResult> {
  const platform = Capacitor.getPlatform();

  try {
    const capPlugins = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          ScreenOrientation?: CapacitorOrientationPlugin;
        };
      };
    }).Capacitor?.Plugins;

    if (capPlugins?.ScreenOrientation?.lock) {
      await capPlugins.ScreenOrientation.lock({ orientation: 'landscape' });
      return {
        locked: true,
        platform,
        message: `Native landscape locked (${platform})`,
      };
    }

    const screenOrientation = window.screen?.orientation as unknown as
      | BrowserScreenOrientation
      | undefined;
    if (screenOrientation?.lock) {
      await screenOrientation.lock('landscape');
      return {
        locked: true,
        platform,
        message: 'Browser landscape orientation locked',
      };
    }
  } catch {
    // Non-fatal in desktop browsers or before native plugin install
  }

  return {
    locked: false,
    platform,
    message: 'Landscape enforced via native config & responsive layout',
  };
}
