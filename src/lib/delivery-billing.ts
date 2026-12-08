import { parsePaymentTerms } from './company-features';

/** Expected payment date (YYYY-MM-DD) from delivery date and the quote's payment condition. NET = calendar days, BUSINESS DAYS = Mon–Fri. */
export function expectedPaymentDate(deliveryDate: string, paymentCondition: string | null | undefined): string {
  const [y, m, d] = deliveryDate.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (!paymentCondition?.trim()) return date.toISOString().slice(0, 10);
  const { days, type } = parsePaymentTerms(paymentCondition);
  if (type === 'BUSINESS DAYS') {
    let left = days;
    while (left > 0) {
      date.setUTCDate(date.getUTCDate() + 1);
      const wd = date.getUTCDay();
      if (wd !== 0 && wd !== 6) left--;
    }
  } else {
    date.setUTCDate(date.getUTCDate() + days);
  }
  return date.toISOString().slice(0, 10);
}

/** The invoice's own delivery date, with a fallback to linked orders sharing one date. */
export function invoiceDeliveryDate(quote: {
  data_entrega?: string | null;
  ordens_vinculadas?: Array<{ data_documento_entrega?: string | null }>;
}): string | null {
  if (quote.data_entrega) return quote.data_entrega.slice(0, 10);
  const dates = new Set(
    (quote.ordens_vinculadas || [])
      .map(order => order.data_documento_entrega?.slice(0, 10))
      .filter((date): date is string => Boolean(date)),
  );
  return dates.size === 1 ? Array.from(dates)[0] : null;
}

/** Registering delivery creates the invoice entry once; editing a finalized invoice never duplicates it. */
export function shouldCreateInvoiceFinancialEntry(status: string | null | undefined, hasExistingEntry: boolean): boolean {
  return status !== 'finalizado' && !hasExistingEntry;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Financial category chosen as the quote's Service Type (stored as "Tipo: <id> | ..."). */
export function quoteServiceCategoryId(observacoes: string | null | undefined): string | null {
  const id = observacoes?.split('|')[0]?.replace('Tipo:', '').trim();
  return id && UUID.test(id) ? id : null;
}
