export function normalizePhone(value: string) {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits;
}

export function phonesMatch(left: string | null | undefined, right: string | null | undefined) {
  const a = normalizePhone(left || '');
  const b = normalizePhone(right || '');
  if (a.length < 10 || b.length < 10) return false;
  return a.slice(-10) === b.slice(-10);
}

export function validFullName(value: string | null | undefined) {
  const name = (value || '').trim();
  return name.length >= 5 && name.length <= 120 && /^\S+(?:\s+\S+)+$/.test(name);
}

export async function hashSigningToken(token: string) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createSigningToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** A storage link may never outlive the signing capability that granted it. */
export function signatureUrlLifetime(linkExpiresAt: string, now = Date.now()): number {
  const seconds = Math.min(600, Math.floor((Date.parse(linkExpiresAt) - now) / 1000));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}
