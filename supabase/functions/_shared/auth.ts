import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL') || '';

/** Service-role client; use it only after the caller has been verified. */
export const serviceClient = (): SupabaseClient => createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '', {
  auth: { autoRefreshToken: false, persistSession: false },
});

/** The signed-in caller, verified with Auth from the request's own token; null for anonymous or invalid callers. */
export async function signedIn(req: Request): Promise<{ user: User; client: SupabaseClient } | null> {
  const authorization = req.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const client = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY') || '', {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.getUser(authorization.slice(7));
  if (error || !data?.user) return null;
  return { user: data.user, client };
}

/** Companies the verified user belongs to. */
export async function companiesOf(admin: SupabaseClient, userId: string): Promise<string[]> {
  const { data } = await admin.from('user_empresas').select('empresa_id').eq('user_id', userId);
  return (data || []).map((row: { empresa_id: string }) => row.empresa_id);
}

export async function isMember(admin: SupabaseClient, userId: string, empresaId: string | null | undefined): Promise<boolean> {
  if (!empresaId) return false;
  const { data } = await admin.from('user_empresas').select('empresa_id').eq('user_id', userId).eq('empresa_id', empresaId).limit(1);
  return Boolean(data?.length);
}
