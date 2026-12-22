import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const signUp = vi.fn();
const invoke = vi.fn();
const from = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { signUp: (...a: unknown[]) => signUp(...a), signInWithPassword: vi.fn(), signOut: vi.fn() },
    functions: { invoke: (...a: unknown[]) => invoke(...a) },
    from: (...a: unknown[]) => from(...a),
    rpc: () => ({ maybeSingle: () => Promise.resolve({
      data: { id: 'inv-1', empresa_id: 'emp-1', role: 'operador', email: 'new@x.com', expires_at: '2999-01-01T00:00:00Z', empresa_nome: 'Mec Hydro' },
      error: null,
    }) }),
  },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
import Convite from './Convite';

describe('invitation link page', () => {
  beforeEach(() => { signUp.mockReset(); invoke.mockReset(); from.mockReset(); });

  it('links a new account to the company through the invitation service, never by writing tables itself', async () => {
    signUp.mockResolvedValue({ data: { user: { id: 'user-1', identities: [{}] } }, error: null });
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    const { container } = render(
      <MemoryRouter initialEntries={['/convite/code1234567890123']}>
        <Routes><Route path="/convite/:token" element={<Convite />} /></Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(container.querySelector('form')).not.toBeNull());
    const inputs = Array.from(container.querySelectorAll('input'));
    const passwords = inputs.filter(i => i.type === 'password');
    const name = inputs.find(i => i.type === 'text')!;
    fireEvent.change(name, { target: { value: 'New Person' } });
    passwords.forEach(i => fireEvent.change(i, { target: { value: 'secret12' } }));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('aceitar-convite', { body: { token: 'code1234567890123', user_id: 'user-1' } }));
    expect(from).not.toHaveBeenCalled();
    expect(screen.queryByText(/code1234567890123/)).toBeNull();
  });
});
