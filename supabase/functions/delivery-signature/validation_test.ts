import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createSigningToken, hashSigningToken, normalizePhone, phonesMatch, validFullName, signatureUrlLifetime } from './validation.ts';

Deno.test('US phone identification accepts formatting and country code', () => {
  assertEquals(normalizePhone('+1 (254) 733-2028'), '2547332028');
  assert(phonesMatch('+1 (254) 733-2028', '(254) 733-2028'));
  assert(!phonesMatch('(254) 733-2028', '(254) 733-2029'));
});

Deno.test('an unrecognized signer must provide first and last name', () => {
  assert(validFullName('John Doe'));
  assert(validFullName('Maria da Silva'));
  assert(!validFullName('John'));
  assert(!validFullName(''));
});

Deno.test('tokens are high entropy and only their hash is persisted', async () => {
  const token = createSigningToken();
  assert(token.length >= 40);
  assertEquals((await hashSigningToken(token)).length, 64);
  assert((await hashSigningToken(token)) !== token);
  assert(createSigningToken() !== token);
});

Deno.test('signature image links expire no later than the signing token', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  assertEquals(signatureUrlLifetime('2026-12-19T12:00:09.999Z', now), 9);
  assertEquals(signatureUrlLifetime('2026-12-19T12:30:00Z', now), 600);
  assertEquals(signatureUrlLifetime('2026-12-19T12:00:00Z', now), 0);
  assertEquals(signatureUrlLifetime('2026-12-19T11:59:00Z', now), 0);
  assertEquals(signatureUrlLifetime('invalid', now), 0);
});
