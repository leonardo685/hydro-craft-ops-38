import type { LancamentoFinanceiro } from '@/hooks/use-lancamentos-financeiros';

/** One income entry as the duplicate review sees it. `bank` = confirmed by a reconciled statement line. */
export type Income = { id: string; description: string; amount: number; date: string; paid: boolean; account: string; customer: string; bank: boolean };
export type Finding = { kind: 'duplicate' | 'not_income'; ids: string[]; remove: string[]; settle: string; reason: string };
export type RawFinding = { kind: string; ids: string[]; remove_ids: string[]; settle_id: string; reason: string };

const cents = (v: number) => Math.round(v * 100);
const isInvoice = (r: Income) => /^invoice\s/i.test(r.description);
export const MAX_ROWS = 400;

/** Incomes worth reviewing: installment parents repeat their children's money, so they are never candidates. */
export function reviewRows(entries: LancamentoFinanceiro[], bankIds: Set<string>): Income[] {
  return entries.filter(l => l.tipo === 'entrada' && Number(l.valor) > 0 && !(!l.lancamentoPaiId && l.numeroParcelas && l.numeroParcelas > 1))
    .map(l => ({ id: l.id, description: l.descricao || '', amount: Number(l.valor), date: (l.dataRealizada || l.dataEsperada).toISOString().slice(0, 10),
      paid: !!l.pago, account: l.contaBancaria || '', customer: (l.fornecedorCliente || '').trim(), bank: bankIds.has(l.id) }));
}

/**
 * What is sent for review: every set of incomes with exactly the same amount (possible double entries), plus received
 * incomes that are not invoices (possible transfers recorded as income). Newest first, bounded so one request fits.
 */
export function reviewRequest(rows: Income[]) {
  const byAmount = new Map<number, Income[]>();
  for (const r of rows) byAmount.set(cents(r.amount), [...(byAmount.get(cents(r.amount)) || []), r]);
  const newest = (a: Income, b: Income) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
  const groups = [...byAmount.values()].filter(g => g.length > 1).map(g => g.sort(newest).slice(0, 15)).sort((a, b) => b[0].amount - a[0].amount);
  const sent: Income[] = [], kept: string[][] = [];
  for (const g of groups) { if (sent.length + g.length > MAX_ROWS) break; sent.push(...g); kept.push(g.map(r => r.id)); }
  const grouped = new Set(sent.map(r => r.id));
  const others = rows.filter(r => !grouped.has(r.id) && r.paid && !isInvoice(r)).sort(newest).slice(0, Math.max(0, Math.min(150, MAX_ROWS - sent.length)));
  return { groups: kept, rows: [...sent, ...others] };
}

/** Accepts only suggestions that are safe to act on: known entries, equal amounts, and always one entry left. */
export function validFindings(rows: Income[], raw: RawFinding[]): Finding[] {
  const byId = new Map(rows.map(r => [r.id, r])), used = new Set<string>(), out: Finding[] = [];
  for (const f of raw) {
    const ids = [...new Set(f.ids)], remove = [...new Set(f.remove_ids)];
    if (!ids.length || ids.some(id => !byId.has(id) || used.has(id)) || !remove.length || remove.some(id => !ids.includes(id))) continue;
    if (f.kind === 'not_income') { if (ids.length !== 1) continue; }
    else if (f.kind === 'duplicate') {
      if (ids.length < 2 || remove.length >= ids.length || new Set(ids.map(id => cents(byId.get(id)!.amount))).size !== 1) continue;
    } else continue;
    ids.forEach(id => used.add(id));
    const settle = f.kind === 'duplicate' && ids.includes(f.settle_id) && !remove.includes(f.settle_id) ? f.settle_id : '';
    out.push({ kind: f.kind, ids, remove, settle, reason: String(f.reason || '').slice(0, 400) });
  }
  return out;
}

/**
 * The corrections for one finding given what the user left ticked. A removed duplicate hands its payment and bank match
 * to the entry that stays: the suggested one, otherwise an invoice entry not yet confirmed by the bank.
 */
export function corrections(finding: Finding, ticked: Set<string>, rows: Income[]): { remove: string; keep: string | null }[] {
  const remove = finding.ids.filter(id => ticked.has(id));
  if (finding.kind === 'not_income') return remove.map(id => ({ remove: id, keep: null }));
  const byId = new Map(rows.map(r => [r.id, r]));
  const staying = finding.ids.filter(id => !ticked.has(id)).map(id => byId.get(id)!).filter(Boolean);
  if (!staying.length) return [];
  const rank = (r: Income) => (r.id === finding.settle ? 0 : 4) + (isInvoice(r) ? 0 : 2) + (r.bank ? 1 : 0);
  const keep = [...staying].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date))[0].id;
  return remove.map(id => ({ remove: id, keep }));
}
