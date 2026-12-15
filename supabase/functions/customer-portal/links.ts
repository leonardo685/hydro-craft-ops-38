// Personalized dashboard links: `<link id>.<signature>`. Nothing secret is stored; the
// signature is derived from a server-only key, so replacing the link row revokes the old URL.
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function signature(id: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`customer-portal-link:${id}`))));
}

export async function signLinkToken(id: string, secret: string) {
  if (!secret || !UUID.test(id)) throw new Error('Invalid link');
  return `${id}.${await signature(id, secret)}`;
}

/** Returns the link id only when the signature matches. */
export async function verifyLinkToken(token: string, secret: string): Promise<string | null> {
  const [id, sig, extra] = (token || '').split('.');
  if (!secret || !id || !sig || extra !== undefined || !UUID.test(id)) return null;
  const expected = await signature(id, secret);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0 ? id : null;
}

export const DEFAULT_ORIGIN = 'https://fixzys.lovable.app';
const ALLOWED = new Set([
  DEFAULT_ORIGIN,
  'https://id-preview--7a0c5118-6b97-45f0-b513-de261244d57a.lovable.app',
  'https://7a0c5118-6b97-45f0-b513-de261244d57a.lovableproject.com',
  'http://localhost:8080',
]);
/** Emailed links only ever point at the app's own addresses, whatever the caller sends. */
export function safeOrigin(value: string | null | undefined, extra: string[] = []): string {
  try {
    const origin = new URL(value || '').origin;
    return ALLOWED.has(origin) || extra.includes(origin) ? origin : DEFAULT_ORIGIN;
  } catch { return DEFAULT_ORIGIN; }
}

export const isEnglishCompany = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, '').includes('MECHYDRO');
export const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

/** Where login alerts go: the company's chosen address, otherwise its registered email. */
export function loginAlertRecipient(company: { email?: string | null; configuracoes?: unknown }): string | null {
  const configured = (company.configuracoes as Record<string, unknown> | null)?.customer_portal_notify_email;
  const value = (typeof configured === 'string' && configured.trim()) || company.email?.trim() || '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value.toLowerCase() : null;
}

/** One-time email tokens: only the hash is stored. */
export function createMailToken() {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}
export async function hashMailToken(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value))), b => b.toString(16).padStart(2, '0')).join('');
}
