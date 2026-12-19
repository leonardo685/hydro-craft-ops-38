import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { hasFiscalBilling } from '@/lib/company-features';
import { toggleAllSelection } from '@/lib/purchasing-selection';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

type Props = { id: string | null; onClose: () => void };
export function SendQuotationDialog({id,onClose}: Props) {
  const {empresaAtual}=useEmpresa();
  const en=!hasFiscalBilling(empresaAtual?.nome);
  const text=(english:string,portuguese:string)=>en?english:portuguese;
  const [quote,setQuote]=useState<any>(null);
  const [selected,setSelected]=useState(new Set<string>());
  const [loading,setLoading]=useState(false);
  const [sending,setSending]=useState(false);
  const [failure,setFailure]=useState(false);
  const [results,setResults]=useState<any[]>([]);
  useEffect(()=>{
    if(!id||!empresaAtual?.id)return;
    setLoading(true);setQuote(null);setResults([]);setFailure(false);setSelected(new Set());
    let active=true;
    supabase.from('cotacoes').select('numero,observacoes,prazo_resposta,cotacao_itens(descricao,quantidade,unidade),cotacao_fornecedores!cotacao_fornecedores_cotacao_id_fkey(id,fornecedor_nome,fornecedor_email,enviado_em)').eq('empresa_id',empresaAtual.id).eq('id',id).single().then(({data,error})=>{
      if(!active)return;
      setQuote(data);setFailure(!!error);setLoading(false);
    });
    return()=>{active=false;};
  },[id,empresaAtual?.id]);
  const eligible=(quote?.cotacao_fornecedores||[]).filter((f:any)=>f.fornecedor_email);
  const send=async()=>{
    if(!id||!empresaAtual?.id||!selected.size)return;
    setSending(true);
    try {
      const {data,error}=await supabase.functions.invoke('enviar-pecas-fornecedores',{body:{empresaId:empresaAtual.id,cotacaoId:id,supplierIds:[...selected]}});
      if(error||data?.error)throw new Error(data?.error||error?.message);
      setResults(data.results||[]);
      const failed=(data.results||[]).filter((r:any)=>!r.sent);
      setSelected(new Set(failed.map((r:any)=>r.supplierId)));
      if(failed.length)toast.error(text('Some emails failed. Retry only the selected failed suppliers.','Alguns e-mails falharam. Tente novamente apenas os selecionados.'));
      else toast.success(text('Supplier emails sent','E-mails enviados aos fornecedores'));
    } catch(error:any){toast.error(text('Unable to send: ','Não foi possível enviar: ')+error.message);}
    finally{setSending(false);}
  };
  return <Dialog open={!!id} onOpenChange={v=>{if(!v&&!sending)onClose();}}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
    <DialogHeader><DialogTitle>{text('Send supplier quotation request','Enviar solicitação aos fornecedores')} {quote?.numero}</DialogTitle>
    <DialogDescription>{text('Select recipients below. Each supplier receives a separate email and their own response link; no customer information or internal prices are included.','Selecione os destinatários. Cada fornecedor recebe um e-mail e seu próprio link de resposta, sem dados do cliente nem preços internos.')}</DialogDescription></DialogHeader>
    {loading&&<p>{text('Loading…','Carregando…')}</p>}
    {failure&&<p role="alert">{text('Unable to load quotation. Close and try again.','Não foi possível carregar. Feche e tente novamente.')}</p>}
    {quote&&<>
      <Button variant="outline" disabled={!eligible.length||sending} onClick={()=>setSelected(prev=>toggleAllSelection(prev,eligible.map((f:any)=>f.id)))}>{text('Select all suppliers / clear','Selecionar todos os fornecedores / limpar')}</Button>
      {quote.cotacao_fornecedores.map((f:any)=><label key={f.id} className="flex gap-3 border rounded-md p-3 items-center"><Checkbox aria-label={text('Select supplier ','Selecionar fornecedor ')+f.fornecedor_nome} checked={selected.has(f.id)} disabled={!f.fornecedor_email||sending} onCheckedChange={v=>setSelected(prev=>{const next=new Set(prev);if(v)next.add(f.id);else next.delete(f.id);return next;})}/><span>{f.fornecedor_nome}<span className="block text-sm text-muted-foreground">{f.fornecedor_email||text('Add an email in Suppliers, remove this supplier from the quotation and save, then edit to add it again.','Cadastre o e-mail e selecione novamente o fornecedor ao editar.')}</span>{results.find(r=>r.supplierId===f.id)?.sent&&<span>{text('Sent','Enviado')}</span>}{results.find(r=>r.supplierId===f.id)?.sent===false&&<span className="text-destructive">{text('Failed — selected for retry','Falhou — selecionado para tentar novamente')}</span>}{results.find(r=>r.supplierId===f.id)?.recorded===false&&<span>{text('Email sent; sent date could not be saved. Do not resend.','E-mail enviado; data não salva. Não reenvie.')}</span>}</span></label>)}
      <section className="rounded-md border p-4 space-y-3"><h3 className="font-semibold">{text('Email preview','Prévia do e-mail')}</h3><p>{text('Please provide unit pricing, total price, availability and delivery time (lead time in days or expected delivery date) for the following parts:','Informe preço unitário, preço total, disponibilidade e prazo de entrega das seguintes peças:')}</p>
      <ul className="list-disc pl-5">{quote.cotacao_itens.map((i:any,index:number)=><li key={index}>{i.descricao} — {Number(i.quantidade)} {i.unidade}</li>)}</ul>
      {quote.observacoes&&<p className="whitespace-pre-wrap">{quote.observacoes}</p>}{quote.prazo_resposta&&<p>{text('Please reply by: ','Responda até: ')}{quote.prazo_resposta}</p>}
      <p>{text('Your personal link to submit prices and delivery time will be included.','Seu link individual para informar preços e prazo será incluído.')}</p><p>{empresaAtual?.nome}</p></section>
    </>}
    <DialogFooter><Button variant="outline" disabled={sending} onClick={onClose}>{text('Back to quotations','Voltar às cotações')}</Button><Button disabled={loading||sending||!selected.size||selected.size>30} onClick={send}>{sending?text('Sending…','Enviando…'):text('Send email','Enviar e-mail')}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
