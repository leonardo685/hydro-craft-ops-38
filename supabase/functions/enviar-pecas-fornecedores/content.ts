export const esc = (value: string) => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function savedEmails(s: {email?:string|null;email_cotacao?:string|null;emails_adicionais?:string[]|null}) {
  return [...new Set([s.email,s.email_cotacao,...(s.emails_adicionais||[])].filter((v):v is string=>!!v).map(v=>v.trim().toLowerCase()))];
}
export function partsEmail(parts: {descricao:string;codigo?:string|null;quantidade:number;[key:string]:unknown}[], note:string, english:boolean) {
  return `<div style="font-family:Arial,sans-serif"><h2>${english?'Request for parts quotation':'Solicitação de cotação de peças'}</h2><p>${english?'Please provide unit pricing, total price, availability and delivery time (lead time in days or expected delivery date) for the following parts:':'Por favor, informe preço unitário, preço total, disponibilidade e prazo de entrega das seguintes peças:'}</p><table cellpadding="8" style="border-collapse:collapse" border="1"><tr><th>${english?'Description':'Descrição'}</th><th>${english?'Code':'Código'}</th><th>${english?'Quantity':'Quantidade'}</th></tr>${parts.map(p=>`<tr><td>${esc(p.descricao)}</td><td>${esc(p.codigo||'—')}</td><td>${p.quantidade}${typeof p.unidade==='string'?' '+esc(p.unidade):''}</td></tr>`).join('')}</table>${note?`<p style="white-space:pre-wrap">${esc(note)}</p>`:''}</div>`;
}

/** Asking a supplier as soon as an order is saved is a MEC HYDRO (US) workflow; the Brazilian company keeps its own. */
export const supportsOrderRequest = (companyName: string | null | undefined) => /mec\s*hydro/i.test(companyName || '');

export type OrderPart = { descricao: string; codigo: null; quantidade: number };
/** Picks the chosen lines from the parts saved on the order; null when a position is missing or has no description or quantity. */
export function orderParts(saved: unknown, indexes: number[]): OrderPart[] | null {
  const list = Array.isArray(saved) ? saved : [];
  const picked: OrderPart[] = [];
  for (const index of indexes) {
    const row = list[index] as { peca?: unknown; descricao?: unknown; nome?: unknown; quantidade?: unknown } | undefined;
    const descricao = String(row?.peca || row?.descricao || row?.nome || '').trim();
    const quantidade = Number(row?.quantidade ?? 1);
    if (!descricao || !(quantidade > 0)) return null;
    picked.push({ descricao, codigo: null, quantidade });
  }
  return picked;
}
