import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { accountRow, transactionRow, type PlaidAccount, type PlaidTransaction } from './core.ts';
import { plaidPost, PlaidError } from './client.ts';
import { decryptToken } from './crypto.ts';
import { categorizePending } from './categorize.ts';

export type ItemRef = { id: string; empresa_id: string };
type SyncPage = { added: PlaidTransaction[]; modified: PlaidTransaction[]; removed: { transaction_id: string }[]; accounts?: PlaidAccount[]; next_cursor: string; has_more: boolean };

const chunk = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** Saves names, last four digits and balances without touching the chosen system account. */
export async function saveAccounts(admin: SupabaseClient, item: ItemRef, accounts: PlaidAccount[]): Promise<Map<string, string>> {
  if (accounts.length) {
    const now = new Date().toISOString();
    const { error } = await admin.from('plaid_accounts').upsert(accounts.map(a => accountRow(a, item.empresa_id, item.id, now)), { onConflict: 'plaid_account_id' });
    if (error) throw new Error('Could not save bank accounts');
  }
  const { data } = await admin.from('plaid_accounts').select('id, plaid_account_id').eq('item_id', item.id);
  return new Map((data || []).map(a => [a.plaid_account_id, a.id]));
}

/** Pulls every change since the saved cursor; safe to run twice because rows are keyed by Plaid's transaction id. */
export async function syncItem(admin: SupabaseClient, item: ItemRef): Promise<{ added: number; modified: number; removed: number }> {
  const { data: secret } = await admin.from('plaid_item_secrets').select('access_token_enc, sync_cursor').eq('item_id', item.id).maybeSingle();
  if (!secret) throw new Error('Bank connection is incomplete');
  const accessToken = await decryptToken(secret.access_token_enc);
  let added: PlaidTransaction[] = [], modified: PlaidTransaction[] = [], removed: { transaction_id: string }[] = [], accounts: PlaidAccount[] = [];
  let cursor: string | undefined;
  try {
    for (let attempt = 0; ; attempt++) {
      added = []; modified = []; removed = [];
      cursor = secret.sync_cursor || undefined;
      try {
        for (let more = true; more;) {
          const page = await plaidPost<SyncPage>('/transactions/sync', { access_token: accessToken, cursor, count: 500 });
          added.push(...page.added); modified.push(...page.modified); removed.push(...page.removed);
          if (page.accounts?.length) accounts = page.accounts;
          cursor = page.next_cursor; more = page.has_more;
        }
        break;
      } catch (error) {
        // Plaid asks to restart from the original cursor when data changes mid-pagination.
        if (error instanceof PlaidError && error.code === 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION' && attempt < 2) continue;
        throw error;
      }
    }
  } catch (error) {
    if (error instanceof PlaidError) {
      const loginRequired = ['ITEM_LOGIN_REQUIRED', 'PENDING_EXPIRATION', 'PENDING_DISCONNECT'].includes(error.code);
      await admin.from('plaid_items').update({ status: loginRequired ? 'login_required' : 'error', error_code: error.code }).eq('id', item.id);
    }
    throw error;
  }

  const accountIds = await saveAccounts(admin, item, accounts);
  const rows = [...added, ...modified].flatMap(tx => {
    const accountId = accountIds.get(tx.account_id);
    return accountId ? [transactionRow(tx, item.empresa_id, accountId)] : [];
  });
  for (const part of chunk(rows, 500)) {
    const { error } = await admin.from('plaid_transactions').upsert(part, { onConflict: 'plaid_transaction_id' });
    if (error) throw new Error('Could not save bank transactions');
  }
  const ownAccounts = [...accountIds.values()];
  for (const part of chunk(removed.map(r => r.transaction_id), 200)) {
    if (!ownAccounts.length) break;
    // A posted purchase replaces its pending version; approved entries are kept and only flagged.
    await admin.from('plaid_transactions').delete().in('plaid_transaction_id', part).in('account_id', ownAccounts).neq('status', 'approved');
    await admin.from('plaid_transactions').update({ removed_at: new Date().toISOString() }).in('plaid_transaction_id', part).in('account_id', ownAccounts).eq('status', 'approved');
  }
  await admin.from('plaid_item_secrets').update({ sync_cursor: cursor ?? null }).eq('item_id', item.id);
  await admin.from('plaid_items').update({ status: 'active', error_code: null, last_synced_at: new Date().toISOString() }).eq('id', item.id);
  try { await categorizePending(admin, item.empresa_id); } catch (error) { console.error('bank feed categorization failed', error instanceof Error ? error.name : 'error'); }
  return { added: added.length, modified: modified.length, removed: removed.length };
}
