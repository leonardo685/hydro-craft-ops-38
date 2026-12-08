import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditarPOModal } from './EditarPOModal';

const mocks = vi.hoisted(() => ({ rows: [] as any[] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: () => ({ select: () => ({ eq: () => ({ in: () => ({ order: () => Promise.resolve({ data: mocks.rows, error: null }) }) }) }) }),
  storage: { from: vi.fn() },
} }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const current = {
  id: 'a', numero: '0001/26', empresa_id: 'us', cliente_id: 'customer', cliente_nome: 'CY Fair Tire',
  numero_pedido: 'Verbal Justin', descricao: 'Número do Pedido: Verbal Justin', status: 'aprovado', po_grupo_id: null,
};
const other = { ...current, id: 'b', numero: '0002/26' };

function renderModal(quote = current) {
  return render(<EditarPOModal open onOpenChange={vi.fn()} orcamento={quote} empresaId="us" language="en" onSaved={vi.fn()} />);
}

describe('EditarPOModal manual grouping', () => {
  beforeEach(() => { mocks.rows = [current, other]; });

  it('shows matching verbal P.O.s as unchecked options only', async () => {
    renderModal();
    const option = await screen.findByRole('checkbox');
    expect(option).not.toBeChecked();
    expect(screen.getByText(/does not attach anything automatically/i)).toBeInTheDocument();
  });

  it('asks the scope and offers to detach the current order', async () => {
    const grouped = { ...current, po_grupo_id: 'group-1' };
    mocks.rows = [grouped, { ...other, po_grupo_id: 'group-1' }];
    renderModal(grouped);
    const single = await screen.findByRole('radio', { name: /Only this order — detach it from the others/i });
    expect(screen.getByRole('radio', { name: /All 2 attached orders/i })).toBeChecked();
    fireEvent.click(single);
    expect(single).toBeChecked();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
