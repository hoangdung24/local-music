export interface ParsedUploadFile {
  id: string;
  file: File;
  title: string;
  artist: string;
  album: string;
  albumArtist: string | null;
  trackNumber: number | null;
  discNumber: number | null;
  year: number | null;
  durationSec: number;
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  sha256: string;
  coverBlob: Blob | null;
  coverMimeType: string | null;
  coverHash: string | null;
  coverPreviewUrl: string | null;
}

function cleanTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/^\d{1,3}[\s._-]+/, '').replace(/_/g, ' ').trim() || filename;
}

function inferMimeType(file: File, ext: string): string {
  if (file.type) return file.type;
  switch (ext.toLowerCase()) {
    case 'mp3':
      return 'audio/mpeg';
    case 'flac':
      return 'audio/flac';
    case 'm4a':
    case 'mp4':
      return 'audio/mp4';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'opus':
      return 'audio/opus';
    default:
      return 'audio/mpeg';
  }
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function parseAudioFile(file: File): Promise<ParsedUploadFile> {
  const [{ parseBlob }, buffer] = await Promise.all([
    import('music-metadata'),
    file.arrayBuffer(),
  ]);

  const [sha256, metadata] = await Promise.all([
    sha256Hex(buffer),
    parseBlob(file, { duration: true }).catch(() => null),
  ]);

  const extMatch = file.name.match(/\.([a-z0-9]+)$/i);
  const fileExt = (extMatch?.[1] ?? 'mp3').toLowerCase();
  const mimeType = inferMimeType(file, fileExt);

  const common = metadata?.common;
  const format = metadata?.format;

  let coverBlob: Blob | null = null;
  let coverMimeType: string | null = null;
  let coverHash: string | null = null;
  let coverPreviewUrl: string | null = null;

  const pic = common?.picture?.[0];
  if (pic && pic.data?.length) {
    const picMime =
      pic.format === 'image/png' || pic.format === 'image/webp' ? pic.format : 'image/jpeg';
    const picBytes = new Uint8Array(pic.data);
    coverBlob = new Blob([picBytes], { type: picMime });
    coverMimeType = picMime;
    coverHash = await sha256Hex(picBytes.buffer);
    coverPreviewUrl = URL.createObjectURL(coverBlob);
  }

  return {
    id: crypto.randomUUID(),
    file,
    title: common?.title?.trim() || cleanTitleFromFilename(file.name),
    artist: common?.artist?.trim() || 'Unknown Artist',
    album: common?.album?.trim() || 'Unknown Album',
    albumArtist: common?.albumartist?.trim() || null,
    trackNumber: common?.track?.no ?? null,
    discNumber: common?.disk?.no ?? null,
    year: common?.year ?? null,
    durationSec: format?.duration ?? 0,
    mimeType,
    fileExt,
    sizeBytes: file.size,
    sha256,
    coverBlob,
    coverMimeType,
    coverHash,
    coverPreviewUrl,
  };
}
