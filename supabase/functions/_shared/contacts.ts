import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

type Customer = { email?: string | null; emails_adicionais?: string[] | null };
const clean = (list: (string | null | undefined)[]) => [...new Set(list.filter((v): v is string => !!v).map((v) => v.trim().toLowerCase()).filter(Boolean))];

/**
 * Emails saved on the customer's own record in this company. Customer emails are only ever sent to these,
 * so a request can never pick an outside recipient. Falls back to the customer name only when it is unique.
 */
export async function customerContacts(db: SupabaseClient, empresaId: string, clienteId?: string | null, clienteNome?: string | null): Promise<string[]> {
  let customer: Customer | null = null;
  if (clienteId) {
    customer = (await db.from('clientes').select('email, emails_adicionais').eq('empresa_id', empresaId).eq('id', clienteId).maybeSingle()).data;
  } else if (clienteNome?.trim()) {
    const rows = (await db.from('clientes').select('email, emails_adicionais').eq('empresa_id', empresaId).eq('nome', clienteNome).limit(2)).data || [];
    if (rows.length === 1) customer = rows[0];
  }
  return customer ? clean([customer.email, ...(customer.emails_adicionais || [])]) : [];
}

/** The requested addresses that are not saved contacts (compared case-insensitively). */
export const unsavedRecipients = (requested: string[], saved: string[]) => {
  const known = new Set(clean(saved));
  return clean(requested).filter((e) => !known.has(e));
};
