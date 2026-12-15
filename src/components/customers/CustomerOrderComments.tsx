import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, MessageSquare, Send } from 'lucide-react';
import { toast } from 'sonner';
import type { CustomerOrder } from '@/lib/customer-orders';

/** Comments on one order, written by the customer or by the company team (shown under the company name). */
export function CustomerOrderComments({ order, english = true, onComment, companyName = '', staff = false }: {
  order: CustomerOrder; english?: boolean; onComment?: (order: CustomerOrder, body: string) => Promise<void>; companyName?: string; staff?: boolean;
}) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const comments = order.comments || [], L = (en: string, pt: string) => english ? en : pt;
  const field = `comment-${order.id}`;
  const send = async () => {
    const body = text.trim();
    if (!body || !onComment) return;
    setBusy(true);
    try { await onComment(order, body); setText(''); toast.success(L('Comment sent', 'Comentário enviado')); }
    catch (e) { toast.error((e instanceof Error && e.message) || L('Unable to send the comment. Please try again.', 'Não foi possível enviar o comentário. Tente novamente.')); }
    finally { setBusy(false); }
  };
  return <section className="space-y-3">
    <h3 className="font-semibold flex items-center gap-2"><MessageSquare className="h-4 w-4" />{L('Comments', 'Comentários')} ({comments.length})</h3>
    {comments.length ? <ul className="space-y-3">{comments.map(c => <li key={c.id} className="rounded-md border bg-background p-3">
      <p className="text-xs text-muted-foreground break-all">{c.from_staff ? [companyName || L('Service team', 'Equipe de atendimento'), c.author_email].filter(Boolean).join(' · ') : c.author_email} · {new Date(c.created_at).toLocaleString(english ? 'en-US' : 'pt-BR', { dateStyle: 'medium', timeStyle: 'short' })}</p>
      <p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p>
    </li>)}</ul> : <p className="text-sm text-muted-foreground">{L('No comments yet.', 'Nenhum comentário ainda.')}</p>}
    {onComment && <div className="space-y-2">
      {staff && <p className="text-sm text-muted-foreground">{L('The customer sees this comment on their dashboard.', 'O cliente vê este comentário no dashboard.')}</p>}
      <label htmlFor={field} className="text-sm font-medium">{L('Add a comment', 'Adicionar comentário')}</label>
      <Textarea id={field} translate="no" maxLength={2000} rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={staff ? L('Write a note or an answer for the customer', 'Escreva uma observação ou resposta para o cliente') : L('Write a question or a note about this job', 'Escreva uma dúvida ou observação sobre este serviço')} />
      <Button onClick={() => void send()} disabled={busy || !text.trim()}>{busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}{L('Send comment', 'Enviar comentário')}</Button>
    </div>}
  </section>;
}
