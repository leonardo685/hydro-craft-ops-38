import { quoteCardValues } from './quote-card-values';
import { expectedPaymentDate } from './delivery-billing';

export interface OpenInvoiceQuote {
  id: string; numero: string; status: string | null; cliente_id?: string | null; cliente_nome?: string | null;
  numero_pedido?: string | null; assunto_proposta?: string | null; condicao_pagamento?: string | null;
  data_aprovacao?: string | null; updated_at?: string | null; created_at?: string | null;
  data_entrega?: string | null; delivery_date?: string | null;
  valor?: number | string | null; desconto_percentual?: number | string | null;
  urgency_fee_enabled?: boolean | null; urgency_fee_percentual?: number | string | null; tax_exempt?: boolean | null;
}
export interface InvoiceEntry { descricao: string | null; data_esperada: string | null; data_realizada?: string | null; pago: boolean | null }
export interface OpenInvoice { id: string; numero: string; po: string | null; subject: string | null; invoiceDate: string; deliveryDate: string | null; dueDate: string; total: number; salesTax: number; daysOverdue: number; overdue: boolean }

const prefix = (numero: string) => `Invoice ${String(numero).replace('/', '-')} - `;

/** Open invoices = finalized quotes for the customer whose invoice entry is not marked paid, matching the Commercial "To Be Received" card. */
export function openInvoicesFor(quotes: OpenInvoiceQuote[], entries: InvoiceEntry[], customer: { id: string; nome: string }, companyName: string | null | undefined, today = new Date().toISOString().slice(0, 10)): OpenInvoice[] {
  const name = customer.nome.trim().toLowerCase();
  return quotes
    .filter(q => q.status === 'finalizado' && (q.cliente_id ? q.cliente_id === customer.id : (q.cliente_nome || '').trim().toLowerCase() === name))
    .map(q => ({ q, entry: entries.find(e => String(e.descricao || '').startsWith(prefix(q.numero))) }))
    .filter(({ entry }) => !entry?.pago)
    .map(({ q, entry }) => {
      const v = quoteCardValues(q, companyName);
      const invoiceDate = (q.data_aprovacao || q.updated_at || q.created_at || today).slice(0, 10);
      const dueDate = entry?.data_esperada?.slice(0, 10) || expectedPaymentDate(invoiceDate, q.condicao_pagamento);
      const daysOverdue = Math.max(0, Math.round((Date.parse(today) - Date.parse(dueDate)) / 86400000));
      return { id: q.id, numero: q.numero, po: q.numero_pedido || null, subject: q.assunto_proposta || null, invoiceDate, deliveryDate: q.data_entrega?.slice(0, 10) || q.delivery_date?.slice(0, 10) || null, dueDate, total: Math.round((v.value + v.salesTax) * 100) / 100, salesTax: v.salesTax, daysOverdue, overdue: daysOverdue > 0 };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
