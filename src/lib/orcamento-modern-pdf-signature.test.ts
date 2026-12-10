import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { gerarOrcamentoModernoPDF } from './orcamento-modern-pdf';
import { deliverySignatureURL } from './delivery-signature';

const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==';
const imageSources: string[] = [];

vi.mock('@/lib/pdf-logo-utils', () => ({ addLogoToPDF: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/delivery-signature', () => ({ deliverySignatureURL: vi.fn().mockResolvedValue('signature-url') }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({
            data: [{
              id: 'order-26',
              empresa_id: 'us',
              orcamento_id: 'quote-26',
              numero_ordem: 'MH-026-26',
              status: 'aprovada',
              documento_entrega_url: 'delivery-photo-url',
              assinatura_entrega_path: 'us/order-26/remote-signature.png',
              data_assinatura_entrega: '2026-12-10T01:30:00Z',
            }],
            error: null,
          }),
        })),
      })),
    })),
  },
}));

class MockImage {
  naturalWidth = 100;
  naturalHeight = 40;
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    imageSources.push(value);
    queueMicrotask(() => this.onload?.());
  }
}

async function pageText(pdf: any, pageNumber: number) {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  return content.items.map((item: any) => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' ');
}

describe('remote signature in the modern invoice', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    imageSources.length = 0;
  });

  it('adds the saved signature immediately on the final page without releasing the delivery photo early', async () => {
    vi.stubGlobal('Image', MockImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() } as any);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(JPEG);

    const bytes = await gerarOrcamentoModernoPDF({
      orcamento: {
        id: 'quote-26',
        numero: '0055/26',
        status: 'aprovado',
        cliente_nome: 'Customer',
        assunto_proposta: 'Hydraulic cylinder repair',
        data_orcamento: '2026-12-10T12:00:00Z',
        valor: 350,
        tax_exempt: true,
      },
      itens: [],
      fotos: [],
      dadosTecnicos: null,
      laudo: '',
      clienteDoc: '',
      empresa: { id: 'us', nome: 'MEC HYDRO' },
      language: 'en',
      somenteBytes: true,
    }) as ArrayBuffer;

    const pdf = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
    expect(pdf.numPages).toBe(2);
    expect(await pageText(pdf, 2)).toContain('CUSTOMER SIGNATURE');
    expect(await pageText(pdf, 2)).toContain('MH-026-26');
    expect(deliverySignatureURL).toHaveBeenCalledWith('us/order-26/remote-signature.png');
    expect(imageSources).toEqual(['signature-url']);
  });
});
