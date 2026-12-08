import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { companyLanguage, completionStatus, hasFiscalBilling, showsClientTaxId, showsOrderReference, usesShippingOrder } from './company-features';

describe('company fiscal workflow isolation', () => {
  it('locks MEC HYDRO US to English and Brazilian companies to Portuguese', () => {
    expect(companyLanguage('MEC HYDRO')).toBe('en');
    expect(companyLanguage('Mec Hydro LLC')).toBe('en');
    expect(companyLanguage('MEC HIDRO')).toBe('pt-BR');
    expect(companyLanguage(null)).toBe('pt-BR');
  });
  it('disables fiscal billing for MEC HYDRO US', () => {
    expect(hasFiscalBilling('MEC HYDRO')).toBe(false);
  });
  it('preserves fiscal billing for MEC HIDRO Brazil regardless of language', () => {
    expect(hasFiscalBilling('MEC HIDRO')).toBe(true);
  });
  it('finishes US equipment without a return invoice', () => {
    expect(completionStatus('MEC HYDRO', 16, 'quote-id')).toBe('finalizada');
  });
  it('uses a completion status accepted by the service order constraint for US delivery', () => {
    const migration = readFileSync('supabase/migrations/20250920193306_0794110a-25fb-4023-ab82-630597879dac.sql', 'utf8');
    const allowedStatuses = [...migration.matchAll(/'([^']+)'/g)].map(match => match[1]);
    const deliveryStatus = completionStatus('MEC HYDRO', null, 'quote-id');
    expect(deliveryStatus).toBe('finalizada');
    expect(allowedStatuses).toContain(deliveryStatus);
    expect(allowedStatuses).not.toContain('finalizado');
  });
  it('still requires return invoices for Brazilian equipment', () => {
    expect(completionStatus('MEC HIDRO', 16, 'quote-id')).toBe('aguardando_retorno');
  });
  it('preserves Brazilian quote-only completion', () => {
    expect(completionStatus('MEC HIDRO', null, 'quote-id')).toBe('finalizada');
  });
  it('hides the service order reference from MEC HYDRO US documents', () => {
    expect(showsOrderReference('MEC HYDRO')).toBe(false);
    expect(showsOrderReference('Mec Hydro LLC')).toBe(false);
  });
  it('keeps the service order reference for Brazilian companies', () => {
    expect(showsOrderReference('MEC HIDRO')).toBe(true);
    expect(showsOrderReference(null)).toBe(true);
  });
  it('replaces the client tax ID with a shipping order for MEC HYDRO US', () => {
    expect(usesShippingOrder('MEC HYDRO')).toBe(true);
    expect(showsClientTaxId('MEC HYDRO')).toBe(false);
  });
  it('preserves the client tax ID and entry invoice for Brazilian companies', () => {
    expect(usesShippingOrder('MEC HIDRO')).toBe(false);
    expect(showsClientTaxId('MEC HIDRO')).toBe(true);
    expect(showsClientTaxId(null)).toBe(true);
  });
});
