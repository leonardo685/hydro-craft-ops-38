import { describe, expect, it } from 'vitest';
import { approvalBlocker, duplicateStatus, selectableForBatch, type BankTransaction } from './bank-sync';

const tx = (over: Partial<BankTransaction> = {}): BankTransaction => ({
  id: 't1', account_id: 'a1', data: '2026-12-10', descricao: 'HOME DEPOT', merchant_name: 'Home Depot', valor: 84.13, tipo: 'saida', pending: false,
  plaid_categoria: null, categoria_sugerida_id: null, fornecedor_sugerido: null, sugestao_origem: null, status: 'pending_review',
  categoria_id: null, fornecedor: null, lancamento_id: null, removed_at: null, ...over,
});
const entry = (valor: number, date: string, tipo = 'saida') => ({ id: 'l1', tipo, valor, data_esperada: date, data_realizada: null });

describe('bank feed duplicate detection', () => {
  it('treats the exact amount within one day as already recorded', () => {
    expect(duplicateStatus(tx(), [entry(84.13, '2026-12-11T12:00:00Z')])).toBe('duplicate');
  });
  it('flags an entry within $0.50 and 3 days as a possible duplicate', () => {
    expect(duplicateStatus(tx(), [entry(84.5, '2026-12-13T12:00:00Z')])).toBe('possible');
    expect(duplicateStatus(tx(), [entry(84.13, '2026-12-13T12:00:00Z')])).toBe('possible');
  });
  it('ignores entries outside the amount or date window, or of the other type', () => {
    expect(duplicateStatus(tx(), [entry(84.7, '2026-12-10T12:00:00Z')])).toBe('new');
    expect(duplicateStatus(tx(), [entry(84.13, '2026-12-15T12:00:00Z')])).toBe('new');
    expect(duplicateStatus(tx(), [entry(84.13, '2026-12-10T12:00:00Z', 'entrada')])).toBe('new');
  });
});

describe('bank feed approval rules', () => {
  it('requires a posted transaction, a mapped account and a category', () => {
    expect(approvalBlocker(tx({ pending: true }), true, 'c1')).toBe('Still pending at the bank');
    expect(approvalBlocker(tx(), false, 'c1')).toBe('Choose the system account for this bank account');
    expect(approvalBlocker(tx(), true, null)).toBe('Choose a category');
    expect(approvalBlocker(tx(), true, 'c1')).toBeNull();
  });
  it('leaves already-recorded entries out of batch selection', () => {
    expect(selectableForBatch(tx(), 'duplicate', true, 'c1')).toBe(false);
    expect(selectableForBatch(tx(), 'possible', true, 'c1')).toBe(true);
    expect(selectableForBatch(tx(), 'new', true, null)).toBe(false);
  });
});
