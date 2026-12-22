import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UserPermissionsDialog } from './UserPermissionsDialog';

const rpc = vi.fn();
let saved: { menu_item: string; can_access: boolean }[] = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    from: () => ({ select: () => ({ eq: () => ({ eq: () => Promise.resolve({ data: saved, error: null }) }) }) }),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const user = { id: 'user-1', nome: 'Leonardo', email: 'leo@example.com' };
const open = () => render(<UserPermissionsDialog open onOpenChange={() => {}} empresaId="company-1" user={user} />);

describe('UserPermissionsDialog', () => {
  beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ error: null }); saved = []; });

  it('saves employee access for that user and company: receiving and orders, no prices', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Save permissions' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe('definir_permissoes_usuario');
    expect(args.p_empresa_id).toBe('company-1');
    expect(args.p_user_id).toBe('user-1');
    expect(args.p_permissoes).toMatchObject({ recebimentos: true, analise: true, aprovados: true, precos: false, orcamentos: false, compras: false, financeiro: false, cadastros: false });
  });

  it('closes every price screen when prices are switched off', async () => {
    saved = [{ menu_item: 'precos', can_access: true }, { menu_item: 'orcamentos', can_access: true }, { menu_item: 'recebimentos', can_access: true }];
    open();
    const quotes = await screen.findByLabelText('Commercial (quotes and invoices)');
    expect(quotes).toBeChecked();
    fireEvent.click(screen.getByLabelText('See prices and amounts'));
    expect(quotes).toBeDisabled();
    expect(quotes).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Save permissions' }));
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(rpc.mock.calls[0][1].p_permissoes).toMatchObject({ precos: false, orcamentos: false, recebimentos: true });
  });

  it('returns a user to the rules of their role', async () => {
    saved = [{ menu_item: 'precos', can_access: false }];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Use role rules' }));
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(rpc.mock.calls[0][1].p_permissoes).toBeNull();
  });
});
