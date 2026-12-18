import { hasFiscalBilling } from './company-features';

export interface DeliveryOrder {
  id: string;
  empresa_id: string | null;
  orcamento_id: string | null;
  numero_ordem: string;
  status: string;
  documento_entrega_url: string | null;
  assinatura_entrega_path?: string | null;
  data_assinatura_entrega?: string | null;
}

export function invoiceDeliveryPhotos(
  orders: DeliveryOrder[],
  quote: { id?: string; orcamento_id?: string; ordem_servico_id?: string; ordem_referencia?: string },
  company: { id: string; nome: string },
) {
  const linked = invoiceDeliveryOrders(orders, quote, company);
  const seen = new Set<string>();
  return linked.filter(order => order.documento_entrega_url)
    .flatMap(order => {
      const url = order.documento_entrega_url;
      if (!url || seen.has(url)) return [];
      seen.add(url);
      return [{ arquivo_url: url, legenda: order.numero_ordem }];
    });
}

/** Company- and quote-scoped delivery records, before applying photo/signature readiness rules. */
export function invoiceDeliveryRecords(
  orders: DeliveryOrder[],
  quote: { id?: string; orcamento_id?: string; ordem_servico_id?: string; ordem_referencia?: string },
  company: { id: string; nome: string },
) {
  if (hasFiscalBilling(company.nome)) return [];
  const quoteId = quote.orcamento_id || quote.id;
  if (!quoteId) return [];
  const scoped = orders.filter(order => order.empresa_id === company.id);
  let linked = scoped.filter(order => order.orcamento_id === quoteId ||
    (order.id === quote.ordem_servico_id && !order.orcamento_id));
  if (!linked.length && quote.ordem_referencia) {
    const references = scoped.filter(order => order.numero_ordem === quote.ordem_referencia && !order.orcamento_id);
    if (references.length === 1) linked = references;
  }
  return linked;
}

/** Delivery photos still require a finalized order. */
export function invoiceDeliveryOrders(
  orders: DeliveryOrder[],
  quote: { id?: string; orcamento_id?: string; ordem_servico_id?: string; ordem_referencia?: string },
  company: { id: string; nome: string },
) {
  return invoiceDeliveryRecords(orders, quote, company).filter(order => order.status === 'finalizada');
}

/** A saved remote or in-person signature joins its invoice immediately, even before finalization. */
export function invoiceSignedDeliveryOrders(
  orders: DeliveryOrder[],
  quote: { id?: string; orcamento_id?: string; ordem_servico_id?: string; ordem_referencia?: string },
  company: { id: string; nome: string },
) {
  return invoiceDeliveryRecords(orders, quote, company).filter(order => order.assinatura_entrega_path);
}

/** A delivery recorded on the quote itself (no service order), shaped like an order record for the invoice. */
export function quoteDeliveryRecord(
  quote: { id: string; empresa_id: string | null; numero: string; status: string; documento_entrega_url?: string | null; assinatura_entrega_path?: string | null; data_assinatura_entrega?: string | null },
  company: { id: string; nome: string },
): DeliveryOrder | null {
  if (hasFiscalBilling(company.nome) || quote.empresa_id !== company.id) return null;
  const path = quote.assinatura_entrega_path;
  const signature = path && path.startsWith(`${company.id}/${quote.id}/`) && !path.split('/').includes('..') ? path : null;
  if (!signature && !quote.documento_entrega_url) return null;
  return {
    id: quote.id,
    empresa_id: quote.empresa_id,
    orcamento_id: quote.id,
    numero_ordem: `Quote ${quote.numero}`,
    status: quote.status === 'finalizado' ? 'finalizada' : quote.status,
    documento_entrega_url: quote.documento_entrega_url || null,
    assinatura_entrega_path: signature,
    data_assinatura_entrega: signature ? quote.data_assinatura_entrega || null : null,
  };
}
