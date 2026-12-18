import { CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { badgeVariants } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type SignedOrder = {
  id: string;
  numero_ordem: string;
  assinatura_entrega_path?: string | null;
  data_assinatura_entrega?: string | null;
};

type SignedQuote = { numero?: string | null; assinatura_entrega_path?: string | null; data_assinatura_entrega?: string | null };

export function DeliverySignatureBadges({ orders, language, quote }: { orders?: SignedOrder[]; language: string; quote?: SignedQuote }) {
  const navigate = useNavigate();
  const signedOrders = (orders || []).filter(order => order.assinatura_entrega_path);

  const quoteSignedAt = quote?.data_assinatura_entrega ? new Date(quote.data_assinatura_entrega) : null;
  const quoteDate = quoteSignedAt && !Number.isNaN(quoteSignedAt.getTime()) ? quoteSignedAt.toLocaleString(language === 'en' ? 'en-US' : 'pt-BR', { timeZone: 'America/Chicago' }) : null;

  return <>
    {quote?.assinatura_entrega_path && <span
      className={cn(badgeVariants({ variant: 'outline' }), 'gap-1 whitespace-nowrap border-success/30 bg-success-soft text-success')}
      title={language === 'en' ? `Signature received${quoteDate ? ` on ${quoteDate}` : ''} for this quote.` : `Assinatura recebida${quoteDate ? ` em ${quoteDate}` : ''} neste orçamento.`}
    >
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />{language === 'en' ? 'Signature received' : 'Assinatura recebida'}
    </span>}
    {signedOrders.map(order => {
      const english = language === 'en';
      const label = english ? 'Signature received' : 'Assinatura recebida';
      const signedAt = order.data_assinatura_entrega ? new Date(order.data_assinatura_entrega) : null;
      const date = signedAt && !Number.isNaN(signedAt.getTime())
        ? signedAt.toLocaleString(english ? 'en-US' : 'pt-BR', { timeZone: 'America/Chicago' })
        : null;
      const title = english
        ? `${label}${date ? ` on ${date}` : ''}. Open Work Order ${order.numero_ordem} to view it.`
        : `${label}${date ? ` em ${date}` : ''}. Abra a ordem ${order.numero_ordem} para visualizá-la.`;

      return <button
        key={order.id}
        type="button"
        className={cn(badgeVariants({ variant: 'outline' }), 'gap-1 whitespace-nowrap border-success/30 bg-success-soft text-success hover:bg-success-soft/80')}
        title={title}
        aria-label={title}
        onClick={() => navigate(`/visualizar-ordem-servico/${order.id}#customer-signature`)}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />{label}
      </button>;
    })}
  </>;
}
