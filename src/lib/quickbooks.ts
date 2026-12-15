import { supabase } from '@/integrations/supabase/client';

export const QUICKBOOKS = 'QuickBooks';
export type SourceLine = { id: string; origem: string; status: string; tipo: string; valor: number; data: string };
const day = (d: string) => Date.parse(d.slice(0, 10) + 'T12:00:00Z') / 86400000;

/**
 * The same purchase can arrive from a bank statement and from QuickBooks. Each QuickBooks line is paired with at most one
 * statement line of the same direction and exact amount dated within 4 days (nearest first), whatever order they arrived in.
 * `copies` are the pending lines that must not be recorded again: the QuickBooks side, or the statement side once the
 * QuickBooks line was the one reconciled.
 */
export function quickbooksPairs(lines: SourceLine[]) {
  const byAmount = new Map<string, SourceLine[]>();
  for (const l of lines) if (l.origem !== QUICKBOOKS) { const k = `${l.tipo}|${Number(l.valor).toFixed(2)}`; byAmount.set(k, [...(byAmount.get(k) || []), l]); }
  const taken = new Set<string>(), partner = new Map<string, string>(), copies = new Set<string>();
  const order = (a: SourceLine, b: SourceLine) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id);
  for (const q of lines.filter(l => l.origem === QUICKBOOKS).sort(order)) {
    const match = (byAmount.get(`${q.tipo}|${Number(q.valor).toFixed(2)}`) || []).filter(s => !taken.has(s.id) && Math.abs(day(s.data) - day(q.data)) <= 4)
      .sort((a, b) => Math.abs(day(a.data) - day(q.data)) - Math.abs(day(b.data) - day(q.data)) || order(a, b))[0];
    if (!match) continue;
    taken.add(match.id); partner.set(q.id, match.id); partner.set(match.id, q.id);
    if (q.status === 'pendente') copies.add(q.id);
    else if (q.status === 'conciliado' && match.status === 'pendente') copies.add(match.id);
  }
  return { partner, copies };
}

/** Opening the cash flow brings new QuickBooks expenses at most once an hour; the Sync button is always available. */
export const quickbooksSyncDue = (last: string | null | undefined, now = Date.now()) => !last || now - Date.parse(last) > 3600000;

export type QuickBooksStatus = { configured: boolean; connection: { nome_empresa: string | null; status: string; sincronizar_desde: string; ultima_sincronizacao: string | null; ultimo_resumo: { found: number; added: number; skipped: number } | null } | null };
/** Calls the QuickBooks service and returns its own message instead of a generic one. */
export async function quickbooksCall<T>(action: 'status' | 'connect' | 'sync' | 'disconnect', empresaId: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('quickbooks', { body: { action, empresa_id: empresaId, origin: window.location.origin } });
  if (!error) return data as T;
  let message = '';
  try { message = (await (error as { context?: Response }).context?.json())?.error || ''; } catch { /* keep the generic message */ }
  throw new Error(message || 'QuickBooks is unavailable right now. Nothing was changed.');
}
