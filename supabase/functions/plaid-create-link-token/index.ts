import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3.25.76';
import { authorize, json } from '../_shared/plaid/access.ts';
import { plaidPost, PlaidError } from '../_shared/plaid/client.ts';
import { decryptToken } from '../_shared/plaid/crypto.ts';

const Body = z.object({ empresa_id: z.string().uuid(), item_id: z.string().uuid().optional() }).strict();

/** Starts Plaid Link for a new bank, or re-authentication of an existing one when `item_id` is given. */
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const access = await authorize(req, parsed.data.empresa_id, true);
  if (access instanceof Response) return access;
  try {
    const request: Record<string, unknown> = {
      user: { client_user_id: access.userId },
      client_name: 'MEC HYDRO',
      country_codes: ['US'],
      language: 'en',
      webhook: `${Deno.env.get('SUPABASE_URL')}/functions/v1/plaid-webhook`,
    };
    if (parsed.data.item_id) {
      const { data: item } = await access.admin.from('plaid_items').select('id').eq('id', parsed.data.item_id).eq('empresa_id', parsed.data.empresa_id).maybeSingle();
      const { data: secret } = item ? await access.admin.from('plaid_item_secrets').select('access_token_enc').eq('item_id', item.id).maybeSingle() : { data: null };
      if (!secret) return json({ error: 'Bank connection not found' }, 404);
      request.access_token = await decryptToken(secret.access_token_enc);
    } else {
      request.products = ['transactions'];
      request.transactions = { days_requested: 90 };
    }
    const { link_token } = await plaidPost<{ link_token: string }>('/link/token/create', request);
    return json({ link_token });
  } catch (error) {
    console.error('plaid link token failed', error instanceof PlaidError ? error.code : 'error');
    return json({ error: 'Could not start the bank connection', code: error instanceof PlaidError ? error.code : undefined }, 502);
  }
});
