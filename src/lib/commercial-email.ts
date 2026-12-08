import { normalizarNumeroPedido } from './pedido-utils';
import { usesShippingOrder } from './company-features';
import { explicitPOGroupQuotes } from './po-groups';

/** Commercial tab eligibility and email document type. */
export function commercialEmailType(status: string | null | undefined): "quote" | "invoice" | null {
  if (status === "rejeitado") return null;
  return ["aprovado", "faturamento", "finalizado"].includes(status || "") ? "invoice" : "quote";
}

export function commercialEmailSentAt(quote: {
  status?: string | null;
  email_quote_enviado_em?: string | null;
  email_invoice_enviado_em?: string | null;
}): string | null {
  const type = commercialEmailType(quote.status);
  if (!type) return null;
  return (type === 'invoice' ? quote.email_invoice_enviado_em : quote.email_quote_enviado_em) || null;
}

export interface EmailQuote {
  id: string;
  empresa_id?: string | null;
  status?: string | null;
  numero?: string;
  numero_pedido?: string | null;
  descricao?: string | null;
  assunto_proposta?: string | null;
  equipamento?: string | null;
  numero_nota_entrada?: string | null;
  cliente_id?: string | null;
  cliente_nome?: string | null;
  po_grupo_id?: string | null;
}

export function emailQuotePO(quote: EmailQuote): string {
  return normalizarNumeroPedido(quote.numero_pedido) || normalizarNumeroPedido(
    quote.descricao?.match(/- Número do Pedido:\s*(.+?)(?:\n|$)/)?.[1]
  );
}

export function samePOEmailQuotes(current: EmailQuote, quotes: EmailQuote[], empresaId: string): EmailQuote[] {
  if (current.empresa_id !== empresaId || commercialEmailType(current.status) !== 'invoice') return [];
  return explicitPOGroupQuotes(current, quotes, empresaId)
    .filter(quote => commercialEmailType(quote.status) === 'invoice')
    .sort((a, b) => (b.numero || '').localeCompare(a.numero || '', undefined, { numeric: true }));
}

export function emailQuoteLines(quotes: EmailQuote[], companyName: string | null | undefined): string[] {
  const valid = (v?: string | null) => /não especificado|nao especificado/i.test(v || '') ? '' : v?.trim() || '';
  return quotes.map(quote => {
    const subject = valid(quote.assunto_proposta) || valid(quote.equipamento);
    const so = String(quote.numero_nota_entrada || '').trim();
    const shipping = usesShippingOrder(companyName) && so && !/^(n\/?a|none|-+)$/i.test(so) ? ` (Shipping Order ${so})` : '';
    return `**${quote.numero || ''}**${subject ? ` regarding ${subject}` : ''}${shipping}.`;
  });
}