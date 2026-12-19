import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SupplierRequestDialog } from './SupplierRequestDialog';

const mocks = vi.hoisted(() => ({ calls: [] as any[] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  const chain: any = {};
  for (const method of ['select', 'eq', 'order', 'limit']) chain[method] = (...args: any[]) => { mocks.calls.push({ table, method, args }); return chain; };
  chain.then = (resolve: any) => Promise.resolve({ error: null, data: [
    { id: 's1', nome: 'Hercules', email: 'sales@hercules.com', email_cotacao: null, emails_adicionais: [] },
    { id: 's2', nome: 'No Contact', email: null, email_cotacao: null, emails_adicionais: [] },
  ] }).then(resolve);
  return chain;
} } }));

const parts = [{ index: 0, descricao: 'Rod seal', quantidade: 2 }, { index: 2, descricao: 'Wiper', quantidade: 1 }];
function show(onDecide = vi.fn(), alreadyRequested: string[] = []) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>
    <SupplierRequestDialog companyId="company" english parts={parts} alreadyRequested={alreadyRequested} onDecide={onDecide} />
  </MemoryRouter></QueryClientProvider>);
  return onDecide;
}

describe('supplier question when an order with parts is saved', () => {
  it('ticks every part automatically and sends only after a supplier is chosen', async () => {
    const onDecide = show();
    expect(screen.getByRole('checkbox', { name: 'Select part Rod seal' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select part Wiper' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save and send' })).toBeDisabled();
    expect(await screen.findByRole('checkbox', { name: 'Select supplier No Contact' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select supplier Hercules' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and send' }));
    expect(onDecide).toHaveBeenCalledWith({ partIndexes: [0, 2], recipients: [{ fornecedorId: 's1', email: 'sales@hercules.com' }], mensagem: '' });
    expect(mocks.calls).toContainEqual({ table: 'fornecedores', method: 'eq', args: ['empresa_id', 'company'] });
  });
  it('selects all parts and only suppliers with saved emails', async () => {
    show(vi.fn(), ['rod seal']);
    fireEvent.click(screen.getByRole('button', {name:'Select all parts / clear'}));
    expect(screen.getByRole('checkbox', {name:'Select part Rod seal'})).toBeChecked();
    await screen.findByRole('checkbox', {name:'Select supplier Hercules'});
    fireEvent.click(screen.getByRole('button', {name:'Select all suppliers / clear'}));
    expect(screen.getByRole('checkbox', {name:'Select supplier Hercules'})).toBeChecked();
    expect(screen.getByRole('checkbox', {name:'Select supplier No Contact'})).not.toBeChecked();
  });
  it('leaves a part already requested unticked and lets the order be saved without sending', () => {
    const onDecide = show(vi.fn(), ['rod seal']);
    expect(screen.getByRole('checkbox', { name: 'Select part Rod seal' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select part Wiper' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Save without sending' }));
    expect(onDecide).toHaveBeenCalledWith(null);
  });
});
