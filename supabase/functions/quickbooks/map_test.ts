import { assertEquals } from 'jsr:@std/assert@1';
import { billPaymentLine, categoryKey, purchaseLine, seal, signState, suggestCategory, systemAccount, unseal, verifyState } from './map.ts';
const KEY = 'k'.repeat(64);
const cats = [{ id: 'fuel', nome: 'Fuel & Vehicle', classificacao: 'saida' }, { id: 'bank', nome: 'Bank Fees & Interest', classificacao: 'saida' }, { id: 'prof', nome: 'Professional Services', classificacao: 'saida' }, { id: 'office', nome: 'Office Supplies', classificacao: 'saida' }, { id: 'parts', nome: 'Materials & Parts', classificacao: 'saida' }, { id: 'income', nome: 'Fuel rebates', classificacao: 'entrada' }];

Deno.test('tokens are sealed and only open with the same key', async () => {
  const sealed = await seal('refresh-token', KEY);
  assertEquals(sealed.includes('refresh-token'), false);
  assertEquals(await unseal(sealed, KEY), 'refresh-token');
  let failed = false; try { await unseal(sealed, 'x'.repeat(64)); } catch { failed = true; }
  assertEquals(failed, true);
});
Deno.test('connect state rejects tampering, another key and expiry', async () => {
  const state = { empresa: 'c1', user: 'u1', origin: 'https://fixzys.lovable.app', exp: 2000 };
  const token = await signState(state, KEY);
  assertEquals(await verifyState(token, KEY, 1000), state);
  assertEquals(await verifyState(token, KEY, 2001), null);
  assertEquals(await verifyState(token, 'other'.repeat(13), 1000), null);
  const forged = await signState({ ...state, empresa: 'c2' }, 'other'.repeat(13));
  assertEquals(await verifyState(`${forged.split('.')[0]}.${token.split('.')[1]}`, KEY, 1000), null);
  assertEquals(await verifyState(null, KEY, 1000), null);
});
Deno.test('a QuickBooks expense keeps its own date, amount, vendor, category and a stable key', () => {
  const p = { Id: '145', TxnDate: '2026-11-03', TotalAmt: 1234.56, PaymentType: 'CreditCard', AccountRef: { value: '41', name: 'Visa' }, EntityRef: { name: 'Home  Depot' }, PrivateNote: 'seals', Line: [{ Amount: 10, AccountBasedExpenseLineDetail: { AccountRef: { name: 'Meals' } } }, { Amount: 1224.56, AccountBasedExpenseLineDetail: { AccountRef: { name: 'Supplies & materials' } } }] };
  assertEquals(purchaseLine(p), { chave: 'quickbooks|Purchase|145', data: '2026-11-03', valor: 1234.56, descricao: 'Home Depot — seals', tipo: 'saida', fornecedor_cliente: 'Home Depot', categoria_origem: 'Supplies & materials', accountId: '41', accountName: 'Visa' });
  assertEquals(purchaseLine({ ...p, Credit: true })?.tipo, 'entrada');
});
Deno.test('expenses without a real date or amount, or in another currency, are skipped instead of guessed', () => {
  const ok = { Id: '1', TxnDate: '2026-11-03', TotalAmt: 5 };
  assertEquals(purchaseLine({ ...ok, TxnDate: '11/03/2026' }), null);
  assertEquals(purchaseLine({ ...ok, TotalAmt: 0 }), null);
  assertEquals(purchaseLine({ ...ok, Id: '' }), null);
  assertEquals(purchaseLine({ ...ok, CurrencyRef: { value: 'BRL' } }), null);
  assertEquals(purchaseLine(ok)?.descricao, 'QuickBooks expense');
});
Deno.test('a paid bill takes the category of the bill it paid', () => {
  const bp = { Id: '9', TxnDate: '2026-10-01', TotalAmt: 300, VendorRef: { name: 'Hercules' }, CheckPayment: { BankAccountRef: { value: '35', name: 'Checking' } }, Line: [{ LinkedTxn: [{ TxnId: '77', TxnType: 'Bill' }] }] };
  const bills = new Map([['77', { DocNumber: 'A-1', Line: [{ Amount: 300, AccountBasedExpenseLineDetail: { AccountRef: { name: 'Job materials' } } }] }]]);
  assertEquals(billPaymentLine(bp, bills), { chave: 'quickbooks|BillPayment|9', data: '2026-10-01', valor: 300, descricao: 'Hercules — Bill payment — bill #A-1', tipo: 'saida', fornecedor_cliente: 'Hercules', categoria_origem: 'Job materials', accountId: '35', accountName: 'Checking' });
});
Deno.test('category suggestion prefers the earlier choice, then one clear name match, never the wrong direction', () => {
  const none = new Map<string, string>();
  assertEquals(suggestCategory('Automobile:Fuel', 'saida', cats, none), 'fuel');
  assertEquals(suggestCategory('Bank charges', 'saida', cats, none), 'bank');
  assertEquals(suggestCategory('Legal & professional fees', 'saida', cats, none), 'prof');
  assertEquals(suggestCategory('Supplies & materials', 'saida', cats, none), null);
  assertEquals(suggestCategory('Uncategorized Expense', 'saida', cats, none), null);
  assertEquals(suggestCategory('Fuel', 'entrada', cats, none), 'income');
  assertEquals(suggestCategory(null, 'saida', cats, none), null);
  const learned = new Map([[categoryKey('saida', 'Supplies & Materials'), 'parts'], [categoryKey('saida', 'Fuel'), 'gone']]);
  assertEquals(suggestCategory('Supplies & materials', 'saida', cats, learned), 'parts');
  assertEquals(suggestCategory('Fuel', 'saida', cats, learned), 'fuel');
});
Deno.test('QuickBooks payment accounts map to the matching system account', () => {
  const system = ['Wells Fargo', 'Wells Fargo Credit Card'];
  assertEquals(systemAccount({ name: 'Business Card 1234', type: 'Credit Card' }, system), 'Wells Fargo Credit Card');
  assertEquals(systemAccount({ name: 'Checking', type: 'Bank' }, system), 'Wells Fargo');
  assertEquals(systemAccount({ name: 'wells fargo', type: 'Other Current Asset' }, system), 'Wells Fargo');
  assertEquals(systemAccount({ name: 'Petty Cash', type: 'Other Current Asset' }, system), 'Petty Cash');
  assertEquals(systemAccount({ name: 'Checking', type: 'Bank' }, ['A', 'B']), 'Checking');
});
