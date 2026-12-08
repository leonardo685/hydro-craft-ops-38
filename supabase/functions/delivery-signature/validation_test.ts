import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createSigningToken, hashSigningToken, normalizePhone, phonesMatch, validFullName } from './validation.ts';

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
