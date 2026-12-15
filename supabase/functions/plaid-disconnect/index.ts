import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3.25.76';
import { authorize, json } from '../_shared/plaid/access.ts';
import { plaidPost, PlaidError } from '../_shared/plaid/client.ts';
import { decryptToken } from '../_shared/plaid/crypto.ts';

const Body = z.object({ empresa_id: z.string().uuid(), item_id: z.string().uuid() }).strict();

/** Unlinks a bank at Plaid and removes its feed; financial entries already approved stay in the ledger. */
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { empresa_id, item_id } = parsed.data;
  const access = await authorize(req, empresa_id, true);
  if (access instanceof Response) return access;
  const { data: item } = await access.admin.from('plaid_items').select('id').eq('id', item_id).eq('empresa_id', empresa_id).maybeSingle();
  if (!item) return json({ error: 'Bank connection not found' }, 404);
  const { data: secret } = await access.admin.from('plaid_item_secrets').select('access_token_enc').eq('item_id', item.id).maybeSingle();
  if (secret) {
    try { await plaidPost('/item/remove', { access_token: await decryptToken(secret.access_token_enc) }); }
    catch (error) {
      // Already gone at Plaid is fine; anything else must not leave a live, billed connection behind.
      if (!(error instanceof PlaidError && ['ITEM_NOT_FOUND', 'INVALID_ACCESS_TOKEN'].includes(error.code))) return json({ error: 'Could not disconnect the bank. Please try again.' }, 502);
    }
  }
  const { error } = await access.admin.from('plaid_items').delete().eq('id', item.id).eq('empresa_id', empresa_id);
  if (error) return json({ error: 'Could not remove the bank connection' }, 500);
  return json({ ok: true });
});
