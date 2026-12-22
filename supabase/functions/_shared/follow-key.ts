// Follow Up pages are opened by customers without an account, so the link itself carries the proof:
// a signature of company + order number that only the server can produce. Order numbers alone are guessable.
const enc = new TextEncoder();

export async function followKey(empresaId: string, numeroOrdem: string, secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''): Promise<string> {
  if (!secret || !empresaId || !numeroOrdem) throw new Error('Follow Up key unavailable');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`follow-up:${empresaId}:${numeroOrdem}`)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '').slice(0, 22);
}

export async function validFollowKey(value: string | null | undefined, empresaId: string | null | undefined, numeroOrdem: string, secret?: string): Promise<boolean> {
  if (!value || !empresaId) return false;
  let expected: string;
  try { expected = await followKey(empresaId, numeroOrdem, secret); } catch { return false; }
  if (expected.length !== value.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ value.charCodeAt(i);
  return diff === 0;
}
