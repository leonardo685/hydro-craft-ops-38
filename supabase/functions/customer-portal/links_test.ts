import { assertEquals, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { signLinkToken, verifyLinkToken, safeOrigin, loginAlertRecipient, DEFAULT_ORIGIN } from './links.ts';

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';

Deno.test('each customer link is personal and cannot be altered to reach another customer', async () => {
  const a = await signLinkToken(A, 'key'), b = await signLinkToken(B, 'key');
  assertNotEquals(a, b);
  assertEquals(await verifyLinkToken(a, 'key'), A);
  assertEquals(await verifyLinkToken(`${B}.${a.split('.')[1]}`, 'key'), null);
  assertEquals(await verifyLinkToken(a, 'other-key'), null);
  assertEquals(await verifyLinkToken(A, 'key'), null);
  assertEquals(await verifyLinkToken('', 'key'), null);
});

Deno.test('emailed links never point outside the app', () => {
  assertEquals(safeOrigin('https://evil.example.com'), DEFAULT_ORIGIN);
  assertEquals(safeOrigin('not a url'), DEFAULT_ORIGIN);
  assertEquals(safeOrigin('http://localhost:8080/customers/1'), 'http://localhost:8080');
});

Deno.test('login alerts go to the chosen address, else the company email', () => {
  assertEquals(loginAlertRecipient({ email: 'support@mechydro.com', configuracoes: { customer_portal_notify_email: 'Bruno.Forte@mechydro.com' } }), 'bruno.forte@mechydro.com');
  assertEquals(loginAlertRecipient({ email: 'support@mechydro.com', configuracoes: {} }), 'support@mechydro.com');
  assertEquals(loginAlertRecipient({ email: null, configuracoes: null }), null);
});
