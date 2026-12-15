import { decodeProtectedHeader, importJWK, jwtVerify, type JWK } from 'npm:jose@5.9.6';
import { plaidPost } from './client.ts';
import { sha256Hex, timingSafeEqual } from './core.ts';

const keys = new Map<string, JWK>();

/** Checks the claims Plaid signs: a fresh token whose body hash matches the request actually received. */
export async function validWebhookClaims(payload: { iat?: number; request_body_sha256?: unknown }, rawBody: string, nowSeconds: number): Promise<boolean> {
  if (typeof payload.iat !== 'number' || nowSeconds - payload.iat > 300 || payload.iat - nowSeconds > 60) return false;
  if (typeof payload.request_body_sha256 !== 'string') return false;
  return timingSafeEqual(await sha256Hex(rawBody), payload.request_body_sha256);
}

/** Plaid signs each webhook (ES256); the key is fetched from Plaid by id, so only Plaid can produce a valid call. */
export async function verifyPlaidWebhook(token: string | null, rawBody: string): Promise<boolean> {
  if (!token) return false;
  try {
    const header = decodeProtectedHeader(token);
    if (header.alg !== 'ES256' || !header.kid) return false;
    let jwk = keys.get(header.kid);
    if (!jwk) {
      const { key } = await plaidPost<{ key: JWK & { expired_at?: number | null } }>('/webhook_verification_key/get', { key_id: header.kid });
      if (!key || key.expired_at) return false;
      jwk = key; keys.set(header.kid, key);
    }
    const { payload } = await jwtVerify(token, await importJWK(jwk, 'ES256'), { algorithms: ['ES256'] });
    return await validWebhookClaims(payload, rawBody, Math.floor(Date.now() / 1000));
  } catch {
    return false;
  }
}
