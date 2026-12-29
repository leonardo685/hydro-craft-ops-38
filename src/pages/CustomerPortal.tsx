import { companyUiText } from "@/components/CompanyText";
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CustomerOrderList } from '@/components/customers/CustomerOrderList';
import { companyLanguage, supportsCustomerDocuments } from '@/lib/company-features';
import { customerOrderFiles, type CustomerComment, type CustomerOrder } from '@/lib/customer-orders';
import { type ReportCompany } from '@/lib/customer-report-pdf';
import { portalCall, portalPasswordError } from '@/lib/customer-portal-link';
import { Home, ArrowLeft, Loader2, Mail, LogOut, RefreshCw } from 'lucide-react';
import { CustomerDocumentViewer } from '@/components/customers/CustomerDocumentViewer';
import logo from '@/assets/mec-hydro-logo-novo.jpg';

interface Account {media_unavailable?:boolean;customer:{id:string;nome:string}; company:ReportCompany & {id:string}; orders:CustomerOrder[]}
interface Invite {customer:{nome:string};company:{nome:string;logo_url?:string|null}}
type Mode='signin'|'register'|'forgot'|'reset';

export default function CustomerPortal(){
  const {token}=useParams(); const [params,setParams]=useSearchParams();
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
  const [mode,setMode]=useState<Mode>(token?'register':'signin'),[resetCode,setResetCode]=useState('');
  const [invite,setInvite]=useState<Invite|null>(null),[notice,setNotice]=useState(''),[sent,setSent]=useState(false);
  const [signedIn,setSignedIn]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[accounts,setAccounts]=useState<Account[]>([]),[selected,setSelected]=useState('');
  // A login is reported once per actual sign-in: password, emailed sign-in link, or password reset.
  const pendingLogin=useRef(typeof window!=='undefined'&&window.location.hash.includes('access_token'));
  const claimed=useRef(false);
  const en=!invite||companyLanguage(invite.company.nome)==='en';
  const L=(english:string,portuguese:string)=>en?english:portuguese;

  const load=async()=>{
    setLoading(true);setError('');
    const {data,error:authError}=await supabase.auth.getUser();
    if(authError||!data.user){setSignedIn(false);setAccounts([]);setLoading(false);return;}
    setSignedIn(true);
    // The personal link adds this customer's dashboard to the signed-in, confirmed email.
    if(token&&!claimed.current){claimed.current=true;const claim=await portalCall({action:'claim',token});if(claim.error&&claim.status!==401)setNotice(claim.error);}
    const login=pendingLogin.current;pendingLogin.current=false;
    const report=await portalCall<{accounts:Account[]}>(login?{login:true}:{});
    if(report.status===401){await supabase.auth.signOut();setNotice(L('Confirm your email with the link we sent you, then sign in.','Confirme seu e-mail pelo link que enviamos e depois entre.'));setLoading(false);return;}
    if(report.error||!report.data)setError('Unable to load your orders. Please try again.');
    else {const values=report.data.accounts||[];setAccounts(values);setSelected(prev=>values.some(a=>`${a.company.id}:${a.customer.id}`===prev)?prev:values[0]?`${values[0].company.id}:${values[0].customer.id}`:'');}
    setLoading(false);
  };
  useEffect(()=>{
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event!=='TOKEN_REFRESHED')setTimeout(()=>void load(),0);});
    void load();return()=>subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!token)return;
    void portalCall<Invite>({action:'invite',token}).then(result=>{
      if(result.data)setInvite(result.data);
      else {setMode(current=>current==='register'?'signin':current);setNotice(result.error||'');}
    });
  },[token]);
  useEffect(()=>{
    const confirm=params.get('confirm'),reset=params.get('reset');
    if(!confirm&&!reset)return;
    setParams(prev=>{const next=new URLSearchParams(prev);next.delete('confirm');next.delete('reset');return next;},{replace:true});
    if(reset){setResetCode(reset);setMode('reset');return;}
    setMode('signin');
    void portalCall<{email:string}>({action:'confirm',code:confirm}).then(result=>{
      if(result.data?.email)setEmail(result.data.email);
      setNotice(result.error||'Email confirmed. Sign in with the password you created.');
    });
  },[]);

  const switchMode=(next:Mode)=>{setMode(next);setNotice('');setError('');setPassword('');setConfirmation('');setSent(false);};
  const signIn=async(address:string,secret:string)=>{
    pendingLogin.current=true;
    const {error}=await supabase.auth.signInWithPassword({email:address.trim(),password:secret});
    if(error){pendingLogin.current=false;setError(L('Wrong email or password, or the email is not confirmed yet.','E-mail ou senha incorretos, ou o e-mail ainda não foi confirmado.'));}
  };
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();setError('');setNotice('');
    if(mode==='register'||mode==='reset'){const problem=portalPasswordError(password,confirmation,en);if(problem){setError(problem);return;}}
    setBusy(true);
    try{
      if(mode==='signin')await signIn(email,password);
      else if(mode==='register'){
        const result=await portalCall<{status:string}>({action:'register',token,email:email.trim(),password,origin:window.location.origin});
        if(result.error||!result.data){setError(result.error||'');return;}
        setMode('signin');setPassword('');setConfirmation('');
        setNotice(result.data.status==='confirm'
          ?L(`We sent a confirmation link to ${email.trim()}. Open it, then sign in here.`,`Enviamos um link de confirmação para ${email.trim()}. Abra-o e depois entre aqui.`)
          :L('This email already has an account. Sign in, or use "Forgot password".','Este e-mail já tem uma conta. Entre, ou use "Esqueci a senha".'));
      } else if(mode==='forgot'){
        const result=await portalCall({action:'recover',email:email.trim(),token,origin:window.location.origin});
        if(result.error){setError(result.error);return;}
        setMode('signin');setNotice(L('If this email has an account, we sent a link to choose a new password.','Se este e-mail tiver uma conta, enviamos um link para escolher uma nova senha.'));
      } else {
        const result=await portalCall<{email:string}>({action:'reset',code:resetCode,password});
        if(result.error||!result.data){setError(result.error||'');return;}
        setMode('signin');setEmail(result.data.email);await signIn(result.data.email,password);
      }
    } finally{setBusy(false);}
  };
  const emailLink=async()=>{setBusy(true);setError('');try{
    const {error}=await supabase.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:`${window.location.origin}/customer-portal`,shouldCreateUser:true}});
    if(error)throw error;setSent(true);
  }catch{setError('Unable to send a sign-in email. Please try again later.');}finally{setBusy(false);}};

  const patchOrders=(change:(o:CustomerOrder)=>CustomerOrder)=>setAccounts(prev=>prev.map(a=>`${a.company.id}:${a.customer.id}`===(params.get('account')||selected)?{...a,orders:a.orders.map(change)}:a));
  const comment=async(o:CustomerOrder,body:string)=>{
    const result=await portalCall<{comment:CustomerComment}>({action:'comment',ordem_id:o.work_order_id||o.id,body});
    if(result.error||!result.data?.comment)throw new Error(result.error||'');
    const saved=result.data.comment;patchOrders(x=>(x.work_order_id||x.id)===(o.work_order_id||o.id)?{...x,comments:[...(x.comments||[]),saved]}:x);
  };
  const approve=async(o:CustomerOrder,purchaseOrder:string)=>{
    const result=await portalCall<{quote_numero:string;numero_pedido:string|null}>({action:'approve',...(o.quote_id&&supportsCustomerDocuments(account?.company.nome||'')?{quote_id:o.quote_id}:{ordem_id:o.work_order_id||o.id}),numero_pedido:purchaseOrder});
    if(result.error||!result.data)throw new Error(result.error||'');
    const saved=result.data;
    // Every order under the same quote is approved together.
    patchOrders(x=>x.quote_numero===saved.quote_numero?{...x,quote_status:'aprovado',numero_pedido:saved.numero_pedido||x.numero_pedido,status:['pendente','em_andamento'].includes(x.status)?'aprovada':x.status}:x);
  };
  const requestedAccount=params.get('account');
  const account=accounts.find(a=>`${a.company.id}:${a.customer.id}`===(requestedAccount||selected)) || (!requestedAccount?accounts[0]:undefined);
  const orderId=params.get('order'),fileKey=params.get('file');
  const detail=account?.orders.find(o=>o.id===orderId);
  const file=detail&&customerOrderFiles(detail).find(f=>f.key===fileKey);
  const dashboardHref=(order?:CustomerOrder,key?:string)=>{
    const next=new URLSearchParams(params);next.delete('order');next.delete('file');
    if(account)next.set('account',`${account.company.id}:${account.customer.id}`);
    if(order)next.set('order',order.id);if(key)next.set('file',key);
    return `${token?`/customer-portal/${token}`:'/customer-portal'}${next.size?`?${next}`:''}`;
  };
  const openFile=(order:CustomerOrder,key:string)=>{const next=new URLSearchParams(params);if(account)next.set('account',`${account.company.id}:${account.customer.id}`);next.set('order',order.id);next.set('file',key);setParams(next);};
  const brand=account?.company||invite?.company;
  const titles:Record<Mode,string>={signin:L('Sign in','Entrar'),register:L('Create your access','Crie seu acesso'),forgot:L('Forgot password','Esqueci a senha'),reset:L('Choose a new password','Escolha uma nova senha')};
  const actions:Record<Mode,string>={signin:L('Sign In','Entrar'),register:L('Create Account','Criar conta'),forgot:L('Email Reset Link','Enviar link de redefinição'),reset:L('Save Password','Salvar senha')};
  const needsPassword=mode!=='forgot',newPassword=mode==='register'||mode==='reset';

  return <div className={`${supportsCustomerDocuments(brand?.nome || '') ? 'customer-report-theme customer-portal-branded ' : ''}min-h-screen bg-background text-foreground`}><header className="portal-header border-b"><div className="max-w-6xl mx-auto px-5 py-5 flex justify-between items-center gap-4"><div className="flex items-center gap-4 min-w-0"><img src={brand?.logo_url||logo} alt={brand?.nome||'MEC HYDRO'} className="portal-logo h-12 w-24 object-contain"/><div><h1 className="text-xl font-semibold">Customer Portal</h1>{brand&&<p className="text-sm text-muted-foreground">{brand.nome}</p>}</div></div>{signedIn&&<div className="flex flex-wrap items-center gap-2"><Button variant="outline" asChild><Link to={dashboardHref()}><Home className="h-4 w-4 mr-2"/>Home</Link></Button><Button variant="ghost" size="icon" title="Sign out" aria-label="Sign out" onClick={()=>void supabase.auth.signOut()}><LogOut className="h-5 w-5"/></Button></div>}</div></header>
    <main className="max-w-6xl mx-auto px-5 py-8">{loading?<div className="py-20 flex justify-center"><Loader2 className="animate-spin h-7 w-7"/></div>:!signedIn?<div className="max-w-md mx-auto pt-8">
      {invite&&<p className="text-sm text-muted-foreground mb-2 break-words">{invite.customer.nome}</p>}
      <h2 className="text-2xl font-semibold mb-6">{sent?L('Check your email','Confira seu e-mail'):titles[mode]}</h2>
      {notice&&<p role="status" className="mb-5 rounded-md bg-muted p-3 text-sm">{notice}</p>}
      {sent?<div className="space-y-5"><Mail className="h-9 w-9 text-primary"/><p>A sign-in link has been sent to your email.</p><Button variant="outline" onClick={()=>setSent(false)}>Use another email</Button></div>:<form onSubmit={e=>void submit(e)} className="space-y-5">
        {mode!=='reset'&&<div><Label htmlFor="portal-email">Email</Label><Input id="portal-email" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></div>}
        {needsPassword&&<div><Label htmlFor="portal-password">{newPassword?L('Create a password','Crie uma senha'):L('Password','Senha')}</Label><Input id="portal-password" type="password" required autoComplete={newPassword?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/>{newPassword&&<p className="text-xs text-muted-foreground mt-1">{L('At least 8 characters.','Pelo menos 8 caracteres.')}</p>}</div>}
        {newPassword&&<div><Label htmlFor="portal-password-confirm">{L('Repeat the password','Repita a senha')}</Label><Input id="portal-password-confirm" type="password" required autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></div>}
        <Button type="submit" disabled={busy} className="w-full">{busy&&<Loader2 className="h-4 w-4 mr-2 animate-spin"/>}{actions[mode]}</Button>
        <div className="flex flex-col items-start gap-1">
          {mode!=='signin'&&mode!=='reset'&&<Button type="button" variant="link" className="p-0 h-auto" onClick={()=>switchMode('signin')}>{L('I already have a password','Já tenho uma senha')}</Button>}
          {mode!=='register'&&mode!=='reset'&&invite&&<Button type="button" variant="link" className="p-0 h-auto" onClick={()=>switchMode('register')}>{L('First visit? Create your access','Primeiro acesso? Crie seu cadastro')}</Button>}
          {mode==='signin'&&<Button type="button" variant="link" className="p-0 h-auto" onClick={()=>switchMode('forgot')}>{L('Forgot password','Esqueci a senha')}</Button>}
          {mode==='signin'&&<Button type="button" variant="link" className="p-0 h-auto" disabled={busy||!email.trim()} onClick={()=>void emailLink()}>{L('Email me a sign-in link instead','Receber um link de acesso por e-mail')}</Button>}
        </div>
      </form>}{error&&<p role="alert" className="mt-4 text-destructive">{error}</p>}</div>:error?<div role="alert" className="space-y-4"><p>{error}</p><Button variant="outline" onClick={()=>void load()}><RefreshCw className="h-4 w-4 mr-2"/>Retry</Button></div>:account?<div className="space-y-7">{notice&&<p role="status" className="rounded-md bg-muted p-3 text-sm">{notice}</p>}<div className="portal-customer-heading flex flex-wrap justify-between gap-4 items-center"><h2 className="text-3xl font-semibold break-words">{account.customer.nome}</h2>{accounts.length>1&&<Select value={selected} onValueChange={value=>{setSelected(value);setParams(prev=>{const next=new URLSearchParams(prev);next.set('account',value);next.delete('order');next.delete('file');return next;});}}><SelectTrigger className="w-full sm:w-72" aria-label="Customer account"><SelectValue/></SelectTrigger><SelectContent>{accounts.map(a=><SelectItem key={`${a.company.id}:${a.customer.id}`} value={`${a.company.id}:${a.customer.id}`}>{a.customer.nome} · {a.company.nome}</SelectItem>)}</SelectContent></Select>}<Button variant="ghost" size="icon" title="Refresh orders" aria-label="Refresh orders" onClick={()=>void load()}><RefreshCw className="h-5 w-5"/></Button></div>{account.media_unavailable&&<p role="alert" className="text-muted-foreground">{companyLanguage(account.company.nome)==='en'?'Some photos or videos could not be loaded. Use Refresh orders to try again.':companyUiText("Algumas fotos ou vídeos não carregaram. Atualize as ordens para tentar novamente.")}</p>}{orderId&&<div className="flex flex-wrap gap-3"><Button variant="outline" asChild><Link to={dashboardHref()}><Home className="h-4 w-4 mr-2"/>Back to Home</Link></Button>{fileKey&&detail&&<Button variant="ghost" asChild><Link to={dashboardHref(detail)}><ArrowLeft className="h-4 w-4 mr-2"/>Back to service details</Link></Button>}</div>}{orderId&&!detail?<p role="alert">This service order is not available in your dashboard.</p>:fileKey?(file?<CustomerDocumentViewer file={file}/>:<p role="alert">This file is unavailable. Go Home and refresh orders to try again.</p>):<><h3 className={detail?"text-xl font-semibold":"sr-only"}>{detail?'Service order details':'Customer services'}</h3><CustomerOrderList key={`${account.company.id}:${account.customer.id}:${orderId||'home'}`} company={account.company} customerName={account.customer.nome} orders={detail?[detail]:account.orders} initialExpandedId={detail?.id} orderHref={detail?undefined:o=>dashboardHref(o)} onOpenFile={openFile} english={companyLanguage(account.company.nome)==='en'} onComment={comment} onApprove={approve}/></>}</div>:<div className="py-14 text-center">{notice&&<p role="status" className="mb-5 text-sm">{notice}</p>}<h2 className="text-2xl font-semibold">Access not enabled</h2><p className="text-muted-foreground mt-3">Contact your service provider to enable access for your email.</p></div>}</main>
  </div>;
}
