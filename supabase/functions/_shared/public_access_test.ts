import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { followKey, validFollowKey } from './follow-key.ts';
import { customerContacts, unsavedRecipients } from './contacts.ts';

Deno.test('follow-up pages open only with the key of that company and order', async () => {
  const key = await followKey('company', 'MH-044-26', 'secret');
  assertEquals(key.length, 22);
  assertEquals(await validFollowKey(key, 'company', 'MH-044-26', 'secret'), true);
  assertEquals(await validFollowKey(key, 'company', 'MH-045-26', 'secret'), false);
  assertEquals(await validFollowKey(key, 'other-company', 'MH-044-26', 'secret'), false);
  assertEquals(await validFollowKey(key, 'company', 'MH-044-26', 'other-secret'), false);
  assertEquals(await validFollowKey(null, 'company', 'MH-044-26', 'secret'), false);
  assertEquals(await validFollowKey(key, null, 'MH-044-26', 'secret'), false);
});

Deno.test('customer emails go only to contacts saved on that customer in that company', async () => {
  const rows = [
    { id: 'c1', empresa_id: 'company', nome: 'Acme', email: 'Buyer@Acme.com', emails_adicionais: ['ap@acme.com'] },
    { id: 'c2', empresa_id: 'company', nome: 'Twin', email: 'a@twin.com', emails_adicionais: null },
    { id: 'c3', empresa_id: 'company', nome: 'Twin', email: 'b@twin.com', emails_adicionais: null },
    { id: 'c4', empresa_id: 'other', nome: 'Acme', email: 'spy@other.com', emails_adicionais: null },
  ];
  const db = { from: () => { const f: [string, unknown][] = []; const run = () => rows.filter((r: any) => f.every(([k, v]) => r[k] === v));
    const chain: any = { select: () => chain, eq: (k: string, v: unknown) => { f.push([k, v]); return chain; }, maybeSingle: async () => ({ data: run()[0] || null }), limit: async (n: number) => ({ data: run().slice(0, n) }) }; return chain; } };
  assertEquals(await customerContacts(db as any, 'company', 'c1'), ['buyer@acme.com', 'ap@acme.com']);
  assertEquals(await customerContacts(db as any, 'other', 'c1'), []);
  assertEquals(await customerContacts(db as any, 'company', null, 'Acme'), ['buyer@acme.com', 'ap@acme.com']);
  assertEquals(await customerContacts(db as any, 'company', null, 'Twin'), []); // ambiguous name: never guess
  assertEquals(unsavedRecipients(['BUYER@acme.com', 'stranger@evil.com'], ['buyer@acme.com']), ['stranger@evil.com']);
  assertEquals(unsavedRecipients(['ap@acme.com'], ['buyer@acme.com', 'ap@acme.com']), []);
});
