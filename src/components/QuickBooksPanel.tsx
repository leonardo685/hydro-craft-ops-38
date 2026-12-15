import {useEffect,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {useSearchParams} from 'react-router-dom';
import {toast} from 'sonner';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {useEmpresa} from '@/contexts/EmpresaContext';
import {supportsQuickBooks} from '@/lib/company-features';
import {quickbooksCall,quickbooksSyncDue,type QuickBooksStatus} from '@/lib/quickbooks';

const RETURNED:Record<string,[boolean,string]>={connected:[true,'QuickBooks connected. Bringing your expenses…'],cancelled:[false,'The QuickBooks connection was cancelled.'],error:[false,'QuickBooks could not be connected. Try again.']};
const when=(iso:string)=>new Date(iso).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'});
/** One automatic check per company at a time, even when the panel is shown in two places. */
const autoSynced=new Map<string,number>();
const usDay=(d:string)=>`${d.slice(5,7)}/${d.slice(8,10)}/${d.slice(0,4)}`;

/** Connects the company's QuickBooks and brings its expenses into the reconciliation queue; nothing reaches the cash flow from here. */
export function QuickBooksPanel(){
 const {empresaAtual}=useEmpresa();const empresaId=empresaAtual?.id;
 const enabled=!!empresaId&&supportsQuickBooks(empresaAtual?.nome);
 const client=useQueryClient();const [params,setParams]=useSearchParams();
 const [confirming,setConfirming]=useState(false),[opening,setOpening]=useState(false);
 const status=useQuery({queryKey:['quickbooks-status',empresaId],enabled,queryFn:()=>quickbooksCall<QuickBooksStatus>('status',empresaId!)});
 const refresh=()=>Promise.all([client.invalidateQueries({queryKey:['quickbooks-status',empresaId]}),client.invalidateQueries({queryKey:['extrato-transacoes',empresaId]})]);
 const sync=useMutation({mutationFn:()=>quickbooksCall<{found:number;added:number;skipped:number}>('sync',empresaId!),
  onSuccess:async r=>{toast.success(r.added?`${r.added} new QuickBooks expenses are waiting for reconciliation`:'QuickBooks is up to date');await refresh();},
  onError:async(e:Error)=>{toast.error(e.message);await refresh();}});
 const disconnect=useMutation({mutationFn:()=>quickbooksCall('disconnect',empresaId!),
  onSuccess:async()=>{setConfirming(false);toast.success('QuickBooks disconnected. Lines already brought in were kept.');await refresh();},
  onError:(e:Error)=>toast.error(e.message)});
 const returned=params.get('quickbooks');
 useEffect(()=>{
  if(!returned)return;
  const message=RETURNED[returned];if(message)(message[0]?toast.success:toast.error)(message[1]);
  setParams(prev=>{const next=new URLSearchParams(prev);next.delete('quickbooks');return next;},{replace:true});
 },[returned,setParams]);
 const connection=status.data?.connection,active=connection?.status==='ativa';
 const {mutate:runSync}=sync;
 useEffect(()=>{
  if(!empresaId||!active||!quickbooksSyncDue(connection?.ultima_sincronizacao)||Date.now()-(autoSynced.get(empresaId)||0)<60000)return;
  autoSynced.set(empresaId,Date.now());runSync();
 },[empresaId,active,connection?.ultima_sincronizacao,runSync]);
 if(!enabled)return null;
 const connect=async()=>{
  // The tab is opened on the click itself so the browser does not block it while the link is prepared.
  const tab=window.open('','_blank');setOpening(true);
  try{const {url}=await quickbooksCall<{url:string}>('connect',empresaId!);if(tab)tab.location.href=url;else window.location.assign(url);}
  catch(e){tab?.close();toast.error(e instanceof Error?e.message:'QuickBooks could not be opened.');}
  finally{setOpening(false);}
 };
 const busy=sync.isPending||disconnect.isPending;
 return <Card>
  <CardHeader><CardTitle className="flex items-center gap-2">QuickBooks expenses{active&&<Badge variant="secondary">Connected</Badge>}{connection&&!active&&<Badge variant="destructive">Reconnect needed</Badge>}</CardTitle>
   <CardDescription>Expenses and paid bills recorded in QuickBooks arrive below for reconciliation, with a suggested category. They do not affect balances or reports until you reconcile them.</CardDescription></CardHeader>
  <CardContent className="space-y-3">
   {status.isLoading?<p className="text-sm text-muted-foreground">Checking QuickBooks…</p>
   :status.isError?<p role="alert" className="text-sm text-destructive">The QuickBooks connection could not be checked. Refresh the page to try again.</p>
   :!status.data?.configured?<p className="text-sm text-muted-foreground">QuickBooks is not set up yet: its access keys still need to be added.</p>
   :!active?<div className="flex flex-wrap items-center gap-3">
     <Button disabled={opening} onClick={connect}>{opening?'Opening QuickBooks…':connection?'Reconnect QuickBooks':'Connect QuickBooks'}</Button>
     <p className="text-sm text-muted-foreground">{connection?'QuickBooks asked for a new authorization. Lines already brought in were kept.':'You sign in at QuickBooks and choose the company; this system only reads expenses.'}</p>
    </div>
   :<><p className="text-sm">Connected to <strong translate="no">{connection.nome_empresa||'your QuickBooks company'}</strong>, bringing expenses dated from {usDay(connection.sincronizar_desde)}. {connection.ultima_sincronizacao?`Last checked ${when(connection.ultima_sincronizacao)}${connection.ultimo_resumo?` (${connection.ultimo_resumo.found} found, ${connection.ultimo_resumo.added} new${connection.ultimo_resumo.skipped?`, ${connection.ultimo_resumo.skipped} skipped for missing date, amount or non-dollar currency`:''})`:''}.`:'Not checked yet.'}</p>
    <div className="flex flex-wrap items-center gap-2">
     <Button disabled={busy} onClick={()=>runSync()}>{sync.isPending?'Syncing…':'Sync now'}</Button>
     {confirming?<><Button variant="destructive" disabled={busy} onClick={()=>disconnect.mutate()}>{disconnect.isPending?'Disconnecting…':'Confirm disconnect'}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirming(false)}>Cancel</Button></>
     :<Button variant="outline" disabled={busy} onClick={()=>setConfirming(true)}>Disconnect</Button>}
     <p className="text-xs text-muted-foreground">New expenses are also checked when you open this, at most once an hour.</p>
    </div></>}
  </CardContent>
 </Card>;
}
