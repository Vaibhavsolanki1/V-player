export interface ExtractedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
}

const rasterCache = new Map<string, string>();

/**
 * Converts any image URL (including SVG data URIs) into a crisp pixelated PNG data URL
 * so Android/iOS lock-screen and OS media notifications display album artwork reliably.
 */
export async function rasterizeArtworkToPng(src: string): Promise<string> {
  if (!src) return '';
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
    return src;
  }

  const cached = rasterCache.get(src);
  if (cached) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, size, size);
        const pngUrl = canvas.toDataURL('image/png');
        rasterCache.set(src, pngUrl);
        resolve(pngUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

function readSynchsafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function decodeTextFrame(data: Uint8Array): string {
  if (data.length <= 1) return '';
  const encoding = data[0];
  const payload = data.subarray(1);

  try {
    if (encoding === 0) {
      return new TextDecoder('latin1').decode(payload).replace(/\0/g, '').trim();
    }
    if (encoding === 1) {
      return new TextDecoder('utf-16').decode(payload).replace(/\0/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(payload).replace(/\0/g, '').trim();
    }
    return new TextDecoder('utf-8').decode(payload).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function uint8ToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function parseApicFrame(data: Uint8Array): string | undefined {
  if (data.length < 4) return undefined;
  const encoding = data[0];
  let idx = 1;

  // Read MIME type (null-terminated ASCII)
  let mime = '';
  while (idx < data.length && data[idx] !== 0) {
    mime += String.fromCharCode(data[idx]);
    idx++;
  }
  idx++; // skip null terminator

  if (idx >= data.length) return undefined;
  idx++; // skip picture type byte

  // Skip description (terminated by 0x00 or 0x00 0x00 for UTF-16)
  if (encoding === 1 || encoding === 2) {
    while (idx + 1 < data.length && !(data[idx] === 0 && data[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < data.length && data[idx] !== 0) {
      idx++;
    }
    idx++;
  }

  if (idx >= data.length) return undefined;
  const imageBytes = data.subarray(idx);
  if (imageBytes.length < 16) return undefined;

  const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
  return uint8ToDataUrl(imageBytes, safeMime);
}

/**
 * Extracts ID3v2 title, artist, album, and embedded APIC album artwork from local audio files.
 */
export async function extractAudioMetadata(file: File): Promise<ExtractedAudioMetadata> {
  try {
    const headerSlice = await file.slice(0, 10).arrayBuffer();
    const header = new Uint8Array(headerSlice);
    if (
      header.length < 10 ||
      header[0] !== 0x49 || // 'I'
      header[1] !== 0x44 || // 'D'
      header[2] !== 0x33    // '3'
    ) {
      return {};
    }

    const majorVersion = header[3];
    const flags = header[5];
    const tagSize = readSynchsafeInt(header, 6);
    const maxRead = Math.min(file.size, 10 + tagSize, 4 * 1024 * 1024);
    const buffer = await file.slice(0, maxRead).arrayBuffer();
    const bytes = new Uint8Array(buffer);

    let offset = 10;
    // Skip extended header if present (bit 6)
    if ((flags & 0x40) !== 0 && offset + 4 <= bytes.length) {
      const extSize =
        majorVersion >= 4
          ? readSynchsafeInt(bytes, offset)
          : readUint32BE(bytes, offset);
      offset += Math.max(4, extSize);
    }

    const result: ExtractedAudioMetadata = {};

    while (offset + 10 <= bytes.length) {
      const frameId = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3],
      );
      if (bytes[offset] === 0 || !/^[A-Z0-9]{4}$/.test(frameId)) {
        break;
      }

      const frameSize =
        majorVersion >= 4
          ? readSynchsafeInt(bytes, offset + 4)
          : readUint32BE(bytes, offset + 4);

      const frameStart = offset + 10;
      const frameEnd = frameStart + frameSize;
      if (frameSize <= 0 || frameEnd > bytes.length) {
        break;
      }

      const frameData = bytes.subarray(frameStart, frameEnd);
      if (frameId === 'TIT2' && !result.title) {
        result.title = decodeTextFrame(frameData) || undefined;
      } else if (frameId === 'TPE1' && !result.artist) {
        result.artist = decodeTextFrame(frameData) || undefined;
      } else if (frameId === 'TALB' && !result.album) {
        result.album = decodeTextFrame(frameData) || undefined;
      } else if (frameId === 'APIC' && !result.artworkUrl) {
        result.artworkUrl = parseApicFrame(frameData);
      }

      offset = frameEnd;
    }

    return result;
  } catch {
    return {};
  }
}

