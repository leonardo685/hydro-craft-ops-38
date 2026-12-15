import {useMemo,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useSearchParams} from 'react-router-dom';
import {toast} from 'sonner';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Badge} from '@/components/ui/badge';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {supabase} from '@/integrations/supabase/client';
import {useEmpresa} from '@/contexts/EmpresaContext';
import type {CategoriaFinanceira} from '@/hooks/use-categorias-financeiras';
import {supportsStatementReconciliation} from '@/lib/company-features';
import {statementMatches,type LedgerEntry} from '@/lib/statement-review';
import {QUICKBOOKS,quickbooksPairs} from '@/lib/quickbooks';

type Line={id:string;conta_bancaria:string;origem:string;data:string;descricao:string;valor:number;tipo:string;transferencia:boolean;categoria_id:string|null;fornecedor_cliente:string|null;status:string;lancamento_id:string|null;categoria_origem:string|null};
type Edit={categoryId?:string;contact?:string;matchId?:string};
type Props={categorias:CategoriaFinanceira[];onReconciled:()=>void;onCategoriesChanged?:()=>void;/** Shows only QuickBooks expenses and words the action as an approval. */quickbooksOnly?:boolean};
const VIEWS=[['pendente','To reconcile'],['conciliado','Reconciled'],['ignorado','Ignored']] as const;
const field='h-9 rounded-md border border-input bg-background px-2 text-sm';
const dollars=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const usDay=(d:string)=>`${d.slice(5,7)}/${d.slice(8,10)}/${d.slice(0,4)}`;
async function all<T>(page:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown}>){
 const rows:T[]=[];
 for(let from=0;;from+=1000){const {data,error}=await page(from,from+999);if(error)throw error;rows.push(...(data||[]));if((data||[]).length<1000)return rows;}
}

