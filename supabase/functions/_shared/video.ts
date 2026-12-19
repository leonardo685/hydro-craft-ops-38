export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/webm', 'video/mpeg'];
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

/** True when the first bytes are a real video container (MP4/MOV, WebM/MKV, AVI or MPEG), whatever the declared type says. */
export function looksLikeVideo(b: Uint8Array): boolean {
  const at = (offset: number, text: string) => [...text].every((c, i) => b[offset + i] === c.charCodeAt(0));
  if (b.length < 12) return false;
  return at(4, 'ftyp')
    || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)
    || (at(0, 'RIFF') && at(8, 'AVI '))
    || (b[0] === 0 && b[1] === 0 && b[2] === 1 && (b[3] === 0xba || b[3] === 0xb3));
}

export function videoContentType(b: Uint8Array): string {
  if (b[0] === 0x1a) return 'video/webm';
  if (b[0] === 0x52) return 'video/x-msvideo';
  if (b[0] === 0 && b[4] !== 0x66) return 'video/mpeg';
  return String.fromCharCode(b[8], b[9], b[10], b[11]).startsWith('qt') ? 'video/quicktime' : 'video/mp4';
}

export const safeFileName = (name: string, fallback = 'video.mp4') => {
  const clean = (name || fallback).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9.]/g, '_').replace(/_+/g, '_').replace(/\.+/g, '.').toLowerCase().slice(-80);
  return /\.(mp4|mov|avi|webm|mpeg|mpg|m4v|mkv)$/.test(clean) ? clean : `${clean.replace(/\./g, '_') || 'video'}.mp4`;
};
