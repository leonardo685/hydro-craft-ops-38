import { companyUiText } from "@/components/CompanyText";
import { useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { supplierEmails } from '@/lib/supplier-emails';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Plus, Edit, ArrowLeft, Building2, Search, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
type Supplier=Database['public']['Tables']['fornecedores']['Row'];
const blank={nome:'',email:'',email_cotacao:'',emails_adicionais:'',telefone:'',whatsapp:'',endereco:'',cidade:'',estado:'',cep:'',cnpj_cpf:'',observacoes:''};
export default function Suppliers(){
  const {id}=useParams();const [params,setParams]=useSearchParams();const {empresaAtual}=useEmpresa();const {language}=useLanguage();const en=language==='en';const qc=useQueryClient();
  const [editing,setEditing]=useState(false),[editId,setEditId]=useState<string|null>(null),[form,setForm]=useState(blank);
  const companyId=empresaAtual?.id;
  const query=useQuery({queryKey:['suppliers',companyId],enabled:!!companyId,queryFn:async()=>{
    const rows:Supplier[]=[];for(let offset=0;;offset+=500){const {data,error}=await supabase.from('fornecedores').select('*').eq('empresa_id',companyId!).order('nome').order('id').range(offset,offset+499);if(error)throw error;rows.push(...data);if(data.length<500)return rows;}
  }});
  const supplier=query.data?.find(s=>s.id===id);
  const labels:Record<keyof typeof blank,string>=en?{nome:'Name',email:'Primary email',email_cotacao:'Quotation email',emails_adicionais:'Additional emails (one per line)',telefone:'Phone',whatsapp:'WhatsApp',endereco:'Address',cidade:'City',estado:'State',cep:'ZIP',cnpj_cpf:'Tax ID',observacoes:'Notes'}:{nome:'Nome',email:'E-mail principal',email_cotacao:'E-mail de cotação',emails_adicionais:'E-mails adicionais (um por linha)',telefone:'Telefone',whatsapp:'WhatsApp',endereco:'Endereço',cidade:'Cidade',estado:'Estado',cep:'CEP',cnpj_cpf:'CPF/CNPJ',observacoes:'Observações'};
  const openForm=(s?:Supplier)=>{setEditId(s?.id||null);setForm(s?{...Object.fromEntries(Object.keys(blank).map(k=>[k,String(s[k as keyof Supplier]||'')])),emails_adicionais:(s.emails_adicionais||[]).join('\n')} as typeof blank:{...blank});setEditing(true);};
  const save=useMutation({mutationFn:async()=>{
    if(!companyId||!form.nome.trim())throw new Error(en?'Name is required':'Informe o nome');
    const extras=form.emails_adicionais.split(/[\n,;]+/).map(s=>s.trim().toLowerCase()).filter(Boolean);
    if([form.email,form.email_cotacao,...extras].filter(Boolean).some(e=>!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())))throw new Error(en?'Invalid email':'E-mail inválido');
    const payload={...form,nome:form.nome.trim(),email:form.email.trim().toLowerCase(),email_cotacao:form.email_cotacao.trim().toLowerCase(),emails_adicionais:[...new Set(extras)]};
    const result=editId?await supabase.from('fornecedores').update(payload).eq('empresa_id',companyId).eq('id',editId).select('id').single():await supabase.from('fornecedores').insert({...payload,empresa_id:companyId}).select('id').single();if(result.error)throw result.error;
  },onSuccess:async()=>{await qc.invalidateQueries({queryKey:['suppliers',companyId]});setEditing(false);toast.success(en?'Supplier saved':'Fornecedor salvo');},onError:(e:Error)=>toast.error(e.message)});
  const search=params.get('search')||'';
  return <AppLayout><div className="max-w-6xl mx-auto space-y-6">
    <header className="flex flex-wrap justify-between gap-3 border-b pb-5"><div><h1 className="text-3xl font-bold">{id&&supplier?supplier.nome:en?'Suppliers':companyUiText("Fornecedores")}</h1><p className="text-muted-foreground mt-2">{en?'Manage supplier details and email contacts':companyUiText("Cadastre fornecedores e organize os contatos de e-mail")}</p></div><Button title={en?'New supplier':companyUiText("Novo fornecedor")} onClick={()=>openForm()}><Plus className="h-4 w-4 mr-2"/>{en?'New supplier':companyUiText("Novo fornecedor")}</Button></header>
    {query.isLoading?<p>{en?'Loading suppliers…':companyUiText("Carregando fornecedores…")}</p>:query.isError?<div><p>{en?'Unable to load suppliers':companyUiText("Não foi possível carregar fornecedores")}</p><Button onClick={()=>void query.refetch()}>{en?'Retry':companyUiText("Tentar novamente")}</Button></div>:id?supplier?<>
      <div className="flex justify-between"><Button asChild variant="ghost"><Link to="/suppliers"><ArrowLeft className="h-4 w-4 mr-2"/>{en?'Suppliers':companyUiText("Fornecedores")}</Link></Button><Button variant="outline" title={en?'Edit supplier':companyUiText("Editar fornecedor")} onClick={()=>openForm(supplier)}><Edit className="h-4 w-4 mr-2"/>{en?'Edit supplier':companyUiText("Editar fornecedor")}</Button></div>
      <div className="grid gap-6 md:grid-cols-2"><section className="rounded-lg border p-6 space-y-3"><h2 className="font-semibold">{en?'Email contacts':companyUiText("Contatos de e-mail")}</h2>{supplierEmails(supplier).map(email=><p className="break-all" key={email}>{email}</p>)}{!supplierEmails(supplier).length&&<p className="text-muted-foreground">{en?'No email saved':companyUiText("Nenhum e-mail cadastrado")}</p>}</section><section className="rounded-lg border p-6 space-y-3"><h2 className="font-semibold">{en?'Supplier details':companyUiText("Dados do fornecedor")}</h2>{['telefone','whatsapp','cnpj_cpf'].map(k=><p key={k}>{labels[k]}: {supplier[k as keyof Supplier] as string||'—'}</p>)}<p>{[supplier.endereco,supplier.cidade,supplier.estado,supplier.cep].filter(Boolean).join(', ')}</p><p className="whitespace-pre-wrap">{supplier.observacoes}</p></section></div>
    </>:<p>{en?'Supplier not found':companyUiText("Fornecedor não encontrado")}</p>:<>
      <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" aria-label={en?'Search suppliers':companyUiText("Buscar fornecedores")} placeholder={en?'Search suppliers':companyUiText("Buscar fornecedores")} value={search} onChange={e=>setParams(prev=>{prev.set('search',e.target.value);return prev;})}/></div>
      <div className="divide-y border-y">{query.data?.filter(s=>[s.nome,...supplierEmails(s)].some(v=>v.toLowerCase().includes(search.toLowerCase()))).map(s=><Link key={s.id} to={`/suppliers/${s.id}`} className="flex items-center gap-4 p-4 hover:bg-muted"><Building2 className="h-5 w-5 text-primary"/><span className="flex-1 min-w-0"><span className="font-semibold block">{s.nome}</span><span className="text-sm text-muted-foreground break-all">{supplierEmails(s).join(' · ')||s.telefone||'—'}</span></span><ChevronRight className="h-4 w-4"/></Link>)}</div>{!query.data?.length&&<p>{en?'No suppliers yet. Add your first supplier.':companyUiText("Nenhum fornecedor cadastrado. Adicione o primeiro.")}</p>}
    </>}
    <Dialog open={editing} onOpenChange={v=>{if(!save.isPending)setEditing(v);}}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{editId?(en?'Edit supplier':companyUiText("Editar fornecedor")):(en?'New supplier':companyUiText("Novo fornecedor"))}</DialogTitle><DialogDescription>{en?'Save supplier details and the emails available for parts requests.':companyUiText("Salve os dados e os e-mails disponíveis para solicitar peças.")}</DialogDescription></DialogHeader><form className="grid grid-cols-2 gap-4" onSubmit={e=>{e.preventDefault();save.mutate();}}>{Object.entries(form).map(([key,value])=><div key={key} className={['nome','email','email_cotacao','emails_adicionais','endereco','observacoes'].includes(key)?'col-span-2':''}><Label htmlFor={`supplier-${key}`}>{labels[key]}</Label>{['emails_adicionais','observacoes'].includes(key)?<Textarea id={`supplier-${key}`} value={value} maxLength={3000} onChange={e=>setForm({...form,[key]:e.target.value})}/>:<Input id={`supplier-${key}`} type={['email','email_cotacao'].includes(key)?'email':'text'} maxLength={254} required={key==='nome'} value={value} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</div>)}<Button type="submit" disabled={save.isPending} className="col-span-2">{save.isPending?(en?'Saving…':companyUiText("Salvando…")):(en?'Save supplier':companyUiText("Salvar fornecedor"))}</Button></form></DialogContent></Dialog>
  </div></AppLayout>;
}
