import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { openInvoicesFor, type OpenInvoice } from '@/lib/open-invoices';
import { downloadOpenInvoicesReport } from '@/lib/open-invoices-pdf';
import { hasFiscalBilling } from '@/lib/company-features';
import type { ReportCompany } from '@/lib/customer-report-pdf';

export function OpenInvoicesReport({ company, companyId, customer }: { company: ReportCompany; companyId: string; customer: { id: string; nome: string } }) {
  const [invoices, setInvoices] = useState<OpenInvoice[] | null>(null), [overdueOnly, setOverdueOnly] = useState(false), [busy, setBusy] = useState(false);
  const currency = hasFiscalBilling(company.nome) ? 'BRL' : 'USD';
  const money = (n: number) => n.toLocaleString(currency === 'USD' ? 'en-US' : 'pt-BR', { style: 'currency', currency });
  useEffect(() => { (async () => {
    try {
      const [q, l, orders] = await Promise.all([
        supabase.from('orcamentos').select('id,numero,status,cliente_id,cliente_nome,ordem_servico_id,numero_pedido,assunto_proposta,condicao_pagamento,data_entrega,updated_at,created_at,valor,desconto_percentual,urgency_fee_enabled,urgency_fee_percentual,tax_exempt').eq('empresa_id', companyId).eq('status', 'finalizado'),
        supabase.from('lancamentos_financeiros').select('descricao,data_esperada,data_realizada,pago').eq('empresa_id', companyId).eq('tipo', 'entrada').ilike('descricao', 'Invoice %'),
        supabase.from('ordens_servico').select('id,orcamento_id,data_documento_entrega').eq('empresa_id', companyId),
      ]);
      if (q.error || l.error || orders.error) throw q.error || l.error || orders.error;
      const quotes = (q.data || []).map(quote => {
        const linked = (orders.data || []).filter(order => quote.ordem_servico_id ? order.id === quote.ordem_servico_id : order.orcamento_id === quote.id);
        return { ...quote, delivery_date: quote.data_entrega || (linked.length === 1 ? linked[0].data_documento_entrega : null) };
      });
      setInvoices(openInvoicesFor(quotes, l.data || [], customer, company.nome));
    } catch { setInvoices([]); toast.error('Unable to load open invoices'); }
  })(); }, [companyId, customer.id]);
  const shown = (invoices || []).filter(i => !overdueOnly || i.overdue);
  const total = shown.reduce((s, i) => s + i.total, 0);
  const download = async () => { setBusy(true); try { await downloadOpenInvoicesReport(company, customer.nome, shown, overdueOnly, currency); } catch { toast.error('Unable to generate report'); } finally { setBusy(false); } };
  return <section className="space-y-4 border-b pb-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Open Invoices {invoices && <span className="text-muted-foreground text-base">({shown.length} · {money(total)})</span>}</h2>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2"><Checkbox id="overdue-only" checked={overdueOnly} onCheckedChange={v => setOverdueOnly(v === true)} /><Label htmlFor="overdue-only">Only overdue</Label></div>
        <Button onClick={() => void download()} disabled={busy || !shown.length} title="Download open invoices statement"><FileText className="h-4 w-4 mr-2" />{busy ? 'Generating…' : 'Invoices Report'}</Button>
      </div>
    </div>
    {!invoices ? <Loader2 className="animate-spin h-5 w-5" /> : !shown.length ? <p className="text-muted-foreground">{overdueOnly ? 'No overdue invoices.' : 'No open invoices.'}</p> :
      <div className="divide-y border-y text-sm">{shown.map(i => <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="font-medium">{i.numero}<span className="text-muted-foreground font-normal"> · {i.subject || '—'}{i.po ? ` · P.O. ${i.po}` : ''}</span></span>
        <span className="flex items-center gap-4 tabular-nums"><span className={i.overdue ? 'text-destructive font-medium' : 'text-muted-foreground'}>Due {i.dueDate}{i.overdue ? ` · ${i.daysOverdue}d late` : ''}</span><span className="font-semibold">{money(i.total)}</span></span>
      </div>)}</div>}
  </section>;
}
