import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BankSyncPanel } from './BankSyncPanel';

const mocks = vi.hoisted(() => ({
  rpc: [] as any[], filters: [] as any[], invoked: [] as any[],
  tables: {} as Record<string, any[]>,
}));
vi.mock('@/contexts/EmpresaContext', () => ({ useEmpresa: () => ({ empresaAtual: { id: 'company', nome: 'Mec Hydro Hydraulics' } }) }));
vi.mock('react-plaid-link', () => ({ usePlaidLink: () => ({ open: vi.fn(), ready: false }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: (table: string) => {
    const c: any = {};
    for (const m of ['select', 'order', 'range', 'not', 'gte', 'lte', 'single']) c[m] = () => c;
    c.eq = (...args: any[]) => { mocks.filters.push([table, ...args]); return c; };
    c.then = (resolve: any) => Promise.resolve({ data: mocks.tables[table] || [], error: null, count: (mocks.tables[table] || []).length }).then(resolve);
    return c;
  },
  rpc: (name: string, args: any) => { mocks.rpc.push({ name, args }); return Promise.resolve({ data: args.p_itens?.length ?? 1, error: null }); },
  functions: { invoke: (name: string, options: any) => { mocks.invoked.push({ name, body: options.body }); return Promise.resolve({ data: { added: 0, failed: [] }, error: null }); } },
} }));

const tx = (over: any = {}) => ({ id: 't1', account_id: 'acc1', data: '2026-12-10', descricao: 'HOME DEPOT #6543', merchant_name: 'Home Depot', valor: 84.13, tipo: 'saida', pending: false, plaid_categoria: 'GENERAL_MERCHANDISE', categoria_sugerida_id: 'cat5', fornecedor_sugerido: null, sugestao_origem: 'ai', status: 'pending_review', categoria_id: null, fornecedor: null, lancamento_id: null, removed_at: null, ...over });
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><BankSyncPanel /></QueryClientProvider>);

describe('bank feed review', () => {
  beforeEach(() => {
    mocks.rpc = []; mocks.filters = []; mocks.invoked = [];
    mocks.tables = {
      plaid_items: [{ id: 'item1', institution_name: 'Wells Fargo', status: 'active', error_code: null, last_synced_at: null }],
      plaid_accounts: [{ id: 'acc1', item_id: 'item1', conta_bancaria_id: 'sys1', name: 'Business Checking', mask: '1234', subtype: 'checking', type: 'depository', current_balance: 5120.5, balance_updated_at: null }],
      contas_bancarias: [{ id: 'sys1', nome: 'Wells Fargo', banco: 'Wells Fargo' }],
      categorias_financeiras: [{ id: 'cat5', codigo: '5', nome: 'Materials & Parts', classificacao: 'saida' }, { id: 'cat8', codigo: '8', nome: 'Fuel & Vehicle', classificacao: 'saida' }, { id: 'cat1', codigo: '1', nome: 'Hydraulic Cylinder Repair', classificacao: 'entrada' }],
      fornecedores: [],
      plaid_transactions: [tx()],
      lancamentos_financeiros: [],
    };
  });

  it('shows the linked account with its bank balance and the suggested category', async () => {
    show();
    expect(await screen.findByText('Home Depot')).toBeInTheDocument();
    expect(screen.getByText('$5,120.50')).toBeInTheDocument();
    expect(screen.getByText('−$84.13')).toBeInTheDocument();
    expect((screen.getByLabelText('Category for Home Depot') as HTMLSelectElement).value).toBe('cat5');
    // Expense rows only offer expense categories.
    expect(screen.queryByRole('option', { name: '1 Hydraulic Cylinder Repair' })).toBeNull();
    expect(mocks.filters.filter(f => f[1] === 'empresa_id').every(f => f[2] === 'company')).toBe(true);
  });

  it('records one transaction with the category the user changed', async () => {
    show();
    fireEvent.change(await screen.findByLabelText('Category for Home Depot'), { target: { value: 'cat8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Approve Home Depot' }));
    await waitFor(() => expect(mocks.rpc).toHaveLength(1));
    expect(mocks.rpc[0]).toEqual({ name: 'aprovar_transacoes_plaid', args: { p_empresa_id: 'company', p_itens: [{ id: 't1', categoria_id: 'cat8', fornecedor: '' }] } });
  });

  it('approves in batch only what is ready, skipping entries already recorded', async () => {
    mocks.tables.plaid_transactions = [tx(), tx({ id: 't2', merchant_name: 'Shell', descricao: 'SHELL OIL', valor: 40, categoria_sugerida_id: 'cat8' }), tx({ id: 't3', merchant_name: 'Fastenal', descricao: 'FASTENAL', valor: 12, categoria_sugerida_id: null })];
    mocks.tables.lancamentos_financeiros = [{ id: 'l1', tipo: 'saida', valor: 40, data_esperada: '2026-12-10T12:00:00Z', data_realizada: null }];
    show();
    expect(await screen.findByText('Already recorded')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Select all ready to approve'));
    fireEvent.click(screen.getByRole('button', { name: 'Approve selected (1)' }));
    await waitFor(() => expect(mocks.rpc).toHaveLength(1));
    expect(mocks.rpc[0].args.p_itens.map((i: any) => i.id)).toEqual(['t1']);
  });

  it('blocks approval until the bank account is mapped to a system account', async () => {
    mocks.tables.plaid_accounts[0].conta_bancaria_id = null;
    show();
    expect(await screen.findByRole('button', { name: 'Approve Home Depot' })).toBeDisabled();
  });

  it('ignores a transaction without recording it', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Ignore Home Depot' }));
    await waitFor(() => expect(mocks.rpc).toHaveLength(1));
    expect(mocks.rpc[0]).toEqual({ name: 'ignorar_transacoes_plaid', args: { p_empresa_id: 'company', p_ids: ['t1'], p_ignorar: true } });
  });
});
