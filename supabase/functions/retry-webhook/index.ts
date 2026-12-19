import { z } from 'npm:zod@3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isMember, serviceClient, signedIn } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.object({ empresa_id: z.string().uuid() }).passthrough();

/** Resends a notification to the company's own saved webhook. The destination is never taken from the request. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', details: parsed.error.flatten().fieldErrors }, 400);
    const admin = serviceClient();
    if (!(await isMember(admin, session.user.id, parsed.data.empresa_id))) return json({ error: 'Forbidden' }, 403);

    const { data: empresa } = await admin.from('empresas').select('configuracoes').eq('id', parsed.data.empresa_id).maybeSingle();
    const saved = (empresa?.configuracoes as { webhook_url?: string } | null)?.webhook_url;
    let destination: URL | null = null;
    try { destination = saved ? new URL(saved) : null; } catch { destination = null; }
    if (!destination || destination.protocol !== 'https:') {
      return json({ success: false, error: 'Webhook não configurado para esta empresa' }, 400);
    }

    const payload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      if (key === 'empresa_id' || key === 'webhook_url') continue;
      payload[key] = value === null || value === undefined || value === '' ? '.' : value;
    }
    const response = await fetch(destination, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), redirect: 'manual' });
    if (!response.ok) return json({ success: false, error: `Webhook failed with status: ${response.status}` }, 502);
    await response.body?.cancel();
    return json({ success: true });
  } catch (error) {
    console.error('retry-webhook failed:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Could not resend the notification' }, 500);
  }
});
