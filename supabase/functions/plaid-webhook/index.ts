import { adminClient } from '../_shared/plaid/access.ts';
import { plaidConfigured } from '../_shared/plaid/client.ts';
import { syncItem } from '../_shared/plaid/sync.ts';
import { verifyPlaidWebhook } from '../_shared/plaid/webhook-verify.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;
const reply = (status: number) => new Response(JSON.stringify({ ok: status === 200 }), { status, headers: { 'Content-Type': 'application/json' } });

/** Called by Plaid only: every request must carry Plaid's signature over the exact body received. */
Deno.serve(async req => {
  if (req.method !== 'POST') return reply(405);
  if (!plaidConfigured()) return reply(503);
  const raw = await req.text();
  if (raw.length > 100_000 || !(await verifyPlaidWebhook(req.headers.get('plaid-verification'), raw))) return reply(401);
  let event: { webhook_type?: string; webhook_code?: string; item_id?: string; error?: { error_code?: string } | null };
  try { event = JSON.parse(raw); } catch { return reply(400); }
  if (!event.item_id) return reply(200);
  const admin = adminClient();
  const { data: item } = await admin.from('plaid_items').select('id, empresa_id').eq('plaid_item_id', event.item_id).maybeSingle();
  if (!item) return reply(200);

  if (event.webhook_type === 'TRANSACTIONS' && event.webhook_code === 'SYNC_UPDATES_AVAILABLE') {
    const work = syncItem(admin, item).catch(error => console.error('plaid webhook sync failed', error instanceof Error ? error.message : 'error'));
    // Plaid expects a fast answer; the import continues after the response.
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work); else await work;
  } else if (event.webhook_type === 'ITEM') {
    const code = event.webhook_code === 'ERROR' ? event.error?.error_code : event.webhook_code;
    if (code === 'ITEM_LOGIN_REQUIRED' || code === 'PENDING_EXPIRATION' || code === 'PENDING_DISCONNECT') {
      await admin.from('plaid_items').update({ status: 'login_required', error_code: code }).eq('id', item.id);
    } else if (code === 'USER_PERMISSION_REVOKED' || code === 'USER_ACCOUNT_REVOKED') {
      await admin.from('plaid_items').update({ status: 'error', error_code: code }).eq('id', item.id);
    } else if (code === 'LOGIN_REPAIRED') {
      await admin.from('plaid_items').update({ status: 'active', error_code: null }).eq('id', item.id);
    }
  }
  return reply(200);
});
