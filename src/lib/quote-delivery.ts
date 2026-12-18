/** Quote number as saved ("0071/26") from what the team types: "71/26", "0071-26" or just "71" (current year). */
export function normalizeQuoteNumber(raw: string, today = new Date()): string {
  const text = raw.trim();
  const full = text.match(/^(\d{1,6})\s*[/\-.]\s*(\d{2}|\d{4})$/);
  if (full) return `${full[1].padStart(4, '0')}/${full[2].slice(-2)}`;
  const short = text.match(/^(\d{1,6})$/);
  if (short) return `${short[1].padStart(4, '0')}/${String(today.getFullYear()).slice(-2)}`;
  return text;
}

export type QuoteDeliveryTarget =
  | { kind: 'quote' }
  | { kind: 'order'; numero: string }
  | { kind: 'choose'; numeros: string[] };

/** A quote with service orders is delivered through them; only a quote without any order is delivered on its own. */
export function quoteDeliveryTarget(orders: Array<{ numero_ordem: string }>): QuoteDeliveryTarget {
  const numeros = [...new Set(orders.map(order => order.numero_ordem).filter(Boolean))];
  if (!numeros.length) return { kind: 'quote' };
  if (numeros.length === 1) return { kind: 'order', numero: numeros[0] };
  return { kind: 'choose', numeros };
}

/** Storage-safe name for a quote delivery photo. */
export function quoteDeliveryPhotoPath(numero: string, extension: string, now = Date.now()): string {
  return `entregas/quote-${numero.replace(/[^A-Za-z0-9]+/g, '-')}_${now}.${extension.replace(/[^A-Za-z0-9]/g, '') || 'jpg'}`;
}
