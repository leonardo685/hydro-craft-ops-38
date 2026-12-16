import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { companyLanguage, supportsOrderSupplierRequest } from '@/lib/company-features';
import { pendingParts, requestableParts, type RequestablePart, type SupplierChoice } from '@/lib/supplier-request';
import { SupplierRequestDialog } from '@/components/SupplierRequestDialog';

type Open = { parts: RequestablePart[]; requested: string[] };

/**
 * Order screens call `ask` before saving and `send` once the order exists.
 * `ask` resolves to a choice (send after saving), null (save, nothing to send) or undefined (the user cancelled the save).
 */
export function useSupplierRequest() {
  const { empresaAtual } = useEmpresa();
  const companyId = empresaAtual?.id;
  const enabled = !!companyId && supportsOrderSupplierRequest(empresaAtual?.nome);
  const english = companyLanguage(empresaAtual?.nome) === 'en';
  const [open, setOpen] = useState<Open | null>(null);
  const resolver = useRef<((choice: SupplierChoice | null | undefined) => void) | null>(null);

  const ask = useCallback(async (savedParts: unknown, ordemId?: string | null): Promise<SupplierChoice | null | undefined> => {
    if (!enabled) return null;
    if (resolver.current) return undefined;
    const parts = requestableParts(savedParts);
    if (!parts.length) return null;
    let requested: string[] = [];
    if (ordemId) {
      const { data } = await supabase.from('cotacao_itens').select('descricao, cotacoes!inner(empresa_id)')
        .eq('cotacoes.empresa_id', companyId!).eq('ordem_servico_id', ordemId).limit(1000);
      requested = (data || []).map(row => row.descricao);
    }
    if (!pendingParts(parts, requested).length) return null;
    return new Promise(resolve => {
      resolver.current = resolve;
      setOpen({ parts, requested });
    });
  }, [enabled, companyId]);

  const decide = (choice: SupplierChoice | null | undefined) => {
    resolver.current?.(choice);
    resolver.current = null;
    setOpen(null);
  };

  /** Never throws: the order is already saved, so a failed email is reported without undoing the save. */
  const send = useCallback(async (ordemId: string, choice: SupplierChoice | null | undefined) => {
    if (!choice || !companyId) return;
    const failed = english
      ? 'The order was saved, but the parts request was not sent. Open the order and save it again to retry.'
      : 'A ordem foi salva, mas o pedido de peças não foi enviado. Abra a ordem e salve novamente para tentar de novo.';
    try {
      const { data, error } = await supabase.functions.invoke('enviar-pecas-fornecedores', { body: { empresaId: companyId, ordemId, ...choice } });
      if (error || !data?.results) { toast.error(failed); return; }
      const sent = data.results.filter((r: { sent: boolean }) => r.sent).length;
      const missed = data.results.length - sent;
      if (sent) toast.success(english ? `Parts request ${data.numero} sent to ${sent} supplier${sent > 1 ? 's' : ''}` : `Pedido de peças ${data.numero} enviado a ${sent} fornecedor${sent > 1 ? 'es' : ''}`);
      if (missed) toast.error(english
        ? `${missed} supplier email${missed > 1 ? 's' : ''} failed. Request ${data.numero} is in Purchasing → Quotations to follow up.`
        : `${missed} e-mail(s) de fornecedor falharam. O pedido ${data.numero} está em Compras → Cotações para acompanhar.`);
    } catch {
      toast.error(failed);
    }
  }, [companyId, english]);

  const dialog = open && companyId
    ? <SupplierRequestDialog companyId={companyId} english={english} parts={open.parts} alreadyRequested={open.requested} onDecide={decide} />
    : null;

  return { ask, send, dialog };
}
