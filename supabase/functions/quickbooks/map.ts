// Pure QuickBooks helpers: token sealing, OAuth state, and turning QuickBooks expenses into reconciliation lines.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const fromB64url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function aesKey(secret: string) {
  if (!secret || secret.length < 32) throw new Error('Missing encryption key');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(`quickbooks-seal:${secret}`)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
/** QuickBooks tokens are stored only sealed with a server-only key. */
export async function seal(value: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(value)));
  const out = new Uint8Array(12 + sealed.length); out.set(iv); out.set(sealed, 12);
  return b64url(out);
}
export async function unseal(value: string, secret: string) {
  const bytes = fromB64url(value);
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await aesKey(secret), bytes.slice(12)));
}

export type OAuthState = { empresa: string; user: string; origin: string; exp: number };
async function stateSignature(payload: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`quickbooks-state:${payload}`))));
}
/** The connect link carries who started it and for which company, signed so the return trip cannot be forged. */
export async function signState(state: OAuthState, secret: string) {
  if (!secret) throw new Error('Missing key');
  const payload = b64url(enc.encode(JSON.stringify(state)));
  return `${payload}.${await stateSignature(payload, secret)}`;
}
export async function verifyState(value: string | null, secret: string, now = Date.now()): Promise<OAuthState | null> {
  const [payload, sig, extra] = (value || '').split('.');
  if (!secret || !payload || !sig || extra !== undefined) return null;
  const expected = await stateSignature(payload, secret);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const state = JSON.parse(dec.decode(fromB64url(payload))) as OAuthState;
    return typeof state.empresa === 'string' && typeof state.user === 'string' && typeof state.origin === 'string' && Number(state.exp) > now ? state : null;
  } catch { return null; }
}

// deno-lint-ignore no-explicit-any
type Txn = Record<string, any>;
export type QuickBooksLine = { chave: string; data: string; descricao: string; valor: number; tipo: 'entrada' | 'saida'; fornecedor_cliente: string | null; categoria_origem: string | null; accountId: string | null; accountName: string | null };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
function mainCategory(lines: Txn[] | undefined) {
  const main = [...(lines || [])].sort((a, b) => Math.abs(Number(b.Amount) || 0) - Math.abs(Number(a.Amount) || 0))[0];
  return { name: clean(main?.AccountBasedExpenseLineDetail?.AccountRef?.name) || clean(main?.ItemBasedExpenseLineDetail?.ItemRef?.name) || null, memo: clean(main?.Description) };
}
function base(txn: Txn, kind: string): Pick<QuickBooksLine, 'chave' | 'data' | 'valor'> | null {
  const id = clean(String(txn.Id ?? '')), amount = Math.round(Number(txn.TotalAmt) * 100) / 100;
  if (!/^\d+$/.test(id) || !DAY.test(txn.TxnDate || '') || !(amount > 0)) return null;
  if (txn.CurrencyRef?.value && txn.CurrencyRef.value !== 'USD') return null;
  return { chave: `quickbooks|${kind}|${id}`, data: txn.TxnDate, valor: amount };
}
/** An expense, check or card charge. A card refund (Credit) comes in as money received. Dates and amounts are never guessed. */
export function purchaseLine(p: Txn): QuickBooksLine | null {
  const start = base(p, 'Purchase'); if (!start) return null;
  const vendor = clean(p.EntityRef?.name), { name, memo } = mainCategory(p.Line);
  const text = [vendor, clean(p.PrivateNote) || memo, clean(p.DocNumber) && `#${clean(p.DocNumber)}`].filter(Boolean).join(' — ');
  return { ...start, descricao: (text || `${clean(p.PaymentType) || 'QuickBooks'} expense`).slice(0, 300), tipo: p.Credit === true ? 'entrada' : 'saida', fornecedor_cliente: vendor || null, categoria_origem: name, accountId: clean(p.AccountRef?.value) || null, accountName: clean(p.AccountRef?.name) || null };
}
/** A paid bill; its category comes from the bill it paid. */
export function billPaymentLine(bp: Txn, bills: Map<string, Txn>): QuickBooksLine | null {
  const start = base(bp, 'BillPayment'); if (!start) return null;
  const vendor = clean(bp.VendorRef?.name), account = bp.CheckPayment?.BankAccountRef || bp.CreditCardPayment?.CCAccountRef;
  const billId = billIds(bp)[0], bill = billId ? bills.get(billId) : undefined;
  const text = [vendor, 'Bill payment', clean(bill?.DocNumber) && `bill #${clean(bill?.DocNumber)}`].filter(Boolean).join(' — ');
  return { ...start, descricao: text.slice(0, 300), tipo: 'saida', fornecedor_cliente: vendor || null, categoria_origem: mainCategory(bill?.Line).name, accountId: clean(account?.value) || null, accountName: clean(account?.name) || null };
}
export const billIds = (bp: Txn): string[] => (bp.Line || []).flatMap((l: Txn) => (l.LinkedTxn || []).filter((t: Txn) => t.TxnType === 'Bill' && /^\d+$/.test(String(t.TxnId))).map((t: Txn) => String(t.TxnId)));

const IGNORED = new Set(['expense', 'expenses', 'other', 'fees', 'fee', 'services', 'service', 'general', 'and', 'the', 'for']);
const words = (text: string) => (text.split(':').pop() || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).map(w => w.replace(/s$/, '')).filter(w => w.length >= 4 && !IGNORED.has(w) && !IGNORED.has(w + 's'));
export const categoryKey = (tipo: string, name: string) => `${tipo}|${name.toLowerCase().replace(/\s+/g, ' ').trim()}`;
/** Suggested company category: first what the user chose before for that QuickBooks category, then one clear name match; otherwise none. */
export function suggestCategory(qboName: string | null, tipo: string, categories: { id: string; nome: string; classificacao: string }[], learned: Map<string, string>): string | null {
  if (!qboName) return null;
  const allowed = categories.filter(c => c.classificacao === tipo);
  const remembered = learned.get(categoryKey(tipo, qboName));
  if (remembered && allowed.some(c => c.id === remembered)) return remembered;
  const wanted = words(qboName); if (!wanted.length) return null;
  const scored = allowed.map(c => { const own = new Set(words(c.nome)); return { id: c.id, score: wanted.filter(w => own.has(w)).length }; }).filter(c => c.score > 0).sort((a, b) => b.score - a.score);
  return scored.length && (scored.length === 1 || scored[0].score > scored[1].score) ? scored[0].id : null;
}
const isCard = (name: string) => /credit|card/i.test(name);
/** The system account a QuickBooks payment account belongs to: same name, else the only account of the same kind, else QuickBooks' own name. */
export function systemAccount(account: { name: string | null; type?: string | null }, systemAccounts: string[]): string {
  const name = account.name || 'QuickBooks';
  const same = systemAccounts.find(a => a.toLowerCase() === name.toLowerCase()); if (same) return same;
  const kind = account.type === 'Credit Card' ? systemAccounts.filter(isCard) : account.type === 'Bank' ? systemAccounts.filter(a => !isCard(a)) : [];
  return kind.length === 1 ? kind[0] : name;
}
