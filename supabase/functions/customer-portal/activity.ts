// Customer comments and quote approvals made from the customer dashboard.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { PortalAccount } from './media.ts';
import { esc } from './links.ts';

export type PortalComment = { id: string; body: string; author_email: string; created_at: string; from_staff?: boolean };

/** What the customer receives for one comment: a team member's email stays inside the company. */
export function portalComment(row: PortalComment & { ordem_servico_id?: string }): PortalComment {
  const { ordem_servico_id: _order, ...comment } = row;
  return comment.from_staff ? { ...comment, author_email: '' } : comment;
}

/** True when the job is one this customer of this company sees on the dashboard. */
export function onDashboard(accounts: PortalAccount[], companyId: string, orderId: string) {
  return accounts.some(a => a.company?.id === companyId && (a.orders || []).some(o => o.id === orderId));
}

/** Customers identify their work by the quote number; the internal order number never leaves the server. */
export function hideInternalNumbers(accounts: PortalAccount[]) {
  for (const account of accounts) for (const order of account.orders || []) order.numero_ordem = '';
  return accounts;
}

/** Adds each order's comments, limited to the report's own company, customer and orders. */
export async function attachComments(admin: SupabaseClient, accounts: PortalAccount[]) {
  for (const account of accounts) {
    const companyId = account.company?.id, customerId = (account.customer as { id?: string } | undefined)?.id;
    const ids = (account.orders || []).map(o => o.id).filter(Boolean);
    if (!companyId || !customerId || !ids.length) continue;
    for (let start = 0; start < ids.length; start += 50) {
      const { data, error } = await admin.from('customer_portal_comments').select('id,ordem_servico_id,body,author_email,created_at,from_staff')
        .eq('empresa_id', companyId).eq('cliente_id', customerId).in('ordem_servico_id', ids.slice(start, start + 50)).order('created_at').limit(1000);
      if (error) throw error;
      for (const row of data || []) {
        const order = account.orders.find(o => o.id === row.ordem_servico_id);
        if (!order) continue;
        ((order.comments ||= []) as PortalComment[]).push(portalComment(row as PortalComment));
      }
    }
  }
  return accounts;
}

export type Activity = { cliente_nome: string; equipamento?: string | null; quote_numero?: string | null; numero_pedido?: string | null; body?: string };

/** The email the company receives when a customer comments or approves a quote. */
export function activityEmail(kind: 'comment' | 'approval', info: Activity, email: string, en: boolean) {
  const quote = info.quote_numero || '—', row = (label: string, value: string) => `<strong>${esc(label)}:</strong> ${esc(value)}<br>`;
  const details = row(en ? 'Customer' : 'Cliente', info.cliente_nome) + row(en ? 'Quote' : 'Orçamento', quote)
    + row(en ? 'Equipment' : 'Equipamento', info.equipamento || '—') + row(en ? 'By' : 'Por', email);
  if (kind === 'approval') return {
    subject: en ? `Quote ${quote} approved by customer - ${info.cliente_nome}` : `Orçamento ${quote} aprovado pelo cliente - ${info.cliente_nome}`,
    html: `<h2>${en ? 'Quote approved on the customer dashboard' : 'Orçamento aprovado no dashboard do cliente'}</h2><p>${details}${row('P.O.', info.numero_pedido || '—')}</p><p>${en ? 'The quote is now in Approved in Commercial.' : 'O orçamento já está em Aprovados no Comercial.'}</p>`,
  };
  return {
    subject: en ? `New customer comment - ${info.cliente_nome} - Quote ${quote}` : `Novo comentário do cliente - ${info.cliente_nome} - Orçamento ${quote}`,
    html: `<h2>${en ? 'New comment on the customer dashboard' : 'Novo comentário no dashboard do cliente'}</h2><p>${details}</p><p style="white-space:pre-wrap;border-left:3px solid #d92b2b;padding:8px 12px;background:#f6f6f6">${esc(info.body || '')}</p>`,
  };
}
