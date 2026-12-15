import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3.25.76';
import { authorize, json } from '../_shared/plaid/access.ts';
import { PlaidError } from '../_shared/plaid/client.ts';
import { syncItem } from '../_shared/plaid/sync.ts';
import { categorizePending } from '../_shared/plaid/categorize.ts';

const Body = z.object({ empresa_id: z.string().uuid() }).strict();

/** "Sync now": pulls new transactions for every connected bank of the company. */
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const access = await authorize(req, parsed.data.empresa_id, false);
  if (access instanceof Response) return access;
  const { data: items } = await access.admin.from('plaid_items').select('id, empresa_id, institution_name').eq('empresa_id', parsed.data.empresa_id);
  let added = 0;
  const failed: { institution: string | null; code: string }[] = [];
  for (const item of items || []) {
    try { added += (await syncItem(access.admin, item)).added; }
    catch (error) {
      const code = error instanceof PlaidError ? error.code : 'SYNC_FAILED';
      console.error('plaid sync failed', code);
      failed.push({ institution: item.institution_name, code });
    }
  }
  if (!(items || []).length) await categorizePending(access.admin, parsed.data.empresa_id).catch(() => 0);
  return json({ banks: (items || []).length, added, failed });
});
