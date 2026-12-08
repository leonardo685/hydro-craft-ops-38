import { describe, it, expect } from 'vitest';
import { expectedPaymentDate, invoiceDeliveryDate, quoteServiceCategoryId, shouldCreateInvoiceFinancialEntry } from './delivery-billing';

describe('delivery billing', () => {
  it('30 NET = 30 calendar days after delivery', () => expect(expectedPaymentDate('2026-10-29', '30 NET')).toBe('2026-11-28'));
  it('5 BUSINESS DAYS skips weekends', () => expect(expectedPaymentDate('2026-10-29', '5 BUSINESS DAYS')).toBe('2026-11-05'));
  it('no condition = delivery date', () => expect(expectedPaymentDate('2026-10-29', '')).toBe('2026-10-29'));
  it('reads Service Type category', () => {
    expect(quoteServiceCategoryId('Tipo: 3f2b1c4d-1111-4222-8333-444455556666 | Solicitante: x')).toBe('3f2b1c4d-1111-4222-8333-444455556666');
    expect(quoteServiceCategoryId('Tipo: reforma | x')).toBeNull();
  });
  it('uses the selected invoice delivery date instead of another attached invoice', () => {
    expect(invoiceDeliveryDate({
      data_entrega: '2026-12-08',
      ordens_vinculadas: [{ data_documento_entrega: '2026-11-01T12:00:00' }],
    })).toBe('2026-12-08');
  });
  it('falls back to a shared linked-order date for existing invoices', () => {
    expect(invoiceDeliveryDate({ ordens_vinculadas: [
      { data_documento_entrega: '2026-10-29T12:00:00' },
      { data_documento_entrega: '2026-10-29T15:30:00' },
    ] })).toBe('2026-10-29');
  });
  it('editing a finalized invoice never creates another financial entry', () => {
    expect(shouldCreateInvoiceFinancialEntry('finalizado', false)).toBe(false);
    expect(shouldCreateInvoiceFinancialEntry('finalizado', true)).toBe(false);
    expect(shouldCreateInvoiceFinancialEntry('aprovado', false)).toBe(true);
  });
});
