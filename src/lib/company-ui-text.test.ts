import { describe, expect, it } from 'vitest';
import { companyUiFormat, companyUiText } from './company-ui-text';
describe('company-only English copy', () => {
  it('translates visible copy for US without changing Brazilian copy', () => {
    expect(companyUiText('Dados do Orçamento', 'en')).toBe('Quote Details');
    expect(companyUiText('Dados do Orçamento', 'pt-BR')).toBe('Dados do Orçamento');
  });
  it('inserts proper names and codes unchanged after translating templates', () => {
    expect(companyUiFormat('Remover {{0}}', ['João da Silva / MH-044-26'], 'en')).toBe('Remove João da Silva / MH-044-26');
  });
});
