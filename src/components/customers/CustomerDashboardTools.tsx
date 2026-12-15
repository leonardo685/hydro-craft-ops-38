import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Copy, Eye, Loader2, Plus, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { CustomerOrderList } from './CustomerOrderList';
import { portalCall, portalRecipients, validPortalEmail } from '@/lib/customer-portal-link';
import type { CustomerComment, CustomerOrder } from '@/lib/customer-orders';
import type { ReportCompany } from '@/lib/customer-report-pdf';

type Customer = { id: string; nome: string; email?: string | null; emails_adicionais?: string[] | null };
type LinkInfo = { link: string; last_sent_at?: string | null; last_sent_to?: string | null };
type Account = { media_unavailable?: boolean; customer: { id: string; nome: string }; company: ReportCompany & { id: string }; orders: CustomerOrder[] };
const when = (value: string, english: boolean) => new Date(value).toLocaleString(english ? 'en-US' : 'pt-BR', { dateStyle: 'medium', timeStyle: 'short' });

/** Send/copy the customer's personal dashboard link and open the dashboard exactly as the customer sees it. */
export function CustomerDashboardTools({ customer, companyId, english, onReply }: { customer: Customer; companyId: string; english: boolean; onReply?: (order: CustomerOrder, body: string) => Promise<CustomerComment> }) {
  const L = (en: string, pt: string) => (english ? en : pt);
  const scope = { empresa_id: companyId, cliente_id: customer.id };
  const [sendOpen, setSendOpen] = useState(false), [viewOpen, setViewOpen] = useState(false), [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<LinkInfo | null>(null), [options, setOptions] = useState<string[]>([]), [chosen, setChosen] = useState<string[]>([]), [extra, setExtra] = useState('');
  const [account, setAccount] = useState<Account | null>(null), [viewError, setViewError] = useState(false);

  const loadLink = async (replace = false) => {
    setBusy(true);
    const { data, error } = await portalCall<LinkInfo>({ action: 'link', ...scope, origin: window.location.origin, replace });
    setBusy(false);
    if (error || !data) { toast.error(L('Unable to prepare the dashboard link', 'Não foi possível preparar o link do dashboard')); return; }
    setInfo(data);
    if (replace) toast.success(L('New link created. The previous link no longer works.', 'Novo link criado. O link anterior deixou de funcionar.'));
  };
  const openSend = async () => {
    setSendOpen(true); setInfo(null); setExtra('');
    const { data } = await supabase.from('customer_portal_access').select('email,ativo').eq('empresa_id', companyId).eq('cliente_id', customer.id);
    const recipients = portalRecipients(customer, data || []);
    setOptions(recipients); setChosen(recipients.slice(0, 1));
    await loadLink();
  };
  const addExtra = () => {
    const value = extra.trim().toLowerCase();
    if (!validPortalEmail(value)) { toast.error(L('Invalid email', 'E-mail inválido')); return; }
    setOptions(prev => prev.includes(value) ? prev : [...prev, value]);
    setChosen(prev => prev.includes(value) ? prev : [...prev, value]);
    setExtra('');
  };
  const send = async () => {
    if (!chosen.length) { toast.error(L('Select at least one email', 'Selecione pelo menos um e-mail')); return; }
    setBusy(true);
    const { data, error } = await portalCall<{ link: string }>({ action: 'send', ...scope, origin: window.location.origin, emails: chosen });
    setBusy(false);
    if (error || !data) { toast.error(L('Unable to send the dashboard link', 'Não foi possível enviar o link do dashboard')); return; }
    setInfo({ link: data.link, last_sent_at: new Date().toISOString(), last_sent_to: chosen.join(', ') });
    toast.success(L('Dashboard link sent', 'Link do dashboard enviado'));
  };
  const copy = () => info && void navigator.clipboard.writeText(info.link)
    .then(() => toast.success(L('Link copied', 'Link copiado'))).catch(() => toast.error(L('Unable to copy link', 'Não foi possível copiar o link')));
  const replace = () => { if (window.confirm(L('Create a new link? The current link will stop working for new sign-ups.', 'Criar um novo link? O link atual deixará de funcionar para novos cadastros.'))) void loadLink(true); };
  const openView = async () => {
    setViewOpen(true); setAccount(null); setViewError(false);
    const { data, error } = await portalCall<{ accounts: Account[] }>({ action: 'preview', ...scope });
    if (error || !data?.accounts?.[0]) setViewError(true); else setAccount(data.accounts[0]);
  };

  // A comment written in the preview is a team comment; the customer never sees the team member's email.
  const reply = onReply && (async (order: CustomerOrder, body: string) => {
    const saved = await onReply(order, body);
    setAccount(prev => prev && { ...prev, orders: prev.orders.map(o => o.id === order.id ? { ...o, comments: [...(o.comments || []), { ...saved, author_email: '' }] } : o) });
  });

  return <>
    <Button variant="outline" title={L('Send this customer their personal dashboard link', 'Enviar ao cliente o link pessoal do dashboard')} onClick={() => void openSend()}><Send className="h-4 w-4 mr-2" />{L('Send Dashboard Link', 'Enviar link do dashboard')}</Button>
    <Button variant="outline" title={L('See the dashboard exactly as this customer sees it', 'Ver o dashboard como o cliente vê')} onClick={() => void openView()}><Eye className="h-4 w-4 mr-2" />{L('View Dashboard', 'Ver dashboard')}</Button>

    <Dialog open={sendOpen} onOpenChange={setSendOpen}><DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{L('Send Dashboard Link', 'Enviar link do dashboard')}</DialogTitle><DialogDescription>{L(`Personal link for ${customer.nome}. The customer registers an email and creates a password on the first visit.`, `Link pessoal de ${customer.nome}. No primeiro acesso, o cliente cadastra um e-mail e cria uma senha.`)}</DialogDescription></DialogHeader>
      <div className="space-y-5">
        <div className="flex gap-2"><Input readOnly translate="no" aria-label={L('Dashboard link', 'Link do dashboard')} value={info?.link || ''} placeholder={L('Preparing link…', 'Preparando link…')} /><Button variant="outline" size="icon" disabled={!info} title={L('Copy link', 'Copiar link')} aria-label={L('Copy link', 'Copiar link')} onClick={copy}><Copy className="h-4 w-4" /></Button></div>
        <div className="space-y-3"><p className="text-sm font-medium">{L('Send to', 'Enviar para')}</p>
          {options.map(option => <label key={option} className="flex items-center gap-3 text-sm break-all"><Checkbox checked={chosen.includes(option)} onCheckedChange={value => setChosen(prev => value ? [...prev, option] : prev.filter(e => e !== option))} />{option}</label>)}
          {!options.length && <p className="text-sm text-muted-foreground">{L('No saved email for this customer. Add one below.', 'Nenhum e-mail salvo para este cliente. Adicione um abaixo.')}</p>}
          <div className="flex gap-2"><Input type="email" aria-label={L('Another email', 'Outro e-mail')} placeholder={L('Another email', 'Outro e-mail')} value={extra} onChange={e => setExtra(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addExtra(); } }} /><Button variant="outline" size="icon" title={L('Add email', 'Adicionar e-mail')} aria-label={L('Add email', 'Adicionar e-mail')} onClick={addExtra}><Plus className="h-4 w-4" /></Button></div>
        </div>
        <Button className="w-full" disabled={busy || !info} onClick={() => void send()}>{busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}{L('Send Link by Email', 'Enviar link por e-mail')}</Button>
        {info?.last_sent_at && <p className="text-sm text-muted-foreground break-words">{L('Last sent', 'Último envio')}: {when(info.last_sent_at, english)} — {info.last_sent_to}</p>}
        <Button variant="ghost" size="sm" disabled={busy} title={L('Create a new link and cancel the current one', 'Criar um novo link e cancelar o atual')} onClick={replace}><RefreshCw className="h-4 w-4 mr-2" />{L('Replace link', 'Trocar link')}</Button>
      </div>
    </DialogContent></Dialog>

    <Dialog open={viewOpen} onOpenChange={setViewOpen}><DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{L('Customer Dashboard', 'Dashboard do cliente')} — {customer.nome}</DialogTitle><DialogDescription>{L('This is what the customer sees after signing in. A comment you write here is posted by your team.', 'É isto que o cliente vê depois de entrar. Um comentário escrito aqui é publicado pela sua equipe.')}</DialogDescription></DialogHeader>
      {viewError ? <p role="alert">{L('Unable to load the dashboard.', 'Não foi possível carregar o dashboard.')}</p>
        : !account ? <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
        : <>{account.media_unavailable && <p role="alert" className="text-muted-foreground">{L('Some photos or videos could not be loaded.', 'Algumas fotos ou vídeos não carregaram.')}</p>}<CustomerOrderList company={account.company} customerName={account.customer.nome} orders={account.orders} english={english} onComment={reply} /></>}
    </DialogContent></Dialog>
  </>;
}

/** Latest customer sign-ins to the portal, visible to the company's staff only. */
export function CustomerPortalLogins({ customerId, companyId, english }: { customerId: string; companyId: string; english: boolean }) {
  const [rows, setRows] = useState<{ id: string; email: string; created_at: string }[]>([]);
  useEffect(() => {
    let active = true;
    void supabase.from('customer_portal_logins').select('id,email,created_at').eq('empresa_id', companyId).eq('cliente_id', customerId).order('created_at', { ascending: false }).limit(5)
      .then(({ data }) => { if (active) setRows(data || []); });
    return () => { active = false; };
  }, [customerId, companyId]);
  return <section aria-label={english ? 'Portal logins' : 'Acessos ao portal'} className="text-sm">
    <h2 className="font-semibold mb-2">{english ? 'Portal logins' : 'Acessos ao portal'}</h2>
    {rows.length ? <ul className="space-y-1 text-muted-foreground">{rows.map(row => <li key={row.id} className="break-all">{when(row.created_at, english)} — {row.email}</li>)}</ul>
      : <p className="text-muted-foreground">{english ? 'This customer has not signed in yet.' : 'Este cliente ainda não entrou no portal.'}</p>}
  </section>;
}
