import { assertEquals, assertRejects, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildHistory, isBankSyncCompany, isSameBankLink, merchantKey, plaidBaseUrl, ruleSuggestion, sha256Hex, transactionRow } from './core.ts';
import { decryptToken, encryptToken } from './crypto.ts';
import { validWebhookClaims } from './webhook-verify.ts';

Deno.test('only MEC HYDRO has the bank feed', () => {
  assertEquals(isBankSyncCompany('Mec Hydro Hydraulics'), true);
  assertEquals(isBankSyncCompany('Mec Hidro'), false);
  assertEquals(isBankSyncCompany(null), false);
});

Deno.test('only sandbox and production are accepted as Plaid environments', () => {
  assertEquals(plaidBaseUrl('Production'), 'https://production.plaid.com');
  assertThrows(() => plaidBaseUrl('https://evil.example'));
  assertThrows(() => plaidBaseUrl(''));
});

Deno.test('money leaving the account is an expense, money arriving is a deposit', () => {
  const out = transactionRow({ transaction_id: 'a', account_id: 'x', amount: 84.129, date: '2026-12-10', name: 'HOME DEPOT #6543', merchant_name: 'Home Depot' }, 'emp', 'acc');
  assertEquals([out.tipo, out.valor, out.data, out.merchant_name], ['saida', 84.13, '2026-12-10', 'Home Depot']);
  const income = transactionRow({ transaction_id: 'b', account_id: 'x', amount: -1500, date: '2026-12-11', name: 'ACH DEPOSIT' }, 'emp', 'acc');
  assertEquals([income.tipo, income.valor], ['entrada', 1500]);
});

Deno.test('the same merchant is recognized across store numbers', () => {
  assertEquals(merchantKey(null, 'HOME DEPOT #6543 HOUSTON TX'), merchantKey(null, 'Home Depot #0112 Houston TX'));
});

Deno.test('an earlier approval pre-selects the same category and supplier', () => {
  const history = buildHistory([
    { merchant_name: 'Fastenal', descricao: 'FASTENAL 0123', categoria_id: 'cat-new', fornecedor: 'Fastenal Co' },
    { merchant_name: 'Fastenal', descricao: 'FASTENAL 0456', categoria_id: 'cat-old', fornecedor: null },
  ]);
  const hit = ruleSuggestion({ merchant_name: 'Fastenal', descricao: 'FASTENAL 0999' }, history, [], new Set(['cat-new']));
  assertEquals(hit, { categoria_sugerida_id: 'cat-new', fornecedor_sugerido: 'Fastenal Co', sugestao_origem: 'history' });
  // A category that no longer exists in the company is never suggested.
  const stale = ruleSuggestion({ merchant_name: 'Fastenal', descricao: 'FASTENAL 0999' }, history, [], new Set());
  assertEquals(stale.categoria_sugerida_id, null);
});

Deno.test('a saved supplier named in the description is pre-selected', () => {
  const hit = ruleSuggestion({ merchant_name: null, descricao: 'HERCULES SEALING PRODUCTS 8834' }, new Map(), ['Hercules Sealing Products'], new Set());
  assertEquals([hit.fornecedor_sugerido, hit.sugestao_origem, hit.categoria_sugerida_id], ['Hercules Sealing Products', 'supplier', null]);
  const miss = ruleSuggestion({ merchant_name: 'Shell', descricao: 'SHELL OIL 123' }, new Map(), ['Hercules Sealing Products'], new Set());
  assertEquals(miss.sugestao_origem, null);
});

Deno.test('linking the same bank account twice is detected', () => {
  assertEquals(isSameBankLink([{ mask: '1234', name: 'Business Checking' }], [{ mask: '1234', name: 'business checking' }]), true);
  assertEquals(isSameBankLink([{ mask: '1234', name: 'Business Checking' }], [{ mask: '9876', name: 'Business Checking' }]), false);
});

Deno.test('bank tokens are stored encrypted and only the right key reads them', async () => {
  const key = 'k'.repeat(64);
  const stored = await encryptToken('access-sandbox-123', key);
  assertEquals(stored.includes('access-sandbox-123'), false);
  assertEquals(await decryptToken(stored, key), 'access-sandbox-123');
  await assertRejects(() => decryptToken(stored, 'z'.repeat(64)));
  await assertRejects(() => encryptToken('x', 'short'));
});

Deno.test('a webhook is accepted only when fresh and its body matches the signed hash', async () => {
  const body = '{"webhook_code":"SYNC_UPDATES_AVAILABLE"}';
  const hash = await sha256Hex(body);
  assertEquals(await validWebhookClaims({ iat: 1000, request_body_sha256: hash }, body, 1100), true);
  assertEquals(await validWebhookClaims({ iat: 1000, request_body_sha256: hash }, body + ' ', 1100), false);
  assertEquals(await validWebhookClaims({ iat: 1000, request_body_sha256: hash }, body, 1400), false);
  assertEquals(await validWebhookClaims({ request_body_sha256: hash }, body, 1100), false);
});
