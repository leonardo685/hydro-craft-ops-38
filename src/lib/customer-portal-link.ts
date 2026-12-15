import { supabase } from '@/integrations/supabase/client';

export const PORTAL_PASSWORD_MIN = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validPortalEmail = (value: string) => EMAIL.test(value.trim());

/** Password rule for customer accounts: at least 8 characters, typed twice. */
export function portalPasswordError(password: string, confirmation: string, english = true): string | null {
  if (password.length < PORTAL_PASSWORD_MIN) return english ? `Use at least ${PORTAL_PASSWORD_MIN} characters.` : `Use pelo menos ${PORTAL_PASSWORD_MIN} caracteres.`;
  if (password !== confirmation) return english ? 'The passwords do not match.' : 'As senhas não conferem.';
  return null;
}

/** Saved contacts the dashboard link can be sent to: the customer's own emails, then emails that already have access. */
export function portalRecipients(customer: { email?: string | null; emails_adicionais?: string[] | null }, access: { email: string; ativo: boolean }[] = []): string[] {
  const all = [customer.email, ...(customer.emails_adicionais || []), ...access.filter(a => a.ativo).map(a => a.email)];
  return [...new Set(all.map(v => (v || '').trim().toLowerCase()).filter(validPortalEmail))];
}

/** Calls the customer portal service and returns its own error message instead of a generic one. */
export async function portalCall<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<{ data?: T; error?: string; status?: number }> {
  const { data, error } = await supabase.functions.invoke('customer-portal', { body });
  if (!error) return { data: data as T };
  const response = (error as { context?: Response }).context;
  let message = '';
  try { message = (await response?.json())?.error || ''; } catch { /* keep the generic message */ }
  return { error: message || 'Unable to complete the request. Please try again.', status: response?.status };
}
