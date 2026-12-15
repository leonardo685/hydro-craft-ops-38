import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { isBankSyncCompany } from './core.ts';
import { plaidConfigured } from './client.ts';

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
}

/**
 * Verifies the signed-in user, their membership in the company and that the company has the bank feed.
 * `manage` additionally requires an owner, admin or manager: linking and unlinking a bank is not an operator action.
 */
export async function authorize(req: Request, empresaId: string, manage: boolean): Promise<{ admin: SupabaseClient; userId: string } | Response> {
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
  const admin = adminClient();
  const { data: auth, error } = await admin.auth.getUser(authorization.slice(7).trim());
  if (error || !auth.user) return json({ error: 'Unauthorized' }, 401);
  const { data: membership } = await admin.from('user_empresas').select('is_owner').eq('empresa_id', empresaId).eq('user_id', auth.user.id).maybeSingle();
  if (!membership) return json({ error: 'Forbidden' }, 403);
  const { data: company } = await admin.from('empresas').select('nome').eq('id', empresaId).maybeSingle();
  if (!isBankSyncCompany(company?.nome)) return json({ error: 'Bank connection is not available for this company' }, 403);
  if (manage && !membership.is_owner) {
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', auth.user.id);
    if (!(roles || []).some(r => r.role === 'admin' || r.role === 'gestor')) return json({ error: 'Only an administrator or manager can connect or disconnect a bank' }, 403);
  }
  if (!plaidConfigured()) return json({ error: 'Plaid credentials are not configured yet', code: 'PLAID_NOT_CONFIGURED' }, 503);
  return { admin, userId: auth.user.id };
}
