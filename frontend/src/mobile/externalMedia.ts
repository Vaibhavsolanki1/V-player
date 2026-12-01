import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface ExternalTrack {
  id: string;
  packageName: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  positionSeconds: number;
  isPlaying: boolean;
  artworkUrl: string | null;
  canPlay: boolean;
  canPause: boolean;
  canSkipNext: boolean;
  canSkipPrevious: boolean;
  canSeek: boolean;
}

export interface ExternalMediaSnapshot {
  granted: boolean;
  track: ExternalTrack | null;
}

interface ExternalMediaPlugin {
  getAccessStatus(): Promise<{ granted: boolean }>;
  requestAccess(): Promise<void>;
  getNowPlaying(): Promise<ExternalMediaSnapshot>;
  sendCommand(options: {
    command: 'toggle' | 'next' | 'previous' | 'seek';
    positionSeconds?: number;
  }): Promise<void>;
  openSourceApp(): Promise<void>;
  addListener(
    eventName: 'nowPlayingChanged',
    listenerFunc: (snapshot: ExternalMediaSnapshot) => void,
  ): Promise<PluginListenerHandle>;
}

export const externalMedia = registerPlugin<ExternalMediaPlugin>('ExternalMedia');

export function supportsExternalMedia(): boolean {
  return Capacitor.getPlatform() === 'android';
}
