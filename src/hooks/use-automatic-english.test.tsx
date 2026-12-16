import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { Input } from '@/components/ui/input';
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('sonner', () => ({ toast: { loading: vi.fn(), dismiss: vi.fn(), error: vi.fn(), info: vi.fn() } }));
function Form({ name = 'Technical notes' }: { name?: string }) {
  const [value, setValue] = useState('');
  return <LanguageProvider><Input aria-label={name} value={value} onChange={e => setValue(e.target.value)} /><output>{value}</output><button>Save</button></LanguageProvider>;
}
function TwoFields() {
  const [form, setForm] = useState({ problems: '', reason: '' });
  return <LanguageProvider>
    <Input aria-label="Problems identified" value={form.problems} onChange={e => setForm({ ...form, problems: e.target.value })} />
    <Input aria-label="Customer name" value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} />
  </LanguageProvider>;
}
beforeEach(() => { localStorage.clear(); localStorage.setItem('empresa_atual_nome', 'MEC HYDRO'); localStorage.setItem('empresa_atual_id', '11111111-1111-4111-8111-111111111111'); invoke.mockReset(); });
describe('automatic English inputs', () => {
  it('puts translated text into the controlled form state after leaving the field', async () => {
    invoke.mockResolvedValue({ data: { text: 'Replace the rod seal for Optimus Steel, 25 mm.' }, error: null });
    render(<Form />);
    const field = screen.getByRole('textbox', { name: 'Technical notes' });
    fireEvent.change(field, { target: { value: 'Trocar a vedação da haste para Optimus Steel, 25 mm.' } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Replace the rod seal for Optimus Steel, 25 mm.'));
    expect(field).toHaveValue('Replace the rod seal for Optimus Steel, 25 mm.');
  });
  it('does not translate names or any Brazilian-company entry', () => {
    const first = render(<Form name="Customer name" />);
    let field = screen.getByRole('textbox', { name: 'Customer name' });
    fireEvent.change(field, { target: { value: 'João da Silva' } }); fireEvent.blur(field);
    expect(invoke).not.toHaveBeenCalled(); first.unmount();
    localStorage.setItem('empresa_atual_nome', 'MEC HIDRO'); render(<Form />);
    field = screen.getByRole('textbox', { name: 'Technical notes' });
    fireEvent.change(field, { target: { value: 'Trocar a vedação' } }); fireEvent.blur(field);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('does not overwrite newer typing while translating', async () => {
    let finish: (value: unknown) => void;
    invoke.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<Form />); const field = screen.getByRole('textbox', { name: 'Technical notes' });
    fireEvent.change(field, { target: { value: 'Trocar vedação' } }); fireEvent.blur(field);
    fireEvent.change(field, { target: { value: 'Inspecionar haste' } });
    finish!({ data: { text: 'Replace seal' }, error: null });
    await waitFor(() => expect(field).not.toHaveAttribute('aria-busy'));
    expect(field).toHaveValue('Inspecionar haste');
  });
  it('blocks Save while translating and keeps original input on failure', async () => {
    let finish: (value: unknown) => void;
    invoke.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<Form />); const field = screen.getByRole('textbox', { name: 'Technical notes' });
    fireEvent.change(field, { target: { value: 'Trocar vedação' } }); fireEvent.blur(field);
    expect(fireEvent.click(screen.getByRole('button', { name: 'Save' }))).toBe(false);
    finish!({ data: null, error: new Error('Offline') });
    await waitFor(() => expect(field).not.toHaveAttribute('aria-busy'));
    expect(field).toHaveValue('Trocar vedação');
  });
  it('keeps what was typed in another field while the translation was running', async () => {
    let finish: (value: unknown) => void;
    invoke.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<TwoFields />);
    const problems = screen.getByRole('textbox', { name: 'Problems identified' });
    const other = screen.getByRole('textbox', { name: 'Customer name' });
    fireEvent.change(problems, { target: { value: 'Vazamento na haste' } }); fireEvent.blur(problems);
    fireEvent.change(other, { target: { value: 'Seal worn out' } });
    finish!({ data: { text: 'Rod leak' }, error: null });
    await waitFor(() => expect(problems).toHaveValue('Rod leak'));
    expect(other).toHaveValue('Seal worn out');
  });
});
