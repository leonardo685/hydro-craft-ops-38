import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { OrderDocumentsDialog } from './OrderDocumentsDialog';
const mock = vi.hoisted(() => ({ insert: vi.fn(), upload: vi.fn(), remove: vi.fn(), eq: vi.fn(), from: vi.fn() }));
vi.mock('@/contexts/EmpresaContext', () => ({ useEmpresa: () => ({ empresaAtual: { id: 'company' } }) }));
vi.mock('@/contexts/LanguageContext', () => ({ useLanguage: () => ({ language: 'en' }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mock.from, storage: { from: () => ({ upload: mock.upload, remove: mock.remove, getPublicUrl: () => ({ data: { publicUrl: 'https://example.test/doc.pdf' } }) }) } } }));
beforeEach(() => {
  vi.clearAllMocks();
  const q: any = { select: () => q, eq: (...args: any[]) => { mock.eq(...args); return q; }, order: async () => ({ data: [], error: null }), single: async () => ({ data: { id: 'production-order' }, error: null }), insert: mock.insert };
  mock.from.mockReturnValue(q); mock.insert.mockResolvedValue({ error: null }); mock.upload.mockResolvedValue({ error: null }); mock.remove.mockResolvedValue({ error: null });
});
async function choose() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><OrderDocumentsDialog ordemId="production-order" /></QueryClientProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Attach files' }));
  await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Choose files'), { target: { files: [new File(['drawing'], 'drawing.dxf')] } });
  fireEvent.click(screen.getByRole('button', { name: 'Save attachments' }));
}
it('saves drawings on the company-owned production order without updating its status', async () => {
  await choose();
  expect(await screen.findByRole('status')).toHaveTextContent('Files attached.');
  expect(mock.eq).toHaveBeenCalledWith('empresa_id', 'company');
  expect(mock.eq).toHaveBeenCalledWith('id', 'production-order');
  expect(mock.upload.mock.calls[0][0]).toMatch(/^company\/production-order\//);
  expect(mock.insert).toHaveBeenCalledWith(expect.objectContaining({ empresa_id: 'company', ordem_servico_id: 'production-order', nome_arquivo: 'drawing.dxf' }));
  expect(mock.from.mock.calls.map(call => call[0])).toEqual(expect.arrayContaining(['documentos_ordem', 'ordens_servico']));
});
it('retains failed attachments and does not report success when storage refuses them', async () => {
  mock.upload.mockResolvedValue({ error: { message: 'Upload refused' } });
  await choose();
  expect(await screen.findByRole('alert')).toHaveTextContent('Upload refused');
  expect(screen.getByRole('button', { name: 'Save attachments' })).toBeEnabled();
  expect(mock.insert).not.toHaveBeenCalled();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
it('removes the uploaded object if saving the document record fails', async () => {
  mock.insert.mockResolvedValue({ error: { message: 'Save refused' } });
  await choose();
  expect(await screen.findByRole('alert')).toHaveTextContent('Save refused');
  expect(mock.remove).toHaveBeenCalledWith([expect.stringMatching(/^company\/production-order\//)]);
});