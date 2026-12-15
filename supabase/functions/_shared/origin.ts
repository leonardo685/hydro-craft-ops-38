export const DEFAULT_ORIGIN = 'https://fixzys.lovable.app';
const ALLOWED = new Set([
  DEFAULT_ORIGIN,
  'https://id-preview--7a0c5118-6b97-45f0-b513-de261244d57a.lovable.app',
  'https://7a0c5118-6b97-45f0-b513-de261244d57a.lovableproject.com',
  'http://localhost:8080',
]);
/** Links and redirects only ever point at the app's own addresses, whatever the caller sends. */
export function safeOrigin(value: string | null | undefined, extra: string[] = []): string {
  try {
    const origin = new URL(value || '').origin;
    return ALLOWED.has(origin) || extra.includes(origin) ? origin : DEFAULT_ORIGIN;
  } catch { return DEFAULT_ORIGIN; }
}
