import { quoteCardValues } from './quote-card-values';

export interface DashboardAccount {
  nome: string;
  saldo_inicial: number;
  ativo: boolean;
}

export interface DashboardEntry {
  tipo: 'entrada' | 'saida' | 'transferencia';
  valor: number;
  pago: boolean;
  dataEsperada: Date | string;
  dataRealizada?: Date | string | null;
  contaBancaria?: string;
  contaDestino?: string;
  lancamentoPaiId?: string;
  numeroParcelas?: number;
}

export interface DashboardCategory {
  id: string;
  tipo: string;
  codigo?: string;
  categoriaMaeId?: string;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const startOfDay = (value: Date | string) => {
  const date = new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

export function isInstallmentParent(entry: Pick<DashboardEntry, 'lancamentoPaiId' | 'numeroParcelas'>) {
  return !entry.lancamentoPaiId && Number(entry.numeroParcelas) > 1;
}

/** Matches the DFC bank balance: active opening balances plus realized entries. */
export function calculateCurrentBalance(accounts: DashboardAccount[], entries: DashboardEntry[]) {
  const balances: Record<string, number> = {};
  accounts.filter(account => account.ativo).forEach(account => {
    balances[account.nome] = Number(account.saldo_inicial) || 0;
  });

  entries.forEach(entry => {
    if (isInstallmentParent(entry) || !entry.pago || !entry.dataRealizada || !entry.contaBancaria) return;
    if (entry.tipo === 'transferencia' && entry.contaDestino) {
      balances[entry.contaBancaria] = (balances[entry.contaBancaria] ?? 0) - entry.valor;
      balances[entry.contaDestino] = (balances[entry.contaDestino] ?? 0) + entry.valor;
      return;
    }
    const amount = entry.tipo === 'entrada' ? entry.valor : -entry.valor;
    balances[entry.contaBancaria] = (balances[entry.contaBancaria] ?? 0) + amount;
  });

  return round2(Object.values(balances).reduce((sum, value) => sum + value, 0));
}

export function buildCashOutlook(entries: DashboardEntry[], currentBalance: number, today = new Date(), days = 30) {
  const firstDay = startOfDay(today);
  const lastDay = startOfDay(today);
  lastDay.setDate(lastDay.getDate() + days);
  const open = entries.filter(entry => !entry.pago && !isInstallmentParent(entry) && (entry.tipo === 'entrada' || entry.tipo === 'saida'));
  const receivables = open.filter(entry => entry.tipo === 'entrada');
  const inForecast = (entry: DashboardEntry) => {
    const due = startOfDay(entry.dataEsperada);
    return due >= firstDay && due <= lastDay;
  };
  const sum = (items: DashboardEntry[]) => round2(items.reduce((total, entry) => total + entry.valor, 0));
  const overdue = receivables.filter(entry => startOfDay(entry.dataEsperada) < firstDay);
  const receipts = receivables.filter(inForecast);
  const payments = open.filter(entry => entry.tipo === 'saida' && inForecast(entry));
  const expectedReceipts = sum(receipts);
  const upcomingPayments = sum(payments);

  return {
    toReceive: sum(receivables),
    receivableCount: receivables.length,
    overdue: sum(overdue),
    overdueCount: overdue.length,
    expectedReceipts,
    upcomingPayments,
    upcomingPaymentCount: payments.length,
    projectedBalance: round2(currentBalance + expectedReceipts - upcomingPayments),
  };
}

export function calculateOperationalPerformance(entries: DashboardEntry[], categories: DashboardCategory[]) {
  const operationalRevenue = categories.find(category => category.tipo === 'mae' && category.codigo === '1');
  const revenueCategoryIds = categories
    .filter(category => category.tipo === 'filha' && category.categoriaMaeId === operationalRevenue?.id)
    .map(category => category.id);
  const categoryCode = (entry: DashboardEntry & { categoriaId?: string }) =>
    categories.find(category => category.id === entry.categoriaId)?.codigo || '';
  const sum = (items: Array<DashboardEntry & { categoriaId?: string }>) =>
    round2(items.reduce((total, entry) => total + entry.valor, 0));
  const typedEntries = entries as Array<DashboardEntry & { categoriaId?: string }>;
  const revenue = sum(typedEntries.filter(entry => entry.tipo === 'entrada' && entry.categoriaId && revenueCategoryIds.includes(entry.categoriaId)));
  const variableCosts = sum(typedEntries.filter(entry => entry.tipo === 'saida' && categoryCode(entry).startsWith('2')));
  const fixedExpenses = sum(typedEntries.filter(entry => entry.tipo === 'saida' && categoryCode(entry).startsWith('3')));
  const investments = sum(typedEntries.filter(entry => entry.tipo === 'saida' && categoryCode(entry).startsWith('4')));
  return {
    revenue,
    variableCosts,
    fixedExpenses,
    investments,
    contributionMargin: round2(revenue - variableCosts),
    netProfit: round2(revenue - variableCosts - fixedExpenses - investments),
  };
}

export function salesByCustomer(quotes: any[], companyName: string | null | undefined) {
  const customers = new Map<string, { customer: string; total: number; invoices: number }>();
  quotes.forEach(quote => {
    const customer = String(quote.cliente_nome || '').trim() || '—';
    const current = customers.get(customer) || { customer, total: 0, invoices: 0 };
    current.total += quoteCardValues(quote, companyName).value;
    current.invoices += 1;
    customers.set(customer, current);
  });
  return Array.from(customers.values())
    .map(item => ({ ...item, total: round2(item.total) }))
    .sort((a, b) => b.total - a.total);
}

export function percentageChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}
