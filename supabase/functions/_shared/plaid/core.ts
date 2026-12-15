/** Pure Plaid helpers shared by the bank-feed functions (no network, no secrets). */
export type PlaidTransaction = {
  transaction_id: string; account_id: string; amount: number; date: string;
  name?: string | null; merchant_name?: string | null; pending?: boolean;
  personal_finance_category?: { primary?: string | null; detailed?: string | null } | null;
};
export type PlaidAccount = {
  account_id: string; name: string; official_name?: string | null; mask?: string | null;
  type?: string | null; subtype?: string | null;
  balances?: { current?: number | null; available?: number | null; iso_currency_code?: string | null } | null;
};

/** The bank feed is exclusive to MEC HYDRO (US). */
export function isBankSyncCompany(name: string | null | undefined): boolean {
  return !!name?.trim().toUpperCase().includes('MEC HYDRO');
}

export function plaidBaseUrl(env: string | null | undefined): string {
  const value = (env || '').trim().toLowerCase();
  if (value === 'sandbox' || value === 'production') return `https://${value}.plaid.com`;
  throw new Error('PLAID_ENV must be sandbox or production');
}

/** Plaid reports money leaving the account as a positive amount. */
export function transactionRow(tx: PlaidTransaction, empresaId: string, accountId: string) {
  const amount = Number(tx.amount) || 0;
  const description = (tx.name || tx.merchant_name || 'Bank transaction').trim().slice(0, 300);
  return {
    empresa_id: empresaId,
    account_id: accountId,
    plaid_transaction_id: tx.transaction_id,
    data: tx.date,
    descricao: description,
    merchant_name: tx.merchant_name?.trim().slice(0, 200) || null,
    valor: Math.round(Math.abs(amount) * 100) / 100,
    tipo: amount >= 0 ? 'saida' : 'entrada',
    pending: !!tx.pending,
    plaid_categoria: tx.personal_finance_category?.primary || null,
    plaid_categoria_detalhe: tx.personal_finance_category?.detailed || null,
    removed_at: null,
  };
}

export function accountRow(account: PlaidAccount, empresaId: string, itemId: string, now: string) {
  return {
    empresa_id: empresaId,
    item_id: itemId,
    plaid_account_id: account.account_id,
    name: (account.name || 'Account').slice(0, 120),
    official_name: account.official_name?.slice(0, 200) || null,
    mask: account.mask?.slice(0, 8) || null,
    type: account.type || null,
    subtype: account.subtype || null,
    current_balance: account.balances?.current ?? null,
    available_balance: account.balances?.available ?? null,
    iso_currency: account.balances?.iso_currency_code || null,
    balance_updated_at: now,
  };
}

/** Stable key for "the same merchant": store numbers, dates and punctuation are noise. */
export function merchantKey(merchant: string | null | undefined, description: string | null | undefined): string {
  return (merchant || description || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[#*]?\d+/g, ' ')
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type Learned = { categoria_id: string | null; fornecedor: string | null };
export type Suggestion = { categoria_sugerida_id: string | null; fornecedor_sugerido: string | null; sugestao_origem: 'history' | 'supplier' | null };

/** Earlier approvals for the same merchant win; otherwise a saved supplier whose name appears in the description. */
export function ruleSuggestion(
  tx: { merchant_name: string | null; descricao: string },
  history: Map<string, Learned>,
  suppliers: string[],
  validCategories: Set<string>,
): Suggestion {
  const key = merchantKey(tx.merchant_name, tx.descricao);
  const learned = key ? history.get(key) : undefined;
  const supplier = suppliers.find(name => {
    const supplierKey = merchantKey(name, null);
    return supplierKey.length >= 4 && key.length >= 4 && (key.includes(supplierKey) || supplierKey.includes(key));
  }) || null;
  if (learned && learned.categoria_id && validCategories.has(learned.categoria_id)) {
    return { categoria_sugerida_id: learned.categoria_id, fornecedor_sugerido: learned.fornecedor || supplier, sugestao_origem: 'history' };
  }
  if (supplier || learned?.fornecedor) return { categoria_sugerida_id: null, fornecedor_sugerido: learned?.fornecedor || supplier, sugestao_origem: 'supplier' };
  return { categoria_sugerida_id: null, fornecedor_sugerido: null, sugestao_origem: null };
}

/** Newest approval per merchant first. */
export function buildHistory(rows: { merchant_name: string | null; descricao: string; categoria_id: string | null; fornecedor: string | null }[]): Map<string, Learned> {
  const map = new Map<string, Learned>();
  for (const row of rows) {
    const key = merchantKey(row.merchant_name, row.descricao);
    if (key && !map.has(key)) map.set(key, { categoria_id: row.categoria_id, fornecedor: row.fornecedor });
  }
  return map;
}

/** A bank linked twice would import every purchase twice. */
export function isSameBankLink(existing: { mask: string | null; name: string }[], incoming: { mask?: string | null; name: string }[]): boolean {
  const keys = new Set(existing.filter(a => a.mask).map(a => `${a.mask}|${a.name.toLowerCase()}`));
  return incoming.some(a => a.mask && keys.has(`${a.mask}|${a.name.toLowerCase()}`));
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
