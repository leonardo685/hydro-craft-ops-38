import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuoteIncomeCategoryDialog } from './QuoteIncomeCategoryDialog';

vi.mock('@/hooks/use-automatic-english', () => ({ useAutomaticEnglish: () => vi.fn() }));
afterEach(cleanup);
const category = { id: 'new', codigo: '2', nome: 'Repair', tipo: 'mae' as const, classificacao: 'entrada' as const };

describe('income category inside a quote', () => {
  it('creates only an income category and selects it after successful saving', async () => {
    const add = vi.fn().mockResolvedValue(category), selected = vi.fn();
    render(<QuoteIncomeCategoryDialog english categorias={[]} adicionarCategoria={add} onCreated={selected} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add income category' }));
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: ' Repair ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and select' }));
    await waitFor(() => expect(selected).toHaveBeenCalledWith('new'));
    expect(add).toHaveBeenCalledWith({ nome: 'Repair', tipo: 'mae', classificacao: 'entrada' });
  });
  it('keeps the typed name and does not change the quote if saving fails', async () => {
    const selected = vi.fn();
    render(<QuoteIncomeCategoryDialog english categorias={[]} adicionarCategoria={vi.fn().mockResolvedValue(null)} onCreated={selected} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add income category' }));
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Repair' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and select' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create and select' })).toBeEnabled());
    expect(selected).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Category name')).toHaveValue('Repair');
  });
  it('creates an income subcategory only under an eligible income parent', async () => {
    // jsdom has no layout/scroll implementation used by Radix's option focus.
    Element.prototype.scrollIntoView = vi.fn();
    const add = vi.fn().mockResolvedValue({ ...category, tipo: 'filha', categoriaMaeId: 'parent' });
    render(<QuoteIncomeCategoryDialog english categorias={[
      { ...category, id: 'parent', nome: 'Services' },
      { ...category, id: 'expense', nome: 'Expenses', classificacao: 'saida' },
      { ...category, id: 'other', nome: 'Não Operacional' },
    ]} adicionarCategoria={add} onCreated={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add income category' }));
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Main category' }), { key: 'Enter' });
    expect(screen.queryByRole('option', { name: '2 - Expenses' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '2 - Não Operacional' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('option', { name: '2 - Services' }));
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Repair' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and select' }));
    await waitFor(() => expect(add).toHaveBeenCalledWith({ nome: 'Repair', tipo: 'filha', classificacao: 'entrada', categoriaMaeId: 'parent' }));
  });
});