/** Saved bank-statement lines stay here, outside the cash flow, until each one is reconciled, matched or ignored. */
export function StatementReconciliation({categorias,onReconciled,onCategoriesChanged,quickbooksOnly=false}:Props){
 const {empresaAtual}=useEmpresa();const empresaId=empresaAtual?.id;
 const enabled=!!empresaId&&supportsStatementReconciliation(empresaAtual?.nome);
 const client=useQueryClient();const [params,setParams]=useSearchParams();
 const view=VIEWS.some(v=>v[0]===params.get('stmt'))?params.get('stmt')!:'pendente';
 const account=params.get('stmtAccount')||'',search=params.get('stmtQ')||'';
 const setParam=(key:string,value:string)=>setParams(prev=>{const next=new URLSearchParams(prev);if(value)next.set(key,value);else next.delete(key);return next;},{replace:true});
 const [edits,setEdits]=useState<Record<string,Edit>>({}),[picked,setPicked]=useState<Set<string>>(new Set()),[limit,setLimit]=useState(100),[busy,setBusy]=useState(false),[thinking,setThinking]=useState('');
 const [createdCategories,setCreatedCategories]=useState<CategoriaFinanceira[]>([]),[categoryLine,setCategoryLine]=useState<Line|null>(null);
 const [categoryName,setCategoryName]=useState(''),[categoryParent,setCategoryParent]=useState(''),[creatingCategory,setCreatingCategory]=useState(false);
 const options=useMemo(()=>{const byId=new Map<string,CategoriaFinanceira>();for(const c of [...categorias,...createdCategories])byId.set(c.id,c);return [...byId.values()].sort((a,b)=>a.codigo.localeCompare(b.codigo,undefined,{numeric:true}));},[categorias,createdCategories]);
 const lines=useQuery({queryKey:['extrato-transacoes',empresaId],enabled,queryFn:()=>all<Line>((from,to)=>supabase.from('extrato_transacoes').select('id,conta_bancaria,origem,data,descricao,valor,tipo,transferencia,categoria_id,fornecedor_cliente,status,lancamento_id,categoria_origem').eq('empresa_id',empresaId!).order('data').order('id').range(from,to))});
 const ledger=useQuery({queryKey:['extrato-lancamentos',empresaId],enabled,queryFn:()=>all<LedgerEntry>((from,to)=>supabase.from('lancamentos_financeiros').select('id,tipo,descricao,valor,data_realizada,data_esperada').eq('empresa_id',empresaId!).order('id').range(from,to))});
 const data=useMemo(()=>lines.data||[],[lines.data]);
 // Pairing with statements always uses every line; only what is listed is narrowed to QuickBooks.
 const scope=useMemo(()=>quickbooksOnly?data.filter(l=>l.origem===QUICKBOOKS):data,[data,quickbooksOnly]);
 const used=useMemo(()=>new Set(data.flatMap(l=>l.lancamento_id?[l.lancamento_id]:[])),[data]);
 const pairs=useMemo(()=>quickbooksPairs(data),[data]);
 const byId=useMemo(()=>new Map(data.map(l=>[l.id,l])),[data]);
 const accounts=useMemo(()=>[...new Set(scope.map(l=>l.conta_bancaria))].sort(),[scope]);
 const shown=useMemo(()=>{const q=search.trim().toLowerCase();return scope.filter(l=>l.status===view&&(!account||l.conta_bancaria===account)&&(!q||l.descricao.toLowerCase().includes(q)));},[scope,view,account,search]);
 if(!enabled||(!quickbooksOnly&&!lines.isLoading&&!lines.isError&&!data.length))return null;
 // A statement line with no choice yet borrows the category and supplier of the same purchase in QuickBooks.
 const twin=(l:Line)=>l.origem===QUICKBOOKS?undefined:byId.get(pairs.partner.get(l.id)||'');
 const value=(l:Line)=>{const q=twin(l),sameKind=!!q&&options.some(c=>c.id===q.categoria_id&&c.classificacao===l.tipo);return {categoryId:edits[l.id]?.categoryId??l.categoria_id??(sameKind?q!.categoria_id!:''),contact:edits[l.id]?.contact??l.fornecedor_cliente??q?.fornecedor_cliente??'',matchId:edits[l.id]?.matchId??''};};
 const edit=(id:string,patch:Edit)=>setEdits(prev=>({...prev,[id]:{...prev[id],...patch}}));
 const chosen=shown.filter(l=>picked.has(l.id));
 const isCopy=(l:Line)=>l.status==='pendente'&&pairs.copies.has(l.id);
 const selectable=shown.filter(l=>!l.transferencia&&!isCopy(l));
 // Lines ready to record: a category or an existing entry is already chosen.
 const categorized=view==='pendente'?selectable.filter(l=>value(l).categoryId||value(l).matchId):[];
 const qbCopies=shown.filter(l=>l.origem===QUICKBOOKS&&isCopy(l));
 const refresh=async()=>{setPicked(new Set());await Promise.all([client.invalidateQueries({queryKey:['extrato-transacoes',empresaId]}),client.invalidateQueries({queryKey:['extrato-lancamentos',empresaId]})]);};
 const run=async(work:()=>Promise<string>)=>{if(busy)return;setBusy(true);try{toast.success(await work());await refresh();}catch(e){toast.error(e instanceof Error&&e.message?e.message:'Could not update the statement lines. Nothing was changed.');}finally{setBusy(false);}};
 const reconcile=()=>run(async()=>{
  const items=chosen.map(l=>{const v=value(l);return {id:l.id,lancamento_id:v.matchId,categoria_id:v.matchId?'':v.categoryId,fornecedor_cliente:v.contact};});
  if(items.some(i=>!i.lancamento_id&&!i.categoria_id))throw new Error('Choose a category or an existing entry for every selected line.');
  let done=0;
  for(let i=0;i<items.length;i+=200){const {data:count,error}=await supabase.rpc('conciliar_extrato',{p_empresa_id:empresaId!,p_itens:items.slice(i,i+200)});if(error)throw new Error(done?`${done} lines were reconciled before an error. Review the rest and try again.`:'Could not reconcile these lines. Nothing was recorded.');done+=count||0;}
  onReconciled();return `${done} lines reconciled`;
 });
 const mark=(status:'ignorado'|'pendente',targets:Line[]=chosen)=>run(async()=>{
  const ids=targets.map(l=>l.id);
  for(let i=0;i<ids.length;i+=100){const {error}=await supabase.from('extrato_transacoes').update({status}).eq('empresa_id',empresaId!).eq('status',view).in('id',ids.slice(i,i+100));if(error)throw new Error('');}
  return status==='ignorado'?`${ids.length} lines ignored`:`${ids.length} lines returned to reconciliation`;
 });
 const remember=async(l:Line,patch:{categoria_id?:string|null;fornecedor_cliente?:string|null})=>{const {error}=await supabase.from('extrato_transacoes').update(patch).eq('id',l.id).eq('empresa_id',empresaId!);if(error)toast.error('Your choice could not be saved yet; it will still be used if you reconcile now.');};
 const createCategory=async()=>{
  const l=categoryLine,nome=categoryName.trim();if(!l||!nome||creatingCategory)return;
  setCreatingCategory(true);
  try{
   const classificacao=l.tipo==='entrada'?'entrada':'saida';
   const parent=options.find(c=>c.id===categoryParent&&c.tipo==='mae'&&c.classificacao===classificacao);
   if(categoryParent&&!parent)throw new Error('Choose a valid parent category.');
   const siblings=parent?options.filter(c=>c.tipo==='filha'&&c.categoriaMaeId===parent.id):options.filter(c=>c.tipo==='mae');
   const next=Math.max(0,...siblings.map(c=>Number(c.codigo.split('.')[parent?1:0])||0))+1;
   const codigo=parent?`${parent.codigo}.${next}`:String(next);
   const {data:created,error}=await supabase.from('categorias_financeiras').insert({codigo,nome,tipo:parent?'filha':'mae',categoria_mae_id:parent?.id||null,cor:parent?.cor||null,classificacao,empresa_id:empresaId!}).select('id,codigo,nome,tipo,categoria_mae_id,cor,classificacao').single();
   if(error)throw new Error('The category could not be created. Your expense was not changed.');
   const category:CategoriaFinanceira={id:created.id,codigo:created.codigo,nome:created.nome,tipo:created.tipo==='filha'?'filha':'mae',categoriaMaeId:created.categoria_mae_id||undefined,cor:created.cor||undefined,classificacao:created.classificacao==='entrada'?'entrada':'saida'};
   setCreatedCategories(prev=>[...prev.filter(c=>c.id!==category.id),category]);
   edit(l.id,{matchId:'',categoryId:category.id});
   setCategoryLine(null);setCategoryName('');setCategoryParent('');
   await remember(l,{categoria_id:category.id});
   onCategoriesChanged?.();
   toast.success(`${category.nome} created and selected. The expense still needs your approval.`);
  }catch(e){toast.error(e instanceof Error&&e.message?e.message:'The category could not be created. Your expense was not changed.');}
  finally{setCreatingCategory(false);}
 };
 const uncategorized=view==='pendente'?shown.filter(l=>!l.transferencia&&!isCopy(l)&&!value(l).categoryId&&!value(l).matchId):[];
 // AI runs only on this click, 100 lines per request; each suggestion is saved on its line and still needs the user's approval.
 const suggest=async()=>{
  if(busy||!uncategorized.length)return;setBusy(true);let found=0;const targets=uncategorized;
  try{
   for(let i=0;i<targets.length;i+=100){
    setThinking(`Suggesting… ${Math.min(i+100,targets.length)} of ${targets.length}`);
    const batch=targets.slice(i,i+100);
    const {data:reply,error}=await supabase.functions.invoke('statement-categories',{body:{empresa_id:empresaId!,rows:batch.map(l=>{const hint=[l.categoria_origem||twin(l)?.categoria_origem,value(l).contact].filter(Boolean).join(' · ').slice(0,300);return {id:l.id,description:l.descricao.slice(0,500),type:l.tipo,...(hint?{hint}:{})};})}});
    if(error||reply?.error)throw new Error('');
    const byCategory=new Map<string,string[]>();
    for(const s of (reply?.suggestions||[]) as {id:string;category_id:string}[])if(batch.some(l=>l.id===s.id&&options.some(c=>c.id===s.category_id&&c.classificacao===l.tipo)))byCategory.set(s.category_id,[...(byCategory.get(s.category_id)||[]),s.id]);
    for(const [categoria_id,ids] of byCategory){const {error:failed}=await supabase.from('extrato_transacoes').update({categoria_id}).eq('empresa_id',empresaId!).eq('status','pendente').in('id',ids);if(failed)throw new Error('');found+=ids.length;}
   }
   toast.success(found?`AI suggested a category for ${found} of ${targets.length} lines. Review them before approving.`:'AI could not find a clear category for these lines.');
  }catch{toast.error(found?`AI suggested ${found} categories before stopping. Try again for the rest.`:'Category suggestions are unavailable right now. Nothing was changed.');}
  finally{setThinking('');setBusy(false);await client.invalidateQueries({queryKey:['extrato-transacoes',empresaId]});}
 };
 const count=(status:string)=>scope.filter(l=>l.status===status).length;
 const total=(tipo:string)=>dollars(shown.filter(l=>l.tipo===tipo).reduce((s,l)=>s+Number(l.valor),0));
 return <Card>
  <CardHeader><CardTitle>{quickbooksOnly?'Expenses to approve':'Bank statement reconciliation'}</CardTitle><CardDescription>{quickbooksOnly?'Expenses brought from QuickBooks. Check the category, select them and approve; they do not affect balances or reports before that.':'Lines saved from your statements and from QuickBooks. They do not affect balances or reports until you reconcile them.'}</CardDescription></CardHeader>
  <CardContent className="space-y-4">
   <div className="flex flex-wrap items-center gap-2">
    {VIEWS.map(([key,label])=><Button key={key} size="sm" variant={view===key?'default':'outline'} disabled={busy} onClick={()=>{setPicked(new Set());setLimit(100);setParam('stmt',key==='pendente'?'':key);}}>{quickbooksOnly?{pendente:'To approve',conciliado:'Approved',ignorado:'Ignored'}[key]:label} ({count(key)})</Button>)}
    <select className={field} aria-label="Statement account" value={account} onChange={e=>{setPicked(new Set());setParam('stmtAccount',e.target.value);}}><option value="">All accounts</option>{accounts.map(a=><option key={a} value={a}>{a}</option>)}</select>
    <input className={field+' w-56'} aria-label="Search statement lines" placeholder="Search description…" value={search} onChange={e=>{setPicked(new Set());setParam('stmtQ',e.target.value);}}/>
    <span className="ml-auto text-sm text-muted-foreground">Deposits {total('entrada')} · Expenses {total('saida')}</span>
   </div>
   {lines.isLoading?<p className="text-sm text-muted-foreground">Loading statement lines…</p>:lines.isError?<p role="alert" className="text-sm text-destructive">The statement lines could not be loaded. Refresh the page to try again.</p>:!shown.length?<p className="text-sm text-muted-foreground">{quickbooksOnly&&view==='pendente'?'No QuickBooks expenses are waiting. Use Sync now above to check for new ones.':'No lines here.'}</p>:<>
   {view!=='conciliado'&&<div className="flex flex-wrap items-center gap-2">
    {view==='pendente'?<><Button disabled={busy||!chosen.length} onClick={reconcile}>{busy?'Processing…':`${quickbooksOnly?'Approve':'Reconcile'} ${chosen.length} selected`}</Button><Button variant="outline" disabled={busy||!categorized.length} title="Select only the lines that already have a category" onClick={()=>setPicked(new Set(categorized.map(l=>l.id)))}>Select categorized ({categorized.length})</Button><Button variant="outline" disabled={busy||!chosen.length} onClick={()=>mark('ignorado')}>Ignore selected</Button>{!!uncategorized.length&&<Button variant="secondary" disabled={busy} onClick={suggest}>{thinking||`Suggest categories with AI (${uncategorized.length})`}</Button>}{!!qbCopies.length&&<Button variant="outline" disabled={busy} onClick={()=>mark('ignorado',qbCopies)}>Ignore {qbCopies.length} QuickBooks copies</Button>}<p className="text-xs text-muted-foreground">Ignore transfers and card payments, or anything already in your cash flow. A purchase that came from both a statement and QuickBooks is recorded once: its QuickBooks copy is left unselected. AI suggestions use AI credits and only fill in the category; nothing is recorded until you {quickbooksOnly?'approve':'reconcile'}.</p></>:<Button variant="outline" disabled={busy||!chosen.length} onClick={()=>mark('pendente')}>Return {chosen.length} to reconciliation</Button>}
   </div>}
   <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left">
    {view!=='conciliado'&&<th className="p-2"><Checkbox aria-label="Select all lines" checked={!!selectable.length&&selectable.every(l=>picked.has(l.id))} onCheckedChange={v=>setPicked(v?new Set(selectable.map(l=>l.id)):new Set())}/></th>}
    {['Date','Description','Account','Amount',...(view==='pendente'?['Record as','Supplier / Customer']:[])].map(t=><th className="p-2" key={t}>{t}</th>)}
   </tr></thead><tbody>{shown.slice(0,limit).map(l=>{const v=value(l);const matches=view==='pendente'?statementMatches(l,ledger.data||[],used):[];return <tr className="border-b align-top" key={l.id}>
    {view!=='conciliado'&&<td className="p-2"><Checkbox aria-label={`Select ${l.descricao}`} checked={picked.has(l.id)} onCheckedChange={c=>setPicked(prev=>{const next=new Set(prev);if(c)next.add(l.id);else next.delete(l.id);return next;})}/></td>}
    <td className="p-2 whitespace-nowrap">{usDay(l.data)}</td>
    <td className="p-2 min-w-56"><span translate="no">{l.descricao}</span>{l.transferencia&&<Badge variant="secondary" className="ml-2">Transfer / Card payment</Badge>}{!!matches.length&&<Badge variant="outline" className="ml-2">Possible match</Badge>}{l.origem===QUICKBOOKS&&<Badge variant="outline" className="ml-2">QuickBooks</Badge>}{isCopy(l)&&<Badge variant="secondary" className="ml-2">{l.origem===QUICKBOOKS?'Already on a statement':'Recorded from QuickBooks'}</Badge>}{(l.categoria_origem||twin(l)?.categoria_origem)&&<span className="block text-xs text-muted-foreground" translate="no">QuickBooks: {l.categoria_origem||twin(l)?.categoria_origem}</span>}</td>
    <td className="p-2 whitespace-nowrap" translate="no">{l.conta_bancaria}</td>
    <td className={'p-2 whitespace-nowrap text-right font-medium '+(l.tipo==='entrada'?'text-primary':'text-destructive')}>{l.tipo==='entrada'?'+':'−'}{dollars(Number(l.valor))}</td>
    {view==='pendente'&&<><td className="p-2"><select className={field+' w-64'} aria-label={`Record ${l.descricao} as`} disabled={busy} value={v.matchId?`m:${v.matchId}`:v.categoryId} onChange={e=>{const chosenValue=e.target.value;if(chosenValue.startsWith('m:'))edit(l.id,{matchId:chosenValue.slice(2)});else{edit(l.id,{matchId:'',categoryId:chosenValue});void remember(l,{categoria_id:chosenValue||null});}}}>
      <option value="">Choose…</option>
      {!!matches.length&&<optgroup label="Already in the system">{matches.slice(0,10).map(m=><option key={m.id} value={`m:${m.id}`}>{m.descricao.slice(0,60)} ({m.data_realizada?'paid '+usDay(m.data_realizada):'open'})</option>)}</optgroup>}
      <optgroup label="New entry in category">{options.filter(c=>c.classificacao===l.tipo).map(c=><option key={c.id} value={c.id}>{c.codigo} — {c.nome}</option>)}</optgroup>
     </select><Button type="button" variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" aria-label={`Create category for ${l.descricao}`} disabled={busy} onClick={()=>{setCategoryLine(l);setCategoryName('');setCategoryParent('');}}>+ New category</Button></td>
     <td className="p-2"><input className={field+' w-40'} aria-label={`Contact for ${l.descricao}`} translate="no" disabled={busy||!!v.matchId} value={v.contact} onChange={e=>edit(l.id,{contact:e.target.value})} onBlur={e=>{if((l.fornecedor_cliente||'')!==e.target.value.trim())void remember(l,{fornecedor_cliente:e.target.value.trim()||null});}}/></td></>}
   </tr>;})}</tbody></table></div>
   {shown.length>limit&&<Button variant="outline" onClick={()=>setLimit(limit+100)}>Show 100 more ({shown.length-limit} hidden)</Button>}
   </>}
  </CardContent>
  <Dialog open={!!categoryLine} onOpenChange={open=>{if(!open&&!creatingCategory)setCategoryLine(null);}}>
   <DialogContent>
    <DialogHeader><DialogTitle>{categoryLine?.tipo==='entrada'?'Create income category':'Create expense category'}</DialogTitle><DialogDescription>Create a main category or place it under an existing one. Its code is assigned automatically.</DialogDescription></DialogHeader>
    <form className="space-y-4" onSubmit={e=>{e.preventDefault();void createCategory();}}>
     <div className="space-y-2"><Label htmlFor="new-statement-category">Category name</Label><Input id="new-statement-category" translate="no" autoFocus required maxLength={120} value={categoryName} disabled={creatingCategory} onChange={e=>setCategoryName(e.target.value)} placeholder="e.g. Equipment rental"/></div>
     <div className="space-y-2"><Label htmlFor="new-statement-parent">Parent category (optional)</Label><select id="new-statement-parent" className={field+' w-full'} value={categoryParent} disabled={creatingCategory} onChange={e=>setCategoryParent(e.target.value)}><option value="">No parent — create a main category</option>{options.filter(c=>c.tipo==='mae'&&c.classificacao===categoryLine?.tipo).map(c=><option key={c.id} value={c.id}>{c.codigo} — {c.nome}</option>)}</select></div>
     <DialogFooter><Button type="button" variant="outline" disabled={creatingCategory} onClick={()=>setCategoryLine(null)}>Cancel</Button><Button type="submit" disabled={creatingCategory||!categoryName.trim()}>{creatingCategory?'Creating…':'Create category'}</Button></DialogFooter>
    </form>
   </DialogContent>
  </Dialog>
 </Card>;
}
