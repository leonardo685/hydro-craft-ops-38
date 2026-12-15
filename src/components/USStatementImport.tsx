import {useRef,useState} from 'react';
import * as XLSX from 'xlsx';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {toast} from 'sonner';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {supabase} from '@/integrations/supabase/client';
import {useEmpresa} from '@/contexts/EmpresaContext';
import {parseUsTable,parseOfx,parseUsPdf,type PdfWord,type StatementRow} from '@/lib/us-statement';
import {statementDuplicate,statementLines,statementSuggestion,type SavedStatementEntry} from '@/lib/statement-review';

type Props={open:boolean;onOpenChange:(open:boolean)=>void;onImportComplete:()=>void;categorias:any[];contasBancarias:any[];fornecedores:any[];clientes:any[]};
type ReviewRow=StatementRow&{selected:boolean;categoryId:string;contact:string;duplicate:'new'|'possible'|'duplicate'};
const field='h-9 rounded-md border border-input bg-background px-2 text-sm';
const dollars=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
export function USStatementImport({open,onOpenChange,onImportComplete,categorias,contasBancarias,fornecedores,clientes}:Props){
 const {empresaAtual}=useEmpresa();
 const [file,setFile]=useState<File|null>(null),[account,setAccount]=useState(''),[year,setYear]=useState('');
 const [rows,setRows]=useState<ReviewRow[]>([]),[warnings,setWarnings]=useState<string[]>([]),[busy,setBusy]=useState(false);
 const lock=useRef(false); const contacts=[...fornecedores,...clientes];
 const change=(id:string,patch:Partial<ReviewRow>)=>setRows(prev=>prev.map(r=>r.id===id?{...r,...patch}:r));
 const close=(value:boolean)=>{if(busy)return;onOpenChange(value);if(!value){setRows([]);setWarnings([]);setFile(null);}};
 const process=async()=>{
 if(!file||!account||!empresaAtual?.id||lock.current)return;
 lock.current=true;setBusy(true);
 try{
 let result;
 const ext=file.name.split('.').pop()?.toLowerCase();
 if(['ofx','qfx','qbo'].includes(ext!))result=parseOfx(await file.text());
 else if(ext==='pdf'){
  pdfjs.GlobalWorkerOptions.workerSrc=worker;
  const document=await pdfjs.getDocument(await file.arrayBuffer()).promise;
  const pages:PdfWord[][]=[];
  for(let i=1;i<=document.numPages;i++){
   const page=await document.getPage(i);const content=await page.getTextContent();
   pages.push(content.items.flatMap(item=>'str' in item?[{text:item.str,x:item.transform[4],y:item.transform[5]}]:[]));
  }
  await document.destroy(); result=parseUsPdf(pages,year?Number(year):undefined);
 }else{
  const book=ext==='csv'?XLSX.read(await file.text(),{type:'string',raw:true}):XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});
  result=parseUsTable(XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,raw:false,defval:''}));
 }
 const dates=result.rows.map(r=>r.date).sort();const from=new Date(dates[0]+'T00:00:00Z'),to=new Date(dates[dates.length-1]+'T23:59:59Z');from.setUTCDate(from.getUTCDate()-3);to.setUTCDate(to.getUTCDate()+3);
 const entries:SavedStatementEntry[]=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await supabase.from('lancamentos_financeiros').select('id,tipo,descricao,valor,data_realizada,data_esperada,categoria_id,fornecedor_cliente').eq('empresa_id',empresaAtual.id).eq('conta_bancaria',account).gte('data_esperada',from.toISOString()).lte('data_esperada',to.toISOString()).order('id').range(offset,offset+999);
  if(error)throw new Error('Could not check existing entries. Nothing was imported.');entries.push(...(data||[]));if((data||[]).length<1000)break;
 }
 const {data:history,error:historyError}=await supabase.from('lancamentos_financeiros').select('id,tipo,descricao,valor,data_realizada,data_esperada,categoria_id,fornecedor_cliente').eq('empresa_id',empresaAtual.id).not('categoria_id','is',null).order('created_at',{ascending:false}).limit(1000);
 if(historyError)throw new Error('Could not load category history. Nothing was imported.');
 setRows(result.rows.map(r=>{const suggestion=statementSuggestion(r,history||[],new Set(categorias.filter(c=>c.classificacao===r.type).map(c=>c.id)),contacts);const duplicate=statementDuplicate(r,entries);return {...r,...suggestion,selected:duplicate!=='duplicate',duplicate};}));
 setWarnings(result.warnings);
 }catch(e){toast.error(e instanceof Error?e.message:'Could not read the statement. Nothing was imported.');}
 finally{setBusy(false);lock.current=false;}
 };
 const suggest=async()=>{
 if(lock.current||!empresaAtual?.id)return;lock.current=true;setBusy(true);
 try{
 const missing=rows.filter(r=>r.selected&&!r.categoryId).slice(0,100);
 const {data,error}=await supabase.functions.invoke('statement-categories',{body:{empresa_id:empresaAtual.id,rows:missing.map(r=>({id:r.id,description:r.description.slice(0,500),type:r.type}))}});
 if(error||data?.error)throw new Error('Category suggestions are unavailable. Your statement has not been changed.');
 const found=new Map<string,string>((data.suggestions||[]).map((s:any)=>[s.id,s.category_id]));
 setRows(prev=>prev.map(r=>r.categoryId||!found.has(r.id)?r:{...r,categoryId:found.get(r.id)!}));
 }catch(e){toast.error(e instanceof Error?e.message:'Could not suggest categories');}finally{lock.current=false;setBusy(false);}
 };
 const selected=rows.filter(r=>r.selected);
 const save=async()=>{
 if(lock.current||!empresaAtual?.id||!selected.length)return;
 if(selected.some(r=>r.duplicate==='duplicate')&&!window.confirm('Some selected transactions are already recorded. Save them for reconciliation anyway?'))return;
 lock.current=true;setBusy(true);
 try{
 // Keys come from the whole file so an unchecked twin never shifts another row's identity.
 const lines=statementLines(rows,account,file?.name||'statement',empresaAtual.id).map((l,i)=>({...l,categoria_id:rows[i].categoryId||null,fornecedor_cliente:rows[i].contact||null})).filter((_,i)=>rows[i].selected);
 let saved=0;
 for(let i=0;i<lines.length;i+=500){
  const {data,error}=await supabase.from('extrato_transacoes').upsert(lines.slice(i,i+500),{onConflict:'empresa_id,chave',ignoreDuplicates:true}).select('id');
  if(error)throw new Error('Could not save the transactions. Please try again.');
  saved+=data?.length??0;
 }
 toast.success(`${saved} transactions saved for reconciliation`+(saved<lines.length?` (${lines.length-saved} were already saved)`:''));setRows([]);setFile(null);onImportComplete();onOpenChange(false);
 }catch(e){toast.error(e instanceof Error?e.message:'Could not save the transactions');}finally{lock.current=false;setBusy(false);}
 };
 return <Dialog open={open} onOpenChange={close}><DialogContent className="max-w-[95vw] max-h-[90vh] overflow-auto"><DialogHeader><DialogTitle>Import Bank Statement</DialogTitle><DialogDescription>Transactions are saved for reconciliation; nothing reaches your cash flow until you reconcile it. CSV or OFX is preferred; PDF layouts vary.</DialogDescription></DialogHeader>
 {!rows.length?<div className="space-y-4">
 <p className="text-sm text-muted-foreground">Upload the bank’s transaction export for any date range. You do not need to wait for the monthly statement.</p>
 <label className="block text-sm">Bank account<select className={field+' ml-2'} aria-label="Bank account" value={account} onChange={e=>setAccount(e.target.value)} disabled={busy}><option value="">Choose bank account…</option>{contasBancarias.map(a=><option key={a.id} value={a.nome}>{a.nome}</option>)}</select></label>
 <label className="block text-sm">Statement file<input aria-label="Statement file" type="file" accept=".csv,.xlsx,.xls,.ofx,.qfx,.qbo,.pdf" className="block mt-2" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f&&f.size>10*1024*1024){toast.error('The file must be under 10 MB');return;}setFile(f||null);}}/></label>
 <label className="block text-sm">PDF year (only if dates have no year)<input className={field+' ml-2 w-24'} aria-label="PDF year" type="number" min="1900" max="2100" value={year} onChange={e=>setYear(e.target.value)} disabled={busy}/></label>
 <Button onClick={process} disabled={busy||!file||!account}>{busy?'Reading statement…':'Read statement'}</Button>
 </div>:<div className="space-y-4">
 {warnings.map((w,i)=><p key={i} role="alert" className="text-sm text-destructive">{w}</p>)}
 <div className="flex flex-wrap gap-2 items-center"><Button variant="outline" disabled={busy} onClick={()=>setRows([])}>Back</Button><Button variant="outline" disabled={busy||!selected.some(r=>!r.categoryId)} onClick={suggest} title="Uses AI credits and sends only transaction descriptions to the AI service">Suggest categories (AI)</Button><p className="text-xs text-muted-foreground">AI is optional and uses AI credits. Earlier entries are matched for free.</p><Button className="ml-auto" onClick={save} disabled={busy||!selected.length}>{busy?'Processing…':`Save ${selected.length} for reconciliation`}</Button></div>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-2"><Checkbox aria-label="Select all new transactions" checked={rows.filter(r=>r.duplicate!=='duplicate').every(r=>r.selected)} onCheckedChange={v=>setRows(prev=>prev.map(r=>({...r,selected:!!v&&r.duplicate!=='duplicate'})))}/></th>{['Status','Date','Description','Type','Amount','Category','Supplier / Customer'].map(t=><th className="p-2" key={t}>{t}</th>)}</tr></thead><tbody>{rows.map(r=><tr className="border-b" key={r.id}><td className="p-2"><Checkbox aria-label={`Select ${r.description}`} checked={r.selected} onCheckedChange={v=>change(r.id,{selected:!!v})}/></td><td className="p-2 whitespace-nowrap">{r.transfer?'Transfer / Card payment':r.duplicate==='duplicate'?'Already recorded':r.duplicate==='possible'?'Possible duplicate':'New'}</td><td className="p-2 whitespace-nowrap">{r.date.slice(5,7)}/{r.date.slice(8,10)}/{r.date.slice(0,4)}</td><td className="p-2 min-w-56" translate="no">{r.description}</td><td className="p-2"><select className={field} aria-label={`Type for ${r.description}`} value={r.type} disabled={busy} onChange={e=>change(r.id,{type:e.target.value as ReviewRow['type'],categoryId:''})}><option value="saida">Expense</option><option value="entrada">Deposit</option></select></td><td className="p-2 whitespace-nowrap text-right">{dollars(r.amount)}</td><td className="p-2"><select className={field+' w-56'} aria-label={`Category for ${r.description}`} value={r.categoryId} disabled={busy} onChange={e=>change(r.id,{categoryId:e.target.value})}><option value="">Choose category…</option>{categorias.filter(c=>c.classificacao===r.type).map(c=><option key={c.id} value={c.id}>{c.codigo} — {c.nome}</option>)}</select></td><td className="p-2"><input className={field+' w-40'} aria-label={`Contact for ${r.description}`} translate="no" list="statement-contacts" value={r.contact} disabled={busy} onChange={e=>change(r.id,{contact:e.target.value})}/></td></tr>)}</tbody></table></div>
 <datalist id="statement-contacts">{contacts.map((c,i)=><option key={i} value={c.nome}/>)}</datalist>
 <div className="flex justify-end gap-6 text-sm"><span>Deposits: {dollars(selected.filter(r=>r.type==='entrada').reduce((s,r)=>s+r.amount,0))}</span><span>Expenses: {dollars(selected.filter(r=>r.type==='saida').reduce((s,r)=>s+r.amount,0))}</span></div>
 </div>}
 </DialogContent></Dialog>;
}
