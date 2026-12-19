import { companyUiText } from "@/components/CompanyText";
import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, Edit, Users, Search, Mail, Phone, ChevronRight, KeyRound, Copy, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { CustomerOrderList } from '@/components/customers/CustomerOrderList';
import { CustomerDashboardTools, CustomerPortalLogins } from '@/components/customers/CustomerDashboardTools';
import { OpenInvoicesReport } from '@/components/customers/OpenInvoicesReport';
import { belongsToCustomer, includeStaffCustomerQuotes, type CustomerComment, type CustomerOrder } from '@/lib/customer-orders';
import { supportsCustomerDocuments } from '@/lib/company-features';
import { portalCall } from '@/lib/customer-portal-link';
import type { Database } from '@/integrations/supabase/types';
type Customer=Database['public']['Tables']['clientes']['Row'];
type Access=Database['public']['Tables']['customer_portal_access']['Row'];
async function allRows<T>(query:(offset:number)=>PromiseLike<{data:T[]|null;error:unknown}>):Promise<T[]> {
  const rows:T[]=[];
  for(let offset=0;;offset+=500){const {data,error}=await query(offset); if(error)throw error; rows.push(...(data||[])); if(!data||data.length<500)return rows;}
}
export default function Customers(){
  const {id}=useParams(); const navigate=useNavigate(); const [params]=useSearchParams();
  const {empresaAtual}=useEmpresa(); const {language}=useLanguage(); const english=language==='en';
  const [customers,setCustomers]=useState<Customer[]>([]),[orders,setOrders]=useState<CustomerOrder[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[search,setSearch]=useState(params.get('search')||'');
  const [editing,setEditing]=useState(false),[accessOpen,setAccessOpen]=useState(false),[access,setAccess]=useState<Access[]>([]),[accessLoading,setAccessLoading]=useState(false),[email,setEmail]=useState(''),[busy,setBusy]=useState(false),[form,setForm]=useState<Record<string,string>>({});
  const customer=customers.find(c=>c.id===id);
  const load=async()=>{
    if(!empresaAtual?.id)return; const companyId=empresaAtual.id; setLoading(true);setError(false);
    try {
      const showDocuments=supportsCustomerDocuments(empresaAtual.nome);
      const [cs,os,rs,qs,ms,ds]=await Promise.all([
        allRows(offset=>supabase.from('clientes').select('*').eq('empresa_id',companyId).order('id').range(offset,offset+499)),
        allRows(offset=>supabase.from('ordens_servico').select('id,empresa_id,cliente_id,cliente_nome,recebimento_id,orcamento_id,numero_ordem,equipamento,numero_serie,status,data_entrada,data_analise,data_finalizacao,data_documento_entrega,data_assinatura_entrega,tempo_estimado,delivery_method,laudo_tecnico,laudo_tecnico_en,descricao_problema,solucao_proposta').eq('empresa_id',companyId).order('id').range(offset,offset+499)),
        allRows(offset=>supabase.from('recebimentos').select('id,cliente_id').eq('empresa_id',companyId).order('id').range(offset,offset+499)),
        allRows(offset=>supabase.from('orcamentos').select('id,empresa_id,cliente_id,ordem_servico_id,numero,numero_pedido,status,created_at,assunto_proposta,data_documento_entrega,data_assinatura_entrega,data_entrega').eq('empresa_id',companyId).order('created_at',{ascending:false}).order('id').range(offset,offset+499)),
        allRows(offset=>supabase.from('customer_portal_comments').select('id,ordem_servico_id,body,author_email,created_at,from_staff').eq('empresa_id',companyId).order('created_at').order('id').range(offset,offset+499)),
        showDocuments?allRows(offset=>supabase.from('documentos_ordem').select('id,empresa_id,ordem_servico_id,arquivo_url,nome_arquivo,tipo_arquivo,tamanho_bytes').eq('empresa_id',companyId).order('created_at').order('id').range(offset,offset+499)):Promise.resolve([])
      ]);
      setCustomers(cs.sort((a,b)=>a.nome.localeCompare(b.nome)));
      const loaded=os.map(o=>{const r=rs.find(r=>r.id===o.recebimento_id);const q=qs.find(q=>q.id===o.orcamento_id)||qs.find(q=>q.ordem_servico_id===o.id);return {...o,work_order_id:o.id,quote_id:q?.id,receipt_customer_id:r?.cliente_id,quote_customer_id:q?.cliente_id,quote_status:q?.status,quote_numero:q?.numero,numero_pedido:q?.numero_pedido,comments:ms.filter(m=>m.ordem_servico_id===o.id),documents:showDocuments?ds.filter(d=>d.empresa_id===companyId&&d.ordem_servico_id===o.id).map(d=>({id:d.id,name:d.nome_arquivo,type:d.tipo_arquivo,size:d.tamanho_bytes,url:d.arquivo_url})):undefined};});
      setOrders(showDocuments?includeStaffCustomerQuotes(loaded,qs,cs):loaded.sort((a,b)=>(b.data_entrada||'').localeCompare(a.data_entrada||'')));
    } catch {setError(true);toast.error(english?'Unable to load customers':'Não foi possível carregar os clientes');}finally{setLoading(false);}
  };
  useEffect(()=>{void load();},[empresaAtual?.id]);
  const customerOrders=customer?orders.filter(o=>belongsToCustomer(o,customer,customers)):[];
  const edit=()=>{if(!customer)return;setForm(Object.fromEntries(['nome','email','telefone','endereco','cidade','estado','cep','cnpj_cpf','condicoes_pagamento','observacoes'].map(k=>[k,String(customer[k as keyof Customer]||'')])));setEditing(true);};
  const save=async()=>{
    if(!customer||!empresaAtual?.id)return;
    if(!form.nome?.trim()){toast.error('Customer name is required');return;}
    if(form.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)){toast.error('Invalid email');return;}
    setBusy(true);
    try {
      // Preserve uniquely matched legacy history before changing the customer's name.
      if(form.nome.trim()!==customer.nome){
        const legacy=customerOrders.filter(o=>!o.cliente_id&&!o.receipt_customer_id&&!o.quote_customer_id).map(o=>o.id);
        if(legacy.length){
          const {data,error}=await supabase.from('ordens_servico').update({cliente_id:customer.id}).eq('empresa_id',empresaAtual.id).in('id',legacy).is('cliente_id',null).select('id');
          if(error||data?.length!==legacy.length)throw new Error('Unable to preserve customer history');
        }
      }
      const {error}=await supabase.from('clientes').update({...form,nome:form.nome.trim()}).eq('id',customer.id).eq('empresa_id',empresaAtual.id);
      if(error)throw error;setEditing(false);await load();toast.success(english?'Customer saved':'Cliente salvo');
    }catch{toast.error('Unable to save customer');}finally{setBusy(false);}
  };
  const loadAccess=async()=>{if(!customer||!empresaAtual?.id)return;setAccessLoading(true);try{const {data,error}=await supabase.from('customer_portal_access').select('*').eq('empresa_id',empresaAtual.id).eq('cliente_id',customer.id).order('email');if(error)throw error;setAccess(data||[]);}catch{toast.error('Unable to load customer access');}finally{setAccessLoading(false);}};
  const grant=async()=>{if(!customer||!empresaAtual?.id)return;const normalized=email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)){toast.error('Invalid email');return;}setBusy(true);try{const {error}=await supabase.from('customer_portal_access').upsert({empresa_id:empresaAtual.id,cliente_id:customer.id,email:normalized,ativo:true},{onConflict:'empresa_id,cliente_id,email'});if(error)throw error;setEmail('');await loadAccess();toast.success('Customer access enabled');}catch{toast.error('Unable to enable customer access');}finally{setBusy(false);}};
  const revoke=async(a:Access)=>{if(!empresaAtual?.id)return;setBusy(true);try{const {error}=await supabase.from('customer_portal_access').update({ativo:false}).eq('id',a.id).eq('empresa_id',empresaAtual.id).eq('cliente_id',a.cliente_id);if(error)throw error;await loadAccess();}catch{toast.error('Unable to revoke access');}finally{setBusy(false);}};
  const updateOrder=async(o:CustomerOrder,changes:{delivery_method?:string|null;cliente_id?:string})=>{if(!empresaAtual?.id)return;const {error}=await supabase.from('ordens_servico').update(changes).eq('id',o.work_order_id||o.id).eq('empresa_id',empresaAtual.id);if(error)throw error;setOrders(prev=>prev.map(row=>(row.work_order_id||row.id)===(o.work_order_id||o.id)?{...row,...changes}:row));};
  const reply=async(o:CustomerOrder,body:string)=>{
    if(!customer||!empresaAtual?.id)throw new Error('');
    const result=await portalCall<{comment:CustomerComment}>({action:'reply',empresa_id:empresaAtual.id,cliente_id:customer.id,ordem_id:o.work_order_id||o.id,body});
    if(result.error||!result.data?.comment)throw new Error(result.status===404?(english?"This job is not on the customer's dashboard yet, so it cannot receive comments.":'Este serviço ainda não aparece no dashboard do cliente e não pode receber comentários.'):result.error||'');
    const saved=result.data.comment;
    setOrders(prev=>prev.map(row=>(row.work_order_id||row.id)===(o.work_order_id||o.id)?{...row,comments:[...(row.comments||[]),saved]}:row));
    return saved;
  };
  return <AppLayout><div className="max-w-6xl mx-auto space-y-7">
    {loading?<div className="flex items-center justify-center py-20"><Loader2 className="animate-spin h-6 w-6"/></div>:error?<div className="py-12 text-center"><p>{english?'Unable to load customers.':companyUiText("Não foi possível carregar os clientes.")}</p><Button variant="outline" onClick={()=>void load()} className="mt-4">{english?'Retry':companyUiText("Tentar novamente")}</Button></div>:id?customer?<>
      <div className="flex flex-wrap items-center justify-between gap-3"><Button variant="ghost" title="Back to customers" onClick={()=>navigate('/customers')}><ArrowLeft className="h-4 w-4 mr-2"/>{english?'Customers':companyUiText("Clientes")}</Button><div className="flex flex-wrap gap-2"><Button variant="outline" title="Edit customer details" onClick={edit}><Edit className="h-4 w-4 mr-2"/>{english?'Edit Customer':companyUiText("Editar cliente")}</Button><Button variant="outline" title="Manage customer portal access" onClick={()=>{setAccessOpen(true);void loadAccess();}}><KeyRound className="h-4 w-4 mr-2"/>{english?'Customer Access':companyUiText("Acesso do cliente")}</Button>{empresaAtual?.id&&<CustomerDashboardTools customer={customer} companyId={empresaAtual.id} english={english} onReply={reply}/>}</div></div>
      <header className="border-b pb-6"><h1 className="text-3xl font-bold break-words">{customer.nome}</h1><div className="flex flex-wrap gap-5 mt-4 text-muted-foreground"><span className="flex items-center gap-2"><Mail className="h-4 w-4"/>{customer.email||'—'}</span><span className="flex items-center gap-2"><Phone className="h-4 w-4"/>{customer.telefone||'—'}</span><span>{[customer.endereco,customer.cidade,customer.estado,customer.cep].filter(Boolean).join(', ')}</span></div></header>
      {empresaAtual?.id&&<CustomerPortalLogins customerId={customer.id} companyId={empresaAtual.id} english={english}/>}
      {empresaAtual?.id&&<OpenInvoicesReport company={empresaAtual} companyId={empresaAtual.id} customer={customer}/>}
      <CustomerOrderList orders={customerOrders} company={empresaAtual||{nome:''}} customerName={customer.nome} english={english} internal onComment={async(o,body)=>{await reply(o,body);}} onDeliveryMethod={(o,m)=>updateOrder(o,{delivery_method:m==='unspecified'?null:m})} onLinkCustomer={o=>updateOrder(o,{cliente_id:customer.id})}/>
      </>:<p>{english?'Customer not found.':companyUiText("Cliente não encontrado.")}</p>:<>
      <header className="flex items-center justify-between border-b pb-5"><div><h1 className="text-3xl font-bold">{english?'Customers':companyUiText("Clientes")}</h1><p className="text-muted-foreground mt-2">{customers.length} {english?'customers':companyUiText("clientes")}</p></div><Users className="h-8 w-8 text-primary"/></header>
      <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" aria-label="Search customers" placeholder={english?'Search customers':companyUiText("Buscar clientes")} value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <div className="divide-y border-y">{customers.filter(c=>[c.nome,c.email,c.cnpj_cpf].some(v=>v?.toLowerCase().includes(search.toLowerCase()))).map(c=><Button key={c.id} variant="ghost" className="w-full h-auto rounded-none p-4 justify-between gap-4 text-left" title="View customer details and orders" onClick={()=>navigate(`/customers/${c.id}`)}><span className="min-w-0"><span className="font-semibold block whitespace-normal break-words text-base">{c.nome}</span><span className="block text-muted-foreground font-normal mt-1 whitespace-normal break-words">{c.email||c.telefone||'—'}</span></span><ChevronRight className="h-5 w-5 shrink-0"/></Button>)}</div>
      {!customers.length&&<p className="text-center text-muted-foreground py-12">{english?'No customers yet.':companyUiText("Nenhum cliente cadastrado.")}</p>}</>}
    </div>
    <Dialog open={editing} onOpenChange={setEditing}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{english?'Edit Customer':companyUiText("Editar cliente")}</DialogTitle></DialogHeader><form onSubmit={e=>{e.preventDefault();void save();}} className="grid grid-cols-2 gap-4">{Object.entries(form).map(([key,value])=><div key={key} className={['nome','email','endereco','observacoes'].includes(key)?'col-span-2':''}><Label htmlFor={`customer-${key}`}>{({nome:'Name',email:'Email',telefone:'Phone',endereco:'Address',cidade:'City',estado:'State',cep:'ZIP',cnpj_cpf:'Tax ID',condicoes_pagamento:'Payment Terms',observacoes:'Notes'} as Record<string,string>)[key]}</Label><Input id={`customer-${key}`} required={key==='nome'} value={value} onChange={e=>setForm({...form,[key]:e.target.value})}/></div>)}<Button type="submit" disabled={busy} className="col-span-2">{english?'Save Customer':companyUiText("Salvar cliente")}</Button></form></DialogContent></Dialog>
    <Dialog open={accessOpen} onOpenChange={setAccessOpen}><DialogContent><DialogHeader><DialogTitle>{english?'Customer Portal Access':companyUiText("Acesso ao portal do cliente")}</DialogTitle></DialogHeader><div className="space-y-4"><div className="flex gap-2"><Input aria-label="Customer access email" type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)}/><Button disabled={busy} onClick={()=>void grant()} title="Enable access for this email"><KeyRound className="h-4 w-4 mr-2"/>{english?'Enable':companyUiText("Ativar")}</Button></div>{accessLoading?<Loader2 className="h-5 w-5 animate-spin"/>:access.filter(a=>a.ativo).map(a=><div key={a.id} className="flex items-center justify-between gap-3"><span className="break-all text-sm">{a.email}</span><Button variant="ghost" size="icon" disabled={busy} title="Revoke customer access" aria-label={`Revoke ${a.email}`} onClick={()=>void revoke(a)}><Trash2 className="h-4 w-4 text-destructive"/></Button></div>)}<Button variant="outline" className="w-full" title="Copy customer login link" onClick={()=>void navigator.clipboard.writeText(`${window.location.origin}/customer-portal`).then(()=>toast.success('Portal link copied')).catch(()=>toast.error('Unable to copy link'))}><Copy className="h-4 w-4 mr-2"/>{english?'Copy Login Link':companyUiText("Copiar link de acesso")}</Button></div></DialogContent></Dialog>
    </AppLayout>;
}
