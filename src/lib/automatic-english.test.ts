import { describe, expect, it } from 'vitest';
import { beginEnglishTranslation, hasPendingEnglishTranslation, isTranslatableField } from './automatic-english';

describe('automatic English field policy', () => {
  it.each(['Customer name', 'supplierName', 'Nome completo', 'Company name', 'Email', 'Phone', 'Serial number', 'Part code', 'Search', 'Address'])('preserves identity/contact field %s', descriptor => {
    expect(isTranslatableField({ type: 'text', descriptor }, 'João da Silva')).toBe(false);
  });
  it('translates descriptions and technical notes but not numbers or protected fields', () => {
    expect(isTranslatableField({ type: 'textarea', descriptor: 'Technical notes' }, 'Trocar vedação da haste')).toBe(true);
    expect(isTranslatableField({ type: 'text', descriptor: 'Proposal subject' }, 'Reforma do cilindro')).toBe(true);
    expect(isTranslatableField({ type: 'text', descriptor: 'Equipment name' }, 'Cilindro hidráulico')).toBe(true);
    expect(isTranslatableField({ type: 'textarea', descriptor: 'Customer notes' }, 'Cliente solicitou pintura')).toBe(true);
    expect(isTranslatableField({ type: 'number' }, '123')).toBe(false);
    expect(isTranslatableField({ translate: 'no' }, 'Optimus Steel')).toBe(false);
  });
  it('keeps saving blocked until every pending translation completes', () => {
    const first = beginEnglishTranslation();
    const second = beginEnglishTranslation();
    expect(hasPendingEnglishTranslation()).toBe(true);
    first(); first();
    expect(hasPendingEnglishTranslation()).toBe(true);
    second();
    expect(hasPendingEnglishTranslation()).toBe(false);
  });
});
