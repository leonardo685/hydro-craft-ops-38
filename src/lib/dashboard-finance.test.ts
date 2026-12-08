import { describe, expect, it } from 'vitest';
import { buildCashOutlook, calculateCurrentBalance, calculateOperationalPerformance, percentageChange, salesByCustomer } from './dashboard-finance';

const accounts = [
  { nome: 'Checking', saldo_inicial: 1000, ativo: true },
  { nome: 'Savings', saldo_inicial: 0, ativo: true },
];

const realized = [
  { tipo: 'entrada' as const, valor: 500, pago: true, dataEsperada: '2026-12-01', dataRealizada: '2026-12-02', contaBancaria: 'Checking' },
  { tipo: 'saida' as const, valor: 200, pago: true, dataEsperada: '2026-12-03', dataRealizada: '2026-12-03', contaBancaria: 'Checking' },
  { tipo: 'transferencia' as const, valor: 100, pago: true, dataEsperada: '2026-12-04', dataRealizada: '2026-12-04', contaBancaria: 'Checking', contaDestino: 'Savings' },
  { tipo: 'entrada' as const, valor: 900, pago: false, dataEsperada: '2026-12-05', dataRealizada: null, contaBancaria: 'Checking' },
  { tipo: 'saida' as const, valor: 999, pago: true, dataEsperada: '2026-12-05', dataRealizada: '2026-12-05', contaBancaria: 'Checking', numeroParcelas: 10 },
];

describe('dashboard cash', () => {
  it('uses opening balances and realized entries without duplicating installment parents or transfers', () => {
    expect(calculateCurrentBalance(accounts, realized)).toBe(1300);
  });

  it('separates overdue, 30-day receipts and payments from later receivables', () => {
    const entries = [
      { tipo: 'entrada' as const, valor: 100, pago: false, dataEsperada: '2026-12-07' },
      { tipo: 'entrada' as const, valor: 200, pago: false, dataEsperada: '2026-12-20' },
      { tipo: 'entrada' as const, valor: 400, pago: false, dataEsperada: '2027-01-20' },
      { tipo: 'saida' as const, valor: 50, pago: false, dataEsperada: '2026-12-10' },
      { tipo: 'saida' as const, valor: 999, pago: false, dataEsperada: '2026-12-10', numeroParcelas: 10 },
    ];
    expect(buildCashOutlook(entries, 1000, new Date('2026-12-08T12:00:00'))).toEqual({
      toReceive: 700,
      receivableCount: 3,
      overdue: 100,
      overdueCount: 1,
      expectedReceipts: 200,
      upcomingPayments: 50,
      upcomingPaymentCount: 1,
      projectedBalance: 1150,
    });
  });
});

describe('dashboard performance and sales', () => {
  it('calculates profit from operational categories', () => {
    const categories = [
      { id: 'revenue', tipo: 'mae', codigo: '1' },
      { id: 'service', tipo: 'filha', codigo: '1.1', categoriaMaeId: 'revenue' },
      { id: 'parts', tipo: 'filha', codigo: '2.1' },
      { id: 'rent', tipo: 'filha', codigo: '3.1' },
    ];
    const entries = [
      { tipo: 'entrada' as const, valor: 1000, pago: false, dataEsperada: '2026-12-01', categoriaId: 'service' },
      { tipo: 'saida' as const, valor: 300, pago: false, dataEsperada: '2026-12-01', categoriaId: 'parts' },
      { tipo: 'saida' as const, valor: 200, pago: false, dataEsperada: '2026-12-01', categoriaId: 'rent' },
    ];
    expect(calculateOperationalPerformance(entries, categories)).toMatchObject({ revenue: 1000, contributionMargin: 700, netProfit: 500 });
  });

  it('uses discounted sales values without adding sales tax to customer sales', () => {
    const quotes = [
      { cliente_nome: 'A', valor: 1000 },
      { cliente_nome: 'A', valor: 1000, desconto_percentual: 10 },
      { cliente_nome: 'B', valor: 500, tax_exempt: true },
    ];
    expect(salesByCustomer(quotes, 'MEC HYDRO')).toEqual([
      { customer: 'A', total: 1900, invoices: 2 },
      { customer: 'B', total: 500, invoices: 1 },
    ]);
  });

  it('compares the current period with the previous period', () => {
    expect(percentageChange(1200, 1000)).toBe(20);
    expect(percentageChange(800, 1000)).toBe(-20);
    expect(percentageChange(100, 0)).toBeNull();
  });
});
