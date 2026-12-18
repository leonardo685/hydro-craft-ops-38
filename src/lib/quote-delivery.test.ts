import { describe, expect, it } from 'vitest';
import { normalizeQuoteNumber, quoteDeliveryPhotoPath, quoteDeliveryTarget } from './quote-delivery';
import { quoteDeliveryRecord, invoiceDeliveryPhotos, invoiceSignedDeliveryOrders } from './invoice-delivery-photos';
import { supportsQuoteDelivery } from './company-features';

describe('delivery by quote number', () => {
  it('finds the saved quote number from what is typed', () => {
    const today = new Date('2026-12-18T12:00:00Z');
    expect(normalizeQuoteNumber('71/26', today)).toBe('0071/26');
    expect(normalizeQuoteNumber(' 0071-26 ', today)).toBe('0071/26');
    expect(normalizeQuoteNumber('71', today)).toBe('0071/26');
    expect(normalizeQuoteNumber('71/2026', today)).toBe('0071/26');
  });
  it('delivers on the quote only when it has no service order', () => {
    expect(quoteDeliveryTarget([])).toEqual({ kind: 'quote' });
    expect(quoteDeliveryTarget([{ numero_ordem: 'MH-010-26' }])).toEqual({ kind: 'order', numero: 'MH-010-26' });
    expect(quoteDeliveryTarget([{ numero_ordem: 'MH-010-26' }, { numero_ordem: 'MH-011-26' }])).toEqual({ kind: 'choose', numeros: ['MH-010-26', 'MH-011-26'] });
  });
  it('is offered only to MEC HYDRO and stores photos under a safe name', () => {
    expect(supportsQuoteDelivery('MEC HYDRO')).toBe(true);
    expect(supportsQuoteDelivery('Mec Hidro')).toBe(false);
    expect(quoteDeliveryPhotoPath('0071/26', 'jpg', 5)).toBe('entregas/quote-0071-26_5.jpg');
  });
});

describe('quote delivery record on its invoice', () => {
  const company = { id: 'us', nome: 'MEC HYDRO' };
  const quote = { id: 'q1', empresa_id: 'us', numero: '0071/26', status: 'finalizado', documento_entrega_url: 'https://x/photo.jpg', assinatura_entrega_path: 'us/q1/s.png', data_assinatura_entrega: '2026-12-18T15:00:00Z' };
  it('puts the signature and photo of a finalized quote on that invoice', () => {
    const record = quoteDeliveryRecord(quote, company)!;
    expect(invoiceSignedDeliveryOrders([record], { id: 'q1' }, company)).toHaveLength(1);
    expect(record.numero_ordem).toBe('Quote 0071/26');
    const unsigned = quoteDeliveryRecord({ ...quote, assinatura_entrega_path: null }, company)!;
    expect(invoiceDeliveryPhotos([unsigned], { id: 'q1' }, company)).toEqual([{ arquivo_url: 'https://x/photo.jpg', legenda: 'Quote 0071/26' }]);
  });
  it('holds the photo until the quote is finalized and never crosses quotes or companies', () => {
    const approved = quoteDeliveryRecord({ ...quote, status: 'aprovado', assinatura_entrega_path: null }, company)!;
    expect(invoiceDeliveryPhotos([approved], { id: 'q1' }, company)).toEqual([]);
    const record = quoteDeliveryRecord(quote, company)!;
    expect(invoiceSignedDeliveryOrders([record], { id: 'q2' }, company)).toEqual([]);
    expect(quoteDeliveryRecord({ ...quote, empresa_id: 'br' }, company)).toBeNull();
    expect(quoteDeliveryRecord(quote, { id: 'us', nome: 'Mec Hidro' })).toBeNull();
    expect(quoteDeliveryRecord({ ...quote, assinatura_entrega_path: 'br/q9/s.png', documento_entrega_url: null }, company)).toBeNull();
  });
});
