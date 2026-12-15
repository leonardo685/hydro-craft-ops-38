import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { useEmpresa } from '@/contexts/EmpresaContext';
import type { LancamentoFinanceiro } from '@/hooks/use-lancamentos-financeiros';
import { supportsIncomeReview } from '@/lib/company-features';
import { corrections, reviewRequest, reviewRows, validFindings, type Finding, type Income, type RawFinding } from '@/lib/income-review';

const dollars = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const day = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;

/** AI review of the cash flow's incomes: finds money recorded twice and removes only what the user confirms. */
export function IncomeReviewButton({ lancamentos, onChanged }: { lancamentos: LancamentoFinanceiro[]; onChanged: () => unknown }) {
  const { empresaAtual } = useEmpresa(); const empresaId = empresaAtual?.id;
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [confirming, setConfirming] = useState(false);
  const [rows, setRows] = useState<Income[]>([]), [findings, setFindings] = useState<Finding[] | null>(null), [ticked, setTicked] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState(0);
  const byId = useMemo(() => new Map(rows.map(r => [r.id, r])), [rows]);
  const plan = useMemo(() => (findings || []).flatMap(f => corrections(f, ticked, rows)), [findings, ticked, rows]);
  const total = plan.reduce((s, p) => s + (byId.get(p.remove)?.amount || 0), 0);
  if (!empresaId || !supportsIncomeReview(empresaAtual?.nome)) return null;

  // Runs only on this click. Entries matched to a statement line are marked so two real deposits are never merged.
  const analyze = async () => {
    if (busy) return; setBusy(true);
    try {
      const bank = new Set<string>();
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('extrato_transacoes').select('lancamento_id').eq('empresa_id', empresaId).not('lancamento_id', 'is', null).order('id').range(from, from + 999);
        if (error) throw new Error('');
        (data || []).forEach(l => l.lancamento_id && bank.add(l.lancamento_id));
        if (!data || data.length < 1000) break;
      }
      const incomes = reviewRows(lancamentos, bank), request = reviewRequest(incomes);
      setRows(incomes); setChecked(incomes.length);
      if (!request.rows.length) { setFindings([]); setTicked(new Set()); return; }
      const { data: reply, error } = await supabase.functions.invoke('cash-flow-review', { body: { empresa_id: empresaId, groups: request.groups,
        rows: request.rows.map(r => ({ ...r, description: r.description.slice(0, 500), account: r.account.slice(0, 200), customer: r.customer.slice(0, 200) })) } });
      if (error || reply?.error) throw new Error('');
      const found = validFindings(incomes, (reply?.findings || []) as RawFinding[]);
      setFindings(found);
      // Double entries come pre-selected; "not income" is only pointed out, because removing it changes that account's balance.
      setTicked(new Set(found.filter(f => f.kind === 'duplicate').flatMap(f => f.remove)));
    } catch { toast.error('The review is unavailable right now. Nothing in your cash flow was changed.'); }
    finally { setBusy(false); }
  };

  const apply = async () => {
    setConfirming(false); if (busy || !plan.length) return; setBusy(true); let done = 0;
    try {
      for (const step of plan) {
        const { error } = await supabase.rpc('corrigir_entrada_duplicada', { p_empresa_id: empresaId, p_remover: step.remove, p_manter: step.keep });
        if (error) throw new Error(/two real deposits|installments/.test(error.message) ? error.message : '');
        done++;
      }
      toast.success(`${done} duplicate ${done === 1 ? 'entry' : 'entries'} removed (${dollars(total)}).`);
      setFindings(null); setTicked(new Set());
    } catch (e) {
      const why = e instanceof Error && e.message ? ` ${e.message}.` : '';
      toast.error(done ? `${done} entries were removed before an error.${why} Analyze again to review the rest.` : `Nothing was removed.${why} Please try again.`);
      if (done) { setFindings(null); setTicked(new Set()); }
    } finally { setBusy(false); await onChanged(); }
  };

  const toggle = (f: Finding, id: string, on: boolean) => setTicked(prev => {
    const next = new Set(prev); if (on) next.add(id); else next.delete(id);
    // One entry of a double-recorded income always stays.
    return f.kind === 'duplicate' && f.ids.every(i => next.has(i)) ? prev : next;
  });

  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>Check duplicate incomes</Button>
    <Dialog open={open} onOpenChange={o => !busy && setOpen(o)}>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
        <DialogHeader><DialogTitle>Check duplicate incomes</DialogTitle>
          <DialogDescription>AI reviews every income in your cash flow and points out money that looks recorded twice, such as an invoice entered twice or a bank deposit recorded in addition to its invoice. Nothing is removed until you confirm. Each analysis uses AI credits.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={analyze} disabled={busy}>{busy && !findings ? 'Analyzing…' : findings ? 'Analyze again' : 'Analyze with AI'}</Button>
          {findings && <span className="text-sm text-muted-foreground">{checked} incomes checked · {findings.length} {findings.length === 1 ? 'finding' : 'findings'}</span>}
        </div>
        {findings && !findings.length && <p className="rounded-md border p-4 text-sm">No income looks recorded twice.</p>}
        {(findings || []).map((f, i) => <section key={i} className="space-y-2 rounded-md border p-3" aria-label={`Finding ${i + 1}`}>
          <div className="flex flex-wrap items-center gap-2"><Badge variant={f.kind === 'duplicate' ? 'destructive' : 'secondary'}>{f.kind === 'duplicate' ? 'Recorded twice' : 'May not be income'}</Badge><p className="text-sm">{f.reason}</p></div>
          {f.kind === 'not_income' && <p className="text-xs text-muted-foreground">Not selected automatically: removing it also changes the balance of {byId.get(f.ids[0])?.account || 'its account'}. Tick it only if this money is not revenue.</p>}
          <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>
            {f.ids.map(id => { const r = byId.get(id); if (!r) return null; const keep = plan.find(p => p.keep === id && byId.get(p.remove)?.paid && !r.paid);
              return <tr key={id} className={ticked.has(id) ? 'bg-destructive/10' : ''}>
                <td className="w-8 p-2"><Checkbox aria-label={`Remove ${r.description}, ${day(r.date)}`} checked={ticked.has(id)} disabled={busy} onCheckedChange={v => toggle(f, id, v === true)} /></td>
                <td className="whitespace-nowrap p-2">{day(r.date)}</td>
                <td className="p-2">{r.description}{r.customer && !r.description.includes(r.customer) ? ` · ${r.customer}` : ''}<div className="text-xs text-muted-foreground">{r.account}</div></td>
                <td className="whitespace-nowrap p-2 text-right font-medium">{dollars(r.amount)}</td>
                <td className="whitespace-nowrap p-2 text-right"><Badge variant="outline">{ticked.has(id) ? 'Will be removed' : keep ? 'Stays · marked received' : r.paid ? 'Received' : 'Open'}</Badge>{r.bank && <Badge variant="outline" className="ml-1">On bank statement</Badge>}</td>
              </tr>; })}
          </tbody></table></div>
        </section>)}
        {!!findings?.length && <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t bg-background pt-3">
          <span className="text-sm text-muted-foreground">{plan.length ? `${plan.length} selected · ${dollars(total)} less income` : 'Nothing selected'}</span>
          <Button variant="destructive" disabled={busy || !plan.length} onClick={() => setConfirming(true)}>{busy ? 'Removing…' : `Remove ${plan.length} selected`}</Button>
        </div>}
      </DialogContent>
    </Dialog>
    <AlertDialog open={confirming} onOpenChange={setConfirming}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove {plan.length} income {plan.length === 1 ? 'entry' : 'entries'}?</AlertDialogTitle>
        <AlertDialogDescription>{dollars(total)} will leave your cash flow and reports. When a removed entry was the one confirmed by the bank, its payment date and bank match pass to the entry that stays. This cannot be undone here.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={apply}>Remove</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </>;
}
