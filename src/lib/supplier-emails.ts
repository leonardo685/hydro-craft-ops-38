export type SupplierContact = { email?: string | null; email_cotacao?: string | null; emails_adicionais?: string[] | null };
export function supplierEmails(supplier: SupplierContact): string[] {
  return [...new Set([supplier.email_cotacao, supplier.email, ...(supplier.emails_adicionais || [])]
    .filter((email): email is string => !!email).map(email => email.trim().toLowerCase())
    .filter(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))];
}
