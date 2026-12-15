import { describe, expect, it } from 'vitest';
import { corrections, reviewRequest, reviewRows, validFindings, type Income } from './income-review';

const row = (id: string, description: string, amount: number, extra: Partial<Income> = {}): Income =>
  ({ id, description, amount, date: '2026-11-01', paid: true, account: 'Wells Fargo', customer: '', bank: false, ...extra });
const rows = [
  row('inv-a', 'Invoice 0010-26 - Optimus Steel', 23824.43, { paid: false }), row('inv-b', 'Invoice 0010-26 - Optimus Steel', 23824.43),
  row('inv-28', 'Invoice 0028-26 - Non Ferrous Extrusion', 1551.55, { paid: false }), row('dep', 'Mobile Deposit : Ref Number :611210993005', 1551.55, { bank: true }),
  row('card', 'ONLINE PAYMENT THANK YOU', 777, { bank: true }), row('single', 'Invoice 0050-26 - Acme', 90),
];

describe('duplicate income review', () => {
  it('ignores expenses and installment parents when collecting incomes', () => {
    const base = { descricao: 'x', valor: 10, contaBancaria: 'WF', dataEsperada: new Date('2026-11-01T12:00:00Z'), dataEmissao: new Date(), pago: false, createdAt: new Date(), formaPagamento: 'a_vista' as const };
    const out = reviewRows([{ ...base, id: 'in', tipo: 'entrada' }, { ...base, id: 'out', tipo: 'saida' }, { ...base, id: 'parent', tipo: 'entrada', numeroParcelas: 3 }, { ...base, id: 'child', tipo: 'entrada', numeroParcelas: 3, lancamentoPaiId: 'parent' }], new Set(['in']));
    expect(out.map(r => r.id)).toEqual(['in', 'child']);
    expect(out[0]).toMatchObject({ bank: true, date: '2026-11-01', paid: false });
  });
  it('sends equal-amount incomes as groups and received non-invoice incomes for a transfer check', () => {
    const { groups, rows: sent } = reviewRequest(rows);
    expect(groups).toEqual([['inv-a', 'inv-b'], ['dep', 'inv-28']].map(g => expect.arrayContaining(g)));
    expect(sent.map(r => r.id)).toContain('card');
    expect(sent.map(r => r.id)).not.toContain('single');
  });
  it('rejects suggestions with different amounts, unknown entries, or nothing left to keep', () => {
    const f = (kind: string, ids: string[], remove_ids: string[], settle_id = '') => ({ kind, ids, remove_ids, settle_id, reason: 'r' });
    const out = validFindings(rows, [f('duplicate', ['inv-a', 'inv-b'], ['inv-a']), f('duplicate', ['inv-28', 'card'], ['card']), f('duplicate', ['dep', 'ghost'], ['dep']),
      f('duplicate', ['inv-28', 'dep'], ['inv-28', 'dep']), f('duplicate', ['inv-28', 'dep'], ['dep'], 'inv-28'), f('not_income', ['card'], ['card']), f('not_income', ['inv-a'], ['inv-a'])]);
    expect(out.map(x => x.ids.join('+'))).toEqual(['inv-a+inv-b', 'inv-28+dep', 'card']);
    expect(out[1].settle).toBe('inv-28');
  });
  it('passes a removed bank deposit to the open invoice, and removes a transfer without keeping anything', () => {
    expect(corrections({ kind: 'duplicate', ids: ['inv-28', 'dep'], remove: ['dep'], settle: '', reason: '' }, new Set(['dep']), rows)).toEqual([{ remove: 'dep', keep: 'inv-28' }]);
    expect(corrections({ kind: 'not_income', ids: ['card'], remove: ['card'], settle: '', reason: '' }, new Set(['card']), rows)).toEqual([{ remove: 'card', keep: null }]);
    expect(corrections({ kind: 'duplicate', ids: ['inv-a', 'inv-b'], remove: ['inv-a'], settle: '', reason: '' }, new Set(['inv-a', 'inv-b']), rows)).toEqual([]);
    expect(corrections({ kind: 'duplicate', ids: ['inv-a', 'inv-b'], remove: ['inv-a'], settle: '', reason: '' }, new Set(), rows)).toEqual([]);
  });
});
