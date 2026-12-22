/** Company-specific workflow capabilities, independent of the selected language. */
export function hasFiscalBilling(companyName: string | null | undefined): boolean {
  return !companyName?.trim().toUpperCase().includes('MEC HYDRO');
}

/** The active company determines the interface language; users cannot override it. */
export function companyLanguage(companyName: string | null | undefined): 'en' | 'pt-BR' {
  return hasFiscalBilling(companyName) ? 'pt-BR' : 'en';
}

/** Only Brazilian documents print the linked service order number. */
export function showsOrderReference(companyName: string | null | undefined): boolean {
  return hasFiscalBilling(companyName);
}

/** US documents replace the customer tax ID with a prominent shipping order. */
export function usesShippingOrder(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** Brazilian documents keep the customer tax ID beside the entry invoice. */
export function showsClientTaxId(companyName: string | null | undefined): boolean {
  return hasFiscalBilling(companyName);
}

export function completionStatus(companyName: string | null | undefined, receiptId: number | null | undefined, quoteId: string | null | undefined): string {
  if (!hasFiscalBilling(companyName)) return 'finalizada';
  return receiptId ? 'aguardando_retorno' : quoteId ? 'finalizada' : 'faturado';
}
/** MEC HYDRO composes payment condition from a day count and a term type. */
export function usesStructuredPaymentTerms(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

export const PAYMENT_TERM_TYPES = ['NET', 'BUSINESS DAYS'] as const;
export type PaymentTermType = typeof PAYMENT_TERM_TYPES[number];

export function parsePaymentTerms(value: string | null | undefined): { days: number; type: PaymentTermType } {
  const text = (value || '').toUpperCase();
  const days = parseInt(text.match(/\d+/)?.[0] || '30', 10);
  const type: PaymentTermType = text.includes('BUSINESS') ? 'BUSINESS DAYS' : 'NET';
  return { days: Number.isFinite(days) ? days : 30, type };
}

export function formatPaymentTerms(days: number, type: PaymentTermType): string {
  return `${Math.max(0, days)} ${type}`;
}

/** Customer Follow Up (service updates by QR/email) is exclusive to MEC HYDRO (US). */
export function supportsFollowUp(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** AI seal assistant (Hercules catalog) in service-order parts is exclusive to MEC HYDRO (US). */
export function supportsSealAssistant(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** Saved bank-statement lines awaiting reconciliation follow the US statement import, so Brazil's import stays unchanged. */
export function supportsStatementReconciliation(companyName: string | null | undefined): boolean {
  return companyLanguage(companyName) === 'en';
}

/** QuickBooks expense sync feeds the same reconciliation queue, so it follows the US statement flow only. */
export function supportsQuickBooks(companyName: string | null | undefined): boolean {
  return supportsStatementReconciliation(companyName);
}

/** AI review of incomes recorded twice follows the US statement reconciliation, whose bank matches it relies on. */
export function supportsIncomeReview(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** Asking which supplier quotes an order's parts on save, and emailing them, is a MEC HYDRO (US) workflow. */
export function supportsOrderSupplierRequest(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** All order-owned technical documents are shared with MEC HYDRO's customers. */
export function supportsCustomerDocuments(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** Delivery photo and signature recorded on a quote that has no service order are exclusive to MEC HYDRO (US). */
export function supportsQuoteDelivery(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}

/** Per-user permissions and price-free employee access, managed by the company owner, are a MEC HYDRO (US) workflow. */
export function supportsUserPermissions(companyName: string | null | undefined): boolean {
  return !hasFiscalBilling(companyName);
}
