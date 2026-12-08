import { describe, it, expect } from 'vitest';
import { openInvoicesFor } from './open-invoices';
const customer = { id: 'c1', nome: 'CY Fair Tire' };
const base = { status: 'finalizado', cliente_id: 'c1', valor: 100, tax_exempt: true, data_aprovacao: '2026-11-01' };
describe('openInvoicesFor', () => {
  it('uses the actual delivery date, leaving it blank when none is recorded', () => {
    const r = openInvoicesFor([
      { ...base, id: '1', numero: '0001/26', delivery_date: '2026-12-03T15:00:00Z' },
      { ...base, id: '2', numero: '0002/26' },
    ], [], customer, 'MEC HYDRO', '2026-12-08');
    expect(r.find(i => i.id === '1')?.deliveryDate).toBe('2026-12-03');
    expect(r.find(i => i.id === '2')?.deliveryDate).toBeNull();
  });
  it('prefers the manually edited invoice delivery date over the old order date', () => {
    const r = openInvoicesFor([
      { ...base, id: '1', numero: '0001/26', data_entrega: '2026-12-08', delivery_date: '2026-12-03T15:00:00Z' },
    ], [], customer, 'MEC HYDRO', '2026-12-08');
    expect(r[0].deliveryDate).toBe('2026-12-08');
  });
  it('lists only unpaid finalized invoices of the customer', () => {
    const r = openInvoicesFor([
      { ...base, id: '1', numero: '0001/26' },
      { ...base, id: '2', numero: '0002/26' },
      { ...base, id: '3', numero: '0003/26', status: 'aprovado' },
      { ...base, id: '4', numero: '0004/26', cliente_id: 'other' },
    ], [{ descricao: 'Invoice 0002-26 - x', data_esperada: '2026-12-01', pago: true }], customer, 'MEC HYDRO', '2026-12-08');
    expect(r.map(i => i.numero)).toEqual(['0001/26']);
  });
  it('marks invoices past their due date as overdue', () => {
    const r = openInvoicesFor([
      { ...base, id: '1', numero: '0001/26' },
      { ...base, id: '2', numero: '0002/26' },
    ], [
      { descricao: 'Invoice 0001-26 - x', data_esperada: '2026-12-01', pago: false },
      { descricao: 'Invoice 0002-26 - x', data_esperada: '2026-12-20', pago: false },
    ], customer, 'MEC HYDRO', '2026-12-08');
    expect(r.find(i => i.numero === '0001/26')).toMatchObject({ overdue: true, daysOverdue: 7 });
    expect(r.find(i => i.numero === '0002/26')?.overdue).toBe(false);
  });
});
