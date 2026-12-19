import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Customers from './Customers';

const companyId = '75a36c77-0000-0000-0000-000000000000';
const calls: { table: string; field: string; value: unknown }[] = [];
const rows: Record<string, Record<string, unknown>[]> = {
  clientes: [{ id: 'c1', empresa_id: companyId, nome: 'Optimus Steel', email: null, telefone: null }],
  ordens_servico: [{
    id: 'o1', empresa_id: companyId, cliente_id: 'c1', cliente_nome: 'Optimus Steel',
    recebimento_id: null, orcamento_id: 'q1', numero_ordem: 'MH-001-26',
    equipamento: 'Hydraulic Cylinder', numero_serie: null, status: 'em_producao',
    data_entrada: '2026-12-01', data_analise: null, data_finalizacao: null,
    data_documento_entrega: null, data_assinatura_entrega: null, tempo_estimado: null,
    delivery_method: null, laudo_tecnico: null, laudo_tecnico_en: null,
    descricao_problema: null, solucao_proposta: null,
  }],
  recebimentos: [],
  orcamentos: [{ id: 'q1', empresa_id: companyId, cliente_id: 'c1', ordem_servico_id: 'o1', numero: '0040/26', numero_pedido: null, status: 'aprovado', created_at: '2026-12-01' }],
  customer_portal_comments: [],
  documentos_ordem: [{
    id: 'd1', empresa_id: companyId, ordem_servico_id: 'o1',
    arquivo_url: 'https://project.supabase.co/storage/v1/object/public/documentos-tecnicos/o1_drawing.pdf',
    nome_arquivo: 'Cylinder drawing.pdf', tipo_arquivo: 'application/pdf', tamanho_bytes: 2048,
  }],
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: (field: string, value: unknown) => { calls.push({ table, field, value }); return chain; },
        order: () => chain,
        range: () => Promise.resolve({ data: rows[table] || [], error: null }),
      };
      return chain;
    },
  },
}));
vi.mock('@/contexts/EmpresaContext', () => ({ useEmpresa: () => ({ empresaAtual: { id: companyId, nome: 'MEC HYDRO' } }) }));
vi.mock('@/contexts/LanguageContext', () => ({ useLanguage: () => ({ language: 'en' }), useOptionalLanguage: () => null }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/customers/CustomerDashboardTools', () => ({ CustomerDashboardTools: () => null, CustomerPortalLogins: () => null }));
vi.mock('@/components/customers/OpenInvoicesReport', () => ({ OpenInvoicesReport: () => null }));
vi.mock('@/lib/customer-report-pdf', () => ({ downloadCustomerReport: vi.fn() }));

describe('staff customer documents', () => {
  beforeEach(() => { calls.length = 0; });

  it('loads and opens the customer order documents instead of showing a load error', async () => {
    render(<MemoryRouter initialEntries={['/customers/c1']}><Routes><Route path="/customers/:id" element={<Customers />} /></Routes></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'MH-001-26' }));
    expect(await screen.findByRole('link', { name: 'Open document Cylinder drawing.pdf' })).toHaveAttribute('href', rows.documentos_ordem[0].arquivo_url);
    expect(screen.queryByText('Documents could not be loaded. Use Refresh orders to try again.')).not.toBeInTheDocument();
    expect(calls).toContainEqual({ table: 'documentos_ordem', field: 'empresa_id', value: companyId });
  });
});

 it('shows a standalone customer quote without pretending it has a work order',async()=>{
  rows.orcamentos.push({id:'q71',empresa_id:companyId,cliente_id:'c1',ordem_servico_id:null,numero:'0071/26',status:'finalizado',created_at:'2026-12-18',assunto_proposta:'Sensor'});
  try {
   render(<MemoryRouter initialEntries={['/customers/c1']}><Routes><Route path="/customers/:id" element={<Customers/>}/></Routes></MemoryRouter>);
   fireEvent.click(await screen.findByRole('button',{name:'Quote 0071/26'}));
   expect(screen.getByText('Sensor')).toBeInTheDocument();
   expect(screen.queryByRole('link',{name:'Open Order'})).toBeNull();
   expect(screen.queryByLabelText('Add a comment')).toBeNull();
   expect(calls).toContainEqual({table:'orcamentos',field:'empresa_id',value:companyId});
  } finally {rows.orcamentos.pop();}
 });
