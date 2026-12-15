import { companyUiText } from "@/components/CompanyText";
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { supplierEmails } from '@/lib/supplier-emails';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
type Props={quote:{id:string;numero:string};language:string;onClose:()=>void};
export function EnviarPecasFornecedoresModal({quote,language,onClose}:Props){
  const {empresaAtual}=useEmpresa();const en=language==='en';const companyId=empresaAtual?.id;
  const [parts,setParts]=useState<string[]>([]),[recipients,setRecipients]=useState<Record<string,string>>({}),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState<string[]>([]);
  const query=useQuery({queryKey:['supplier-parts',companyId,quote.id],enabled:!!companyId,queryFn:async()=>{
    const [items,suppliers]=await Promise.all([
      supabase.from('itens_orcamento').select('id,descricao,codigo,quantidade').eq('empresa_id',companyId!).eq('orcamento_id',quote.id).eq('tipo','peca').order('created_at').order('id').limit(201),
      (async()=>{const rows=[];for(let offset=0;;offset+=500){const {data,error}=await supabase.from('fornecedores').select('id,nome,email,email_cotacao,emails_adicionais').eq('empresa_id',companyId!).order('nome').order('id').range(offset,offset+499);if(error)throw error;rows.push(...data);if(data.length<500)return {data:rows,error:null};}})()
    ]);if(items.error)throw items.error;if(items.data.length>200)throw new Error(en?'This quote exceeds the 200-part send limit':'Este orçamento excede o limite de 200 peças por envio');return {items:items.data,suppliers:suppliers.data};
  }});
  const send=async()=>{
    if(busy||!parts.length||!Object.keys(recipients).length)return;
    if(Object.values(recipients).some(email=>!email)){toast.error(en?'Choose an email for every selected supplier':'Escolha o e-mail de cada fornecedor selecionado');return;}
    setBusy(true);try{
      const {data,error}=await supabase.functions.invoke('enviar-pecas-fornecedores',{body:{empresaId:companyId,orcamentoId:quote.id,itemIds:parts,recipients:Object.entries(recipients).map(([fornecedorId,email])=>({fornecedorId,email})),mensagem:note}});
      if(error||!data?.results)throw new Error(en?'Unable to send. Check your connection and try again.':'Não foi possível enviar. Verifique a conexão e tente novamente.');
      const successes=data.results.filter((r:{sent:boolean})=>r.sent),failures=data.results.filter((r:{sent:boolean})=>!r.sent);
      setSent(prev=>[...prev,...successes.map((r:{fornecedorId:string})=>r.fornecedorId)]);
      setRecipients(Object.fromEntries(failures.map((r:{fornecedorId:string;email:string})=>[r.fornecedorId,r.email])));
      if(successes.length)toast.success(en?`Sent to ${successes.length} suppliers`:`Enviado a ${successes.length} fornecedores`);
      if(failures.length)toast.error(en?'Some emails failed. Retry only the remaining suppliers.':'Alguns envios falharam. Tente novamente apenas os fornecedores restantes.');
    }catch(e){toast.error((e as Error).message);}finally{setBusy(false);}
  };
  return <Dialog open onOpenChange={v=>{if(!v&&!busy)onClose();}}><DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{en?'Send parts to suppliers':companyUiText("Enviar peças aos fornecedores")} — {quote.numero}</DialogTitle><DialogDescription>{en?'Only selected descriptions, codes and quantities are sent. No prices or customer invoice are shared. Each supplier receives a separate email.':companyUiText("Somente descrições, códigos e quantidades selecionados serão enviados, sem preços ou invoice do cliente. Cada fornecedor receberá um e-mail separado.")}</DialogDescription></DialogHeader>
    {query.isLoading?<p>{en?'Loading…':companyUiText("Carregando…")}</p>:query.isError?<div><p>{en?'Unable to load parts and suppliers':companyUiText("Não foi possível carregar peças e fornecedores")}</p><Button onClick={()=>void query.refetch()}>{en?'Retry':companyUiText("Tentar novamente")}</Button></div>:<div className="space-y-6">
      <fieldset disabled={busy||!!sent.length} className="space-y-3"><legend className="font-semibold mb-2">{en?'Select parts':companyUiText("Selecione as peças")} ({parts.length})</legend>{query.data?.items.map(p=><label key={p.id} className="flex gap-3 items-center border rounded-md p-3"><Checkbox aria-label={`${en?'Select part':companyUiText("Selecionar peça")} ${p.descricao}`} checked={parts.includes(p.id)} onCheckedChange={v=>setParts(prev=>v?[...prev,p.id]:prev.filter(id=>id!==p.id))}/><span className="flex-1">{p.descricao}{p.codigo&&<span className="text-muted-foreground"> · {p.codigo}</span>}</span><span>{p.quantidade}</span></label>)}{!query.data?.items.length&&<p>{en?'No saved parts in this quote. Add parts and save the quote first.':companyUiText("Este orçamento não possui peças salvas. Adicione as peças e salve antes de enviar.")}</p>}</fieldset>
      <section className="space-y-3"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">{en?'Select suppliers and email contacts':companyUiText("Selecione fornecedores e e-mails")}</h2><Button asChild variant="link" size="sm"><Link to="/suppliers">{en?'Manage suppliers':companyUiText("Cadastrar / editar fornecedores")}</Link></Button></div>{query.data?.suppliers.map(s=>{const emails=supplierEmails(s),selected=s.id in recipients,alreadySent=sent.includes(s.id);return <div key={s.id} className="border rounded-md p-3 space-y-2"><label className="flex items-center gap-3"><Checkbox aria-label={`${en?'Select supplier':companyUiText("Selecionar fornecedor")} ${s.nome}`} disabled={busy||!emails.length||alreadySent} checked={selected||alreadySent} onCheckedChange={v=>setRecipients(prev=>{const next={...prev};if(v)next[s.id]=emails.length===1?emails[0]:'';else delete next[s.id];return next;})}/><span>{s.nome}</span>{alreadySent&&<span className="text-primary text-sm">{en?'Sent':companyUiText("Enviado")}</span>}</label>{selected&&<div><Label htmlFor={`recipient-${s.id}`}>{en?'Email recipient':companyUiText("E-mail destinatário")}</Label><select id={`recipient-${s.id}`} className="w-full h-10 border rounded-md bg-background px-3" disabled={busy} value={recipients[s.id]} onChange={e=>setRecipients({...recipients,[s.id]:e.target.value})}><option value="">{en?'Choose an email':companyUiText("Escolha um e-mail")}</option>{emails.map(email=><option key={email} value={email}>{email}</option>)}</select></div>}{!emails.length&&<p className="text-sm text-muted-foreground">{en?'Add a supplier email first':companyUiText("Cadastre um e-mail para este fornecedor")}</p>}</div>;})}{!query.data?.suppliers.length&&<p>{en?'No suppliers saved':companyUiText("Nenhum fornecedor cadastrado")}</p>}</section>
      <div><Label htmlFor="supplier-note">{en?'Message (optional)':companyUiText("Mensagem (opcional)")}</Label><Textarea id="supplier-note" maxLength={3000} disabled={busy||!!sent.length} value={note} onChange={e=>setNote(e.target.value)}/></div>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>{en?'Close':companyUiText("Fechar")}</Button><Button title={en?'Send selected parts':companyUiText("Enviar peças selecionadas")} disabled={busy||!parts.length||!Object.keys(recipients).length||Object.values(recipients).some(e=>!e)||Object.keys(recipients).length>30} onClick={()=>void send()}>{busy?(en?'Sending…':companyUiText("Enviando…")):(en?'Send parts':companyUiText("Enviar peças"))}</Button></div>{Object.keys(recipients).length>30&&<p>{en?'Select up to 30 suppliers per send':companyUiText("Selecione até 30 fornecedores por envio")}</p>}
    </div>}
  </DialogContent></Dialog>;
}
