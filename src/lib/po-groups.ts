import { normalizarNumeroPedido } from './pedido-utils';

export interface POGroupQuote {
  id: string;
  empresa_id?: string | null;
  cliente_id?: string | null;
  cliente_nome?: string | null;
  numero_pedido?: string | null;
  po_grupo_id?: string | null;
}

const customerName = (value: unknown) => String(value || '').trim().toUpperCase();
const sameCustomer = (left: POGroupQuote, right: POGroupQuote) =>
  left.cliente_id && right.cliente_id
    ? left.cliente_id === right.cliente_id
    : customerName(left.cliente_nome) === customerName(right.cliente_nome);
const samePO = (left: POGroupQuote, right: POGroupQuote) => {
  const po = normalizarNumeroPedido(left.numero_pedido);
  return Boolean(po) && normalizarNumeroPedido(right.numero_pedido).toUpperCase() === po.toUpperCase();
};

/** Matching P.O. text only makes a quote eligible; it never attaches it automatically. */
export function poAttachmentCandidates<T extends POGroupQuote>(current: T, quotes: T[], empresaId: string): T[] {
  if (current.empresa_id && current.empresa_id !== empresaId) return [];
  return quotes.filter(quote => quote.id !== current.id && quote.empresa_id === empresaId && sameCustomer(current, quote) &&
    ((current.po_grupo_id && quote.po_grupo_id === current.po_grupo_id) || samePO(current, quote)));
}

/** Only an explicit shared group can combine quotes; equal or verbal P.O. text is insufficient. */
export function explicitPOGroupQuotes<T extends POGroupQuote>(current: T, quotes: T[], empresaId: string): T[] {
  if (!current.po_grupo_id || (current.empresa_id && current.empresa_id !== empresaId) || !normalizarNumeroPedido(current.numero_pedido)) return [];
  return quotes.filter(quote => quote.id !== current.id && quote.empresa_id === empresaId &&
    quote.po_grupo_id === current.po_grupo_id && sameCustomer(current, quote) && samePO(current, quote));
}

/** Builds P.O. updates and separate group-only updates for quotes the user unchecked. */
export function planPOUpdate<T extends POGroupQuote>(current: T, candidates: T[], selectedIds: string[], scope: 'all' | 'single') {
  const selected = scope === 'all' ? candidates.filter(quote => quote.id !== current.id && selectedIds.includes(quote.id)) : [];
  const targets = [current, ...selected];
  const groupId = scope === 'all' && targets.length > 1 ? current.po_grupo_id || crypto.randomUUID() : null;
  const quotesToDetach = scope === 'all' && current.po_grupo_id
    ? candidates.filter(quote => quote.po_grupo_id === current.po_grupo_id && !selectedIds.includes(quote.id))
    : [];
  return {
    groupId,
    detached: scope === 'single' && Boolean(current.po_grupo_id),
    targets: targets.map(quote => ({ ...quote, po_grupo_id: groupId })),
    quotesToDetach: quotesToDetach.map(quote => ({ ...quote, po_grupo_id: null })),
  };
}
