import { supabase } from '@/integrations/supabase/client';

export type ExistingAccountResult =
  | { ok: true }
  | { ok: false; reason: 'wrong-password' | 'invite'; message?: string };

/** Supabase reports an email that already has an account either as an error or as a user without identities. */
export const emailAlreadyRegistered = (
  error: { message?: string } | null,
  user: { identities?: unknown[] | null } | null | undefined,
) => !!error?.message?.toLowerCase().includes('already registered') || (!error && !!user && user.identities?.length === 0);

/**
 * An email that already has an account (for example one created on the customer dashboard) joins the company
 * by proving its password; the invitation is then accepted for that signed-in account, never for a typed user id.
 */
export async function joinWithExistingAccount(email: string, password: string, token: string): Promise<ExistingAccountResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return { ok: false, reason: 'wrong-password' };
  const { data, error: inviteError } = await supabase.functions.invoke('aceitar-convite', { body: { token: token.trim() } });
  if (inviteError || data?.error) {
    await supabase.auth.signOut();
    return { ok: false, reason: 'invite', message: typeof data?.error === 'string' ? data.error : undefined };
  }
  return { ok: true };
}
