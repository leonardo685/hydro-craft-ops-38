import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { IncomeReviewButton } from './IncomeReviewButton';
const mock = vi.hoisted(() => ({ company: 'Mec Hydro Hydraulics', invoke: vi.fn(), rpc: vi.fn(), changed: vi.fn() }));
vi.mock('@/contexts/EmpresaContext', () => ({ useEmpresa: () => ({ empresaAtual: { id: 'company', nome: mock.company } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const q: any = {}; for (const m of ['select', 'eq', 'not', 'order']) q[m] = () => q; q.range = async () => ({ data: [{ lancamento_id: 'dep' }, { lancamento_id: 'card' }], error: null });
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mock.invoke }, rpc: mock.rpc, from: () => q } }));
const entry = (id: string, descricao: string, valor: number, pago: boolean): any => ({ id, tipo: 'entrada', descricao, valor, pago, contaBancaria: 'Wells Fargo', dataEsperada: new Date('2026-10-21T12:00:00Z'), dataRealizada: pago ? new Date('2026-11-23T12:00:00Z') : null, formaPagamento: 'a_vista' });
const entries = [entry('inv', 'Invoice 0028-26 - Non Ferrous Extrusion', 1551.55, false), entry('dep', 'Mobile Deposit : Ref Number :611210993005', 1551.55, true), entry('card', 'ONLINE PAYMENT THANK YOU', 3000, true)];
beforeEach(() => { mock.company = 'Mec Hydro Hydraulics'; mock.rpc.mockReset(); mock.rpc.mockResolvedValue({ error: null }); mock.changed.mockReset(); mock.invoke.mockReset();
  mock.invoke.mockResolvedValue({ error: null, data: { findings: [
    { kind: 'duplicate', ids: ['inv', 'dep'], remove_ids: ['dep'], settle_id: 'inv', reason: 'This deposit is the payment of the invoice.' },
    { kind: 'not_income', ids: ['card'], remove_ids: ['card'], settle_id: '', reason: 'Credit card payment, not revenue.' },
    { kind: 'duplicate', ids: ['inv', 'card'], remove_ids: ['card'], settle_id: '', reason: 'Different amounts must be rejected.' }] } }); });

it('removes nothing on analysis, pre-selects only the double entry, and removes it after confirmation', async () => {
  render(<IncomeReviewButton lancamentos={entries} onChanged={mock.changed} />);
  fireEvent.click(screen.getByRole('button', { name: 'Check duplicate incomes' }));
  fireEvent.click(screen.getByRole('button', { name: 'Analyze with AI' }));
  expect(await screen.findByText('This deposit is the payment of the invoice.')).toBeInTheDocument();
  expect(screen.queryByText('Different amounts must be rejected.')).not.toBeInTheDocument();
  expect(mock.invoke.mock.calls[0][1].body.groups).toEqual([expect.arrayContaining(['inv', 'dep'])]);
  expect(mock.rpc).not.toHaveBeenCalled();
  expect(screen.getByRole('checkbox', { name: /Remove Mobile Deposit/ })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: /Remove ONLINE PAYMENT/ })).not.toBeChecked();
  // The last entry of a double-recorded income cannot be ticked as well.
  fireEvent.click(screen.getByRole('checkbox', { name: /Remove Invoice 0028-26/ }));
  expect(screen.getByRole('checkbox', { name: /Remove Invoice 0028-26/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Remove 1 selected' }));
  expect(mock.rpc).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(mock.rpc).toHaveBeenCalledWith('corrigir_entrada_duplicada', { p_empresa_id: 'company', p_remover: 'dep', p_manter: 'inv' }));
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mock.changed).toHaveBeenCalled());
});
it('is not shown for the Brazilian company', () => {
  mock.company = 'Mec Hidro'; const { container } = render(<IncomeReviewButton lancamentos={entries} onChanged={mock.changed} />); expect(container).toBeEmptyDOMElement();
});
