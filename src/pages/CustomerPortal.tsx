import { companyUiText } from "@/components/CompanyText";
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CustomerOrderList } from '@/components/customers/CustomerOrderList';
import { companyLanguage } from '@/lib/company-features';
import { type CustomerOrder } from '@/lib/customer-orders';
import { type ReportCompany } from '@/lib/customer-report-pdf';
import { Loader2, Mail, LogOut, RefreshCw } from 'lucide-react';
import logo from '@/assets/mec-hydro-logo-novo.jpg';
interface Account {media_unavailable?:boolean;customer:{id:string;nome:string}; company:ReportCompany & {id:string}; orders:CustomerOrder[]}
export default function CustomerPortal(){
  const [email,setEmail]=useState(''),[sent,setSent]=useState(false),[signedIn,setSignedIn]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[accounts,setAccounts]=useState<Account[]>([]),[selected,setSelected]=useState('');
  const load=async()=>{
    setLoading(true);setError('');
    const {data,error:authError}=await supabase.auth.getUser();
    if(authError||!data.user){setSignedIn(false);setAccounts([]);setLoading(false);return;}
    setSignedIn(true);
    try {const {data:report,error}=await supabase.functions.invoke('customer-portal',{body:{}});if(error)throw error;
      const values=(report?.accounts||[]) as Account[];setAccounts(values);setSelected(prev=>values.some(a=>`${a.company.id}:${a.customer.id}`===prev)?prev:values[0]?`${values[0].company.id}:${values[0].customer.id}`:'');
    }catch{setError('Unable to load your orders. Please try again.');}finally{setLoading(false);}
  };
  useEffect(()=>{
    const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{setTimeout(()=>void load(),0);});
    void load();return()=>subscription.unsubscribe();
  },[]);
  const login=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{
    const {error}=await supabase.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:`${window.location.origin}/customer-portal`,shouldCreateUser:true}});
    if(error)throw error;setSent(true);
  }catch{setError('Unable to send a sign-in email. Please try again later.');}finally{setBusy(false);}};
  const account=accounts.find(a=>`${a.company.id}:${a.customer.id}`===selected);
  return <div className="min-h-screen bg-background text-foreground"><header className="border-b"><div className="max-w-6xl mx-auto px-5 py-5 flex justify-between items-center gap-4"><div className="flex items-center gap-4 min-w-0"><img src={account?.company.logo_url||logo} alt={account?.company.nome||'MEC HYDRO'} className="h-12 w-24 object-contain"/><div><h1 className="text-xl font-semibold">Customer Portal</h1>{account&&<p className="text-sm text-muted-foreground">{account.company.nome}</p>}</div></div>{signedIn&&<Button variant="ghost" size="icon" title="Sign out" aria-label="Sign out" onClick={()=>void supabase.auth.signOut()}><LogOut className="h-5 w-5"/></Button>}</div></header>
    <main className="max-w-6xl mx-auto px-5 py-8">{loading?<div className="py-20 flex justify-center"><Loader2 className="animate-spin h-7 w-7"/></div>:!signedIn?<div className="max-w-md mx-auto pt-8"><h2 className="text-2xl font-semibold mb-6">{sent?'Check your email':'Sign in'}</h2>{sent?<div className="space-y-5"><Mail className="h-9 w-9 text-primary"/><p>A sign-in link has been sent to your email.</p><Button variant="outline" onClick={()=>setSent(false)}>Use another email</Button></div>:<form onSubmit={e=>void login(e)} className="space-y-5"><div><Label htmlFor="portal-email">Email</Label><Input id="portal-email" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></div><Button type="submit" disabled={busy} className="w-full"><Mail className="h-4 w-4 mr-2"/>{busy?'Sending…':'Email Sign-In Link'}</Button></form>}{error&&<p role="alert" className="mt-4 text-destructive">{error}</p>}</div>:error?<div role="alert" className="space-y-4"><p>{error}</p><Button variant="outline" onClick={()=>void load()}><RefreshCw className="h-4 w-4 mr-2"/>Retry</Button></div>:account?<div className="space-y-7"><div className="flex flex-wrap justify-between gap-4 items-center"><h2 className="text-3xl font-semibold break-words">{account.customer.nome}</h2>{accounts.length>1&&<Select value={selected} onValueChange={setSelected}><SelectTrigger className="w-full sm:w-72" aria-label="Customer account"><SelectValue/></SelectTrigger><SelectContent>{accounts.map(a=><SelectItem key={`${a.company.id}:${a.customer.id}`} value={`${a.company.id}:${a.customer.id}`}>{a.customer.nome} · {a.company.nome}</SelectItem>)}</SelectContent></Select>}<Button variant="ghost" size="icon" title="Refresh orders" aria-label="Refresh orders" onClick={()=>void load()}><RefreshCw className="h-5 w-5"/></Button></div>{account.media_unavailable&&<p role="alert" className="text-muted-foreground">{companyLanguage(account.company.nome)==='en'?'Some photos or videos could not be loaded. Use Refresh orders to try again.':companyUiText("Algumas fotos ou vídeos não carregaram. Atualize as ordens para tentar novamente.")}</p>}<CustomerOrderList company={account.company} customerName={account.customer.nome} orders={account.orders} english={companyLanguage(account.company.nome)==='en'}/></div>:<div className="py-14 text-center"><h2 className="text-2xl font-semibold">Access not enabled</h2><p className="text-muted-foreground mt-3">Contact your service provider to enable access for your email.</p></div>}</main>
  </div>;
}
