import { useEffect, useId, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import { invokeDeliverySignature } from '@/lib/delivery-signature-api';
import { useClientes } from '@/hooks/use-clientes';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ordemId?: string | null;
  /** Quote delivered without a service order. */
  orcamentoId?: string | null;
  numeroOrdem: string;
  clienteId?: string | null;
  clienteNome?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EnviarAssinaturaEntregaModal({ open, onOpenChange, ordemId, orcamentoId, numeroOrdem, clienteId, clienteNome }: Props) {
  const { clientes } = useClientes();
  const [email, setEmail] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [sending, setSending] = useState(false);
  const listId = useId();
  const customer = useMemo(() => clientes.find(item => (clienteId && item.id === clienteId) || (!clienteId && item.nome === clienteNome)), [clientes, clienteId, clienteNome]);
  const emails = useMemo(() => [...new Set([customer?.email, ...(customer?.emails_adicionais || [])].filter((value): value is string => Boolean(value)))], [customer]);

  useEffect(() => {
    if (open) { setEmail(''); setMensagem(''); }
  }, [open, ordemId, orcamentoId]);

  const send = async () => {
    const normalized = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalized)) return toast.error('Enter a valid customer email');
    setSending(true);
    try {
      const data = await invokeDeliverySignature<{ success?: boolean }>({ action: 'send', ...(ordemId ? { ordemId } : { orcamentoId }), emails: [normalized], origin: window.location.origin, mensagem: mensagem.trim() });
      if (!data?.success) throw new Error('The email was not sent');
      toast.success(`Signature link sent to ${normalized}`);
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error?.message || 'Could not send the signature link');
    } finally {
      setSending(false);
    }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Mail className="h-5 w-5 text-primary" />Email signature link</DialogTitle>
        <DialogDescription>{ordemId ? 'Work Order' : 'Quote'} {numeroOrdem}{clienteNome ? ` • ${clienteNome}` : ''}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={`${listId}-email`}>Customer email</Label>
          <Input id={`${listId}-email`} type="email" inputMode="email" autoComplete="email" placeholder="customer@email.com" list={listId} value={email} onChange={event => setEmail(event.target.value)} disabled={sending} />
          <datalist id={listId}>{emails.map(item => <option key={item} value={item} />)}</datalist>
          {emails.length > 0 && <p className="text-xs text-muted-foreground">Choose a saved email or type another one.</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${listId}-message`}>Message (optional)</Label>
          <Textarea id={`${listId}-message`} rows={4} value={mensagem} onChange={event => setMensagem(event.target.value)} placeholder="Please sign the delivery receipt using this secure link." disabled={sending} />
        </div>
        <Button className="w-full" disabled={sending || !email.trim()} onClick={() => void send()} title="Email secure signature link">
          {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
          Send signature link
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
