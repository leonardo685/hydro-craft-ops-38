import { z } from 'npm:zod@3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { serviceClient, signedIn } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// The invitation's secret code is the only thing the caller chooses; company and role always come from the invitation.
const Body = z.object({ token: z.string().trim().min(16).max(200), user_id: z.string().uuid().optional() });
const NEW_ACCOUNT_WINDOW_MS = 15 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Dados incompletos', details: parsed.error.flatten().fieldErrors }, 400);
    const admin = serviceClient();

    const { data: convite } = await admin.from('convites_empresa')
      .select('id, empresa_id, role, email, expires_at, used, permissoes')
      .eq('token', parsed.data.token).eq('used', false).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (!convite) return json({ error: 'Convite inválido, expirado ou já utilizado' }, 400);

    // Who is accepting: the signed-in user, or (when sign-up still awaits email confirmation) the account just created with this invitation.
    const session = await signedIn(req);
    let userId = session?.user.id ?? null;
    let userEmail = session?.user.email ?? null;
    if (!userId) {
      // Open invitations (no email) rely on the secret code alone; the account must still be brand new and unlinked.
      if (!parsed.data.user_id) return json({ error: 'Unauthorized' }, 401);
      const { data: found } = await admin.auth.admin.getUserById(parsed.data.user_id);
      const candidate = found?.user;
      const fresh = candidate && Date.now() - Date.parse(candidate.created_at) < NEW_ACCOUNT_WINDOW_MS;
      if (!candidate || !fresh) return json({ error: 'Unauthorized' }, 401);
      const { data: memberships } = await admin.from('user_empresas').select('empresa_id').eq('user_id', candidate.id).limit(1);
      if (memberships?.length) return json({ error: 'Unauthorized' }, 401);
      userId = candidate.id;
      userEmail = candidate.email ?? null;
    }
    if (convite.email && convite.email.trim().toLowerCase() !== (userEmail || '').trim().toLowerCase()) {
      return json({ error: 'Este convite foi emitido para outro e-mail' }, 403);
    }

    // Claim the invitation first, so it can never be used twice.
    const { data: claimed } = await admin.from('convites_empresa')
      .update({ used: true, used_at: new Date().toISOString(), used_by: userId })
      .eq('id', convite.id).eq('used', false).select('id');
    if (!claimed?.length) return json({ error: 'Convite inválido ou já utilizado' }, 400);

    const release = () => admin.from('convites_empresa').update({ used: false, used_at: null, used_by: null }).eq('id', convite.id);
    const { error: vinculoError } = await admin.from('user_empresas')
      .upsert({ user_id: userId, empresa_id: convite.empresa_id, is_owner: false }, { onConflict: 'user_id,empresa_id', ignoreDuplicates: true });
    if (vinculoError) {
      console.error('Erro ao vincular usuário à empresa:', vinculoError.message);
      await release();
      return json({ error: 'Erro ao vincular usuário à empresa' }, 500);
    }
    const { error: roleError } = await admin.from('user_roles')
      .upsert({ user_id: userId, role: convite.role }, { onConflict: 'user_id,role', ignoreDuplicates: true });
    if (roleError) {
      console.error('Erro ao atribuir role:', roleError.message);
      await release();
      return json({ error: 'Erro ao atribuir role' }, 500);
    }
    // Starting permissions chosen by the company owner on the invitation; the caller never supplies them.
    const permissoes = convite.permissoes && typeof convite.permissoes === 'object' && !Array.isArray(convite.permissoes)
      ? Object.entries(convite.permissoes as Record<string, unknown>).filter(([, value]) => typeof value === 'boolean')
      : [];
    if (permissoes.length) {
      const { error: permissaoError } = await admin.from('user_permissions').upsert(
        permissoes.map(([menu_item, can_access]) => ({ empresa_id: convite.empresa_id, user_id: userId, menu_item, can_access })),
        { onConflict: 'empresa_id,user_id,menu_item' },
      );
      if (permissaoError) {
        // Without the restrictions the account would open with wider access than the owner chose, so it is not linked.
        console.error('Erro ao aplicar permissões do convite:', permissaoError.message);
        await admin.from('user_empresas').delete().eq('user_id', userId).eq('empresa_id', convite.empresa_id).eq('is_owner', false);
        await release();
        return json({ error: 'Erro ao aplicar permissões do convite' }, 500);
      }
    }
    return json({ success: true, message: 'Convite aceito com sucesso' });
  } catch (error) {
    console.error('Erro ao aceitar convite:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Erro interno' }, 500);
  }
});
