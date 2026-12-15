import { describe, expect, it, vi } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { gerarOrcamentoModernoPDF } from './orcamento-modern-pdf';

vi.mock('@/lib/pdf-logo-utils', () => ({ addLogoToPDF: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => {
  const q: any = {}; for (const method of ['select', 'eq', 'in']) q[method] = () => q;
  q.limit = async () => ({ data: [{ id: 'order', numero_ordem: 'MH-133-26' }], error: null });
  return q;
} } }));

const subject = 'NOME: CILINDRO AR; APLICACAO: FORNO KILN; REFERENCIA/FABRICANTE : A4-C-B4.0V12.00N1.00V2-1 1/YATES';
async function generate(assunto_proposta: string, extra = {}, itens = [{ tipo: 'peca', descricao: 'GAXETA - VITON - 31,7 X 25,4 X 6,3', quantidade: 1 }]) {
  return await gerarOrcamentoModernoPDF({
    orcamento: { id: 'quote', numero: '0370/26', status: 'pendente', cliente_nome: 'NOVELIS DO BRASIL LTDA.', assunto_proposta,
      ordem_referencia: 'MH-133-26', numero_nota_entrada: '1007198', valor: 4305, data_orcamento: '2026-12-15T12:00:00Z',
      validade_proposta: 30, garantia: '12', frete: 'CIF', condicao_pagamento: '05 DDL', prazo_entrega: '5', ...extra },
    itens, fotos: [], dadosTecnicos: { camisa: '101,6', curso: '300', pressaoTrabalho: '6 BAR' }, laudo: '', clienteDoc: 'N/A',
    empresa: { id: 'brazil', nome: 'MEC HIDRO', razao_social: 'MEC HIDRO Mecanica e Hidráulica Ltda', email: 'contato@mechidro.com.br', telefone: '(19) 3026-6227', cnpj: '03.328.334/0001-87' }, language: 'pt-BR', somenteBytes: true,
  }) as ArrayBuffer;
}
async function pages(bytes: ArrayBuffer) {
  const pdf = await getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
  return await Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => {
    const page = await pdf.getPage(i + 1); const content = await page.getTextContent();
    return content.items.map(item => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' ');
  }));
}
function expectCommercialFirst(text: string) {
  for (const value of ['NOVELIS DO BRASIL LTDA.', 'VALOR TOTAL', 'VALIDADE', '30 dias', 'GARANTIA', '12 meses', 'FRETE', 'CIF', 'Pagamento:', '05 DDL', 'Prazo de entrega:', '5']) expect(text).toContain(value);
}
describe('Brazilian commercial first page', () => {
  it('keeps quote 0370/26 total and terms on page 1 with the long uploaded subject and reference QR', async () => {
    const bytes = await generate(subject); const texts = await pages(bytes);
    expectCommercialFirst(texts[0]); expect(texts[0]).toMatch(/R\$\s*4\.305,00/);
    expect(texts).toHaveLength(2); expect(texts[1]).toContain('Escopo técnico'); expect(texts[1]).not.toContain('VALOR TOTAL');
    mkdirSync('/tmp/brazil-quote-qa', { recursive: true }); writeFileSync('/tmp/brazil-quote-qa/0370.pdf', new Uint8Array(bytes));
  });
  it('abbreviates extremely long printed subjects without changing the saved subject', async () => {
    const long = (subject + ' ').repeat(80); const extra = { assunto_proposta: long };
    const texts = await pages(await generate(long, extra));
    expectCommercialFirst(texts[0]); expect(texts[0]).toContain('...'); expect(extra.assunto_proposta).toBe(long);
    expect(texts).toHaveLength(2);
  });
  it('keeps the original and discounted amounts plus multiple-unit pricing on page 1', async () => {
    const texts = await pages(await generate(subject.repeat(10), { desconto_percentual: 10 }, [{ tipo: 'peca', descricao: subject.repeat(5), quantidade: 2, valorUnitario: 2152.5 } as any]));
    expectCommercialFirst(texts[0]); expect(texts[0]).toContain('PREÇO UNITÁRIO'); expect(texts[0]).toContain('QUANTIDADE');
    expect(texts[0]).toMatch(/R\$\s*4\.305,00/); expect(texts[0]).toMatch(/R\$\s*3\.874,50/);
    expect(texts[1]).toContain('Escopo técnico');
  });
});
