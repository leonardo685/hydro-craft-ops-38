import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3.25.76';
import { authorize, json } from '../_shared/plaid/access.ts';
import { plaidPost, PlaidError } from '../_shared/plaid/client.ts';
import { encryptToken } from '../_shared/plaid/crypto.ts';
import { isSameBankLink, type PlaidAccount } from '../_shared/plaid/core.ts';
import { saveAccounts, syncItem } from '../_shared/plaid/sync.ts';

const Body = z.object({ empresa_id: z.string().uuid(), public_token: z.string().min(10).max(500) }).strict();

/** Finishes Plaid Link: stores the encrypted bank token, the accounts and balances, then pulls the first transactions. */
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { empresa_id, public_token } = parsed.data;
  const access = await authorize(req, empresa_id, true);
  if (access instanceof Response) return access;
  const { admin, userId } = access;
  let accessToken = '';
  let savedItemId: string | null = null;
  try {
    const exchanged = await plaidPost<{ access_token: string; item_id: string }>('/item/public_token/exchange', { public_token });
    accessToken = exchanged.access_token;
    const { accounts, item } = await plaidPost<{ accounts: PlaidAccount[]; item: { institution_id?: string | null } }>('/accounts/get', { access_token: accessToken });
    let institutionName = 'Bank';
    if (item.institution_id) {
      try {
        const { institution } = await plaidPost<{ institution: { name: string } }>('/institutions/get_by_id', { institution_id: item.institution_id, country_codes: ['US'] });
        institutionName = institution.name.slice(0, 120);
      } catch { /* the name is cosmetic */ }
    }

    // The same bank linked twice would import every purchase twice.
    if (item.institution_id) {
      const { data: sameBank } = await admin.from('plaid_items').select('id').eq('empresa_id', empresa_id).eq('institution_id', item.institution_id);
      const ids = (sameBank || []).map(i => i.id);
      if (ids.length) {
        const { data: existing } = await admin.from('plaid_accounts').select('mask, name').in('item_id', ids);
        if (isSameBankLink(existing || [], accounts)) {
          await plaidPost('/item/remove', { access_token: accessToken }).catch(() => null);
          return json({ error: 'This bank account is already connected', code: 'ALREADY_LINKED' }, 409);
        }
      }
    }

    const { data: created, error: itemError } = await admin.from('plaid_items')
      .insert({ empresa_id, plaid_item_id: exchanged.item_id, institution_id: item.institution_id || null, institution_name: institutionName, created_by: userId })
      .select('id').single();
    if (itemError || !created) throw new Error('Could not save the bank connection');
    savedItemId = created.id;
    const { error: secretError } = await admin.from('plaid_item_secrets').insert({ item_id: created.id, access_token_enc: await encryptToken(accessToken) });
    if (secretError) throw new Error('Could not save the bank connection');
    const ref = { id: created.id, empresa_id };
    const accountIds = await saveAccounts(admin, ref, accounts);

    // Reuse a system bank account already registered under the bank's name for the main checking account.
    const [{ data: systemAccounts }, { data: linked }] = await Promise.all([
      admin.from('contas_bancarias').select('id, nome, banco').eq('empresa_id', empresa_id).eq('ativo', true),
      admin.from('plaid_accounts').select('conta_bancaria_id').eq('empresa_id', empresa_id).not('conta_bancaria_id', 'is', null),
    ]);
    const taken = new Set((linked || []).map(l => l.conta_bancaria_id));
    const bank = institutionName.trim().toLowerCase();
    const matches = (systemAccounts || []).filter(a => !taken.has(a.id) && [a.nome, a.banco].some(v => v?.trim().toLowerCase() === bank));
    const checking = accounts.filter(a => a.type === 'depository' && a.subtype === 'checking');
    if (matches.length === 1 && checking.length === 1) {
      await admin.from('plaid_accounts').update({ conta_bancaria_id: matches[0].id }).eq('id', accountIds.get(checking[0].account_id)!);
    }

    let imported = 0;
    try { imported = (await syncItem(admin, ref)).added; } catch { /* Plaid sends a webhook when the first transactions are ready */ }
    return json({ item_id: created.id, institution_name: institutionName, accounts: accounts.length, imported });
  } catch (error) {
    console.error('plaid exchange failed', error instanceof PlaidError ? error.code : error instanceof Error ? error.message : 'error');
    // Never leave a billed bank connection that the app cannot see.
    if (accessToken) await plaidPost('/item/remove', { access_token: accessToken }).catch(() => null);
    if (savedItemId) await admin.from('plaid_items').delete().eq('id', savedItemId);
    return json({ error: 'Could not connect this bank. Please try again.', code: error instanceof PlaidError ? error.code : undefined }, 502);
  }
});
