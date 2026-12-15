/** Bank access tokens are stored encrypted (AES-GCM) with a server-only key. */
async function key(secret: string): Promise<CryptoKey> {
  if (!secret || secret.length < 32) throw new Error('Bank token encryption key is not configured');
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0));

export async function encryptToken(plain: string, secret = Deno.env.get('PLAID_TOKEN_ENCRYPTION_KEY') || ''): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(secret), new TextEncoder().encode(plain));
  return `v1.${b64(iv)}.${b64(new Uint8Array(data))}`;
}

export async function decryptToken(stored: string, secret = Deno.env.get('PLAID_TOKEN_ENCRYPTION_KEY') || ''): Promise<string> {
  const [version, iv, data] = stored.split('.');
  if (version !== 'v1' || !iv || !data) throw new Error('Unreadable bank token');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await key(secret), unb64(data));
  return new TextDecoder().decode(plain);
}
