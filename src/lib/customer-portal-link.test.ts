import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { portalPasswordError, portalRecipients } from './customer-portal-link';

describe('customer dashboard link rules', () => {
  it('requires a password of at least 8 characters typed twice', () => {
    expect(portalPasswordError('short', 'short')).toBe('Use at least 8 characters.');
    expect(portalPasswordError('long-enough', 'different')).toBe('The passwords do not match.');
    expect(portalPasswordError('long-enough', 'long-enough')).toBeNull();
    expect(portalPasswordError('curta', 'curta', false)).toBe('Use pelo menos 8 caracteres.');
  });
  it('offers each saved contact once and skips revoked access and invalid emails', () => {
    expect(portalRecipients(
      { email: ' Mario@Customer.com ', emails_adicionais: ['susan@customer.com', 'not-an-email', 'mario@customer.com'] },
      [{ email: 'rafael@customer.com', ativo: true }, { email: 'old@customer.com', ativo: false }],
    )).toEqual(['mario@customer.com', 'susan@customer.com', 'rafael@customer.com']);
  });
});
