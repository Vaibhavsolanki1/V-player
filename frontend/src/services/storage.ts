import type { Playlist, Track } from '../types/music';
import type { UserPreferences } from '../types/player';

const DB_NAME = 'side_b_local_db';
const DB_VERSION = 1;

const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'audio_blobs';
const STORE_PLAYLISTS = 'playlists';
const STORE_META = 'meta';

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultProvider: 'local',
  volume: 0.78,
  balance: 0,
  muted: false,
  shuffle: false,
  repeat: 'off',
  theme: 'red',
  animationsEnabled: true,
  crtScanlines: true,
  turntableRpm: 33,
  screensaverIdleSeconds: 60,
  screensaverKeepAwake: true,
  vinylBgMode: 'mario',
  vinylBgBlur: 5,
  vinylCustomBgUrl: null,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
        db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = executor(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error(`IDB operation failed on ${storeName}`));
    tx.oncomplete = () => db.close();
  });
}

export async function getAllStoredTracks(): Promise<Track[]> {
  try {
    return await runTx<Track[]>(STORE_TRACKS, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

export async function saveStoredTrack(track: Track, fileBlob?: Blob): Promise<void> {
  if (fileBlob && track.localFileKey) {
    await runTx(STORE_BLOBS, 'readwrite', (s) => s.put(fileBlob, track.localFileKey));
  }
  await runTx(STORE_TRACKS, 'readwrite', (s) => s.put(track));
}

export async function getAudioBlob(key: string): Promise<Blob | undefined> {
  try {
    return await runTx<Blob | undefined>(STORE_BLOBS, 'readonly', (s) => s.get(key));
  } catch {
    return undefined;
  }
}

export async function deleteStoredTrack(track: Track): Promise<void> {
  await runTx(STORE_TRACKS, 'readwrite', (s) => s.delete(track.id));
  const fileKey = track.localFileKey;
  if (fileKey) {
    await runTx(STORE_BLOBS, 'readwrite', (s) => s.delete(fileKey));
  }
}

export async function clearLocalLibraryStorage(): Promise<void> {
  await runTx(STORE_TRACKS, 'readwrite', (s) => s.clear());
  await runTx(STORE_BLOBS, 'readwrite', (s) => s.clear());
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  try {
    return await runTx<Playlist[]>(STORE_PLAYLISTS, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  await runTx(STORE_PLAYLISTS, 'readwrite', (s) => s.put(playlist));
}

export async function deleteStoredPlaylist(playlistId: string): Promise<void> {
  await runTx(STORE_PLAYLISTS, 'readwrite', (s) => s.delete(playlistId));
}

export async function getMetaValue<T>(key: string, fallback: T): Promise<T> {
  try {
    const result = await runTx<T | undefined>(STORE_META, 'readonly', (s) => s.get(key));
    return result === undefined ? fallback : result;
  } catch {
    return fallback;
  }
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  try {
    await runTx(STORE_META, 'readwrite', (s) => s.put(value, key));
  } catch {
    // Ignore persistence error when storage is restricted
  }
}

export function processBackgroundImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || 1) * scale));
        const height = Math.max(1, Math.round((img.height || 1) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
