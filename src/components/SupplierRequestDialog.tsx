import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { companyUiText } from '@/components/CompanyText';
import { supplierEmails } from '@/lib/supplier-emails';
import { pendingParts, type RequestablePart, type SupplierChoice } from '@/lib/supplier-request';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type Props = {
  companyId: string;
  english: boolean;
  parts: RequestablePart[];
  alreadyRequested: string[];
  /** A choice sends after the order is saved, null saves without sending, undefined keeps the order open. */
  onDecide: (choice: SupplierChoice | null | undefined) => void;
};

/** Asked on saving an order with parts: which supplier quotes them. Nothing is sent until the order is saved. */
export function SupplierRequestDialog({ companyId, english: en, parts, alreadyRequested, onDecide }: Props) {
  const pending = pendingParts(parts, alreadyRequested);
  const [selected, setSelected] = useState<number[]>(() => pending.map(p => p.index));
  const [recipients, setRecipients] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const suppliers = useQuery({
    queryKey: ['order-supplier-request', companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from('fornecedores').select('id,nome,email,email_cotacao,emails_adicionais')
        .eq('empresa_id', companyId).order('nome').order('id').limit(500);
      if (error) throw error;
      return data;
    },
  });
  const chosen = Object.keys(recipients);
  const ready = selected.length > 0 && chosen.length > 0 && chosen.length <= 30 && Object.values(recipients).every(Boolean);
  const text = (english: string, portuguese: string) => (en ? english : companyUiText(portuguese));

  return (
    <Dialog open onOpenChange={open => { if (!open) onDecide(undefined); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{text('Which supplier will quote these parts?', 'Qual fornecedor vai cotar estas peças?')}</DialogTitle>
          <DialogDescription>
            {text('As soon as the order is saved, each chosen supplier receives a separate email with the selected parts and quantities only — no prices or customer details.',
              'Assim que a ordem for salva, cada fornecedor escolhido recebe um e-mail separado apenas com as peças e quantidades selecionadas — sem preços ou dados do cliente.')}
          </DialogDescription>
        </DialogHeader>

        <fieldset className="space-y-2">
          <legend className="font-semibold mb-2">{text('Parts', 'Peças')} ({selected.length})</legend>
          <Button size="sm" variant="outline" onClick={() => setSelected(parts.every(p=>selected.includes(p.index))?[]:parts.map(p=>p.index))}>{text('Select all parts / clear','Selecionar todas as peças / limpar')}</Button>
          {parts.map(part => {
            const requested = !pending.includes(part);
            return (
              <label key={part.index} className="flex items-center gap-3 rounded-md border p-3">
                <Checkbox aria-label={`${text('Select part', 'Selecionar peça')} ${part.descricao}`} checked={selected.includes(part.index)}
                  onCheckedChange={v => setSelected(prev => (v ? [...prev, part.index] : prev.filter(i => i !== part.index)))} />
                <span className="flex-1" translate="no">{part.descricao}</span>
                {requested && <Badge variant="secondary">{text('already requested', 'já solicitada')}</Badge>}
                <span>{part.quantidade}</span>
              </label>
            );
          })}
        </fieldset>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{text('Suppliers', 'Fornecedores')} ({chosen.length})</h2>
            <Button asChild variant="link" size="sm">
              <Link to="/suppliers" target="_blank" rel="noopener">{text('Manage suppliers', 'Cadastrar / editar fornecedores')}</Link>
            </Button>
          </div>
          <Button size="sm" variant="outline" disabled={!suppliers.data?.length} onClick={() => {
            const available = (suppliers.data || []).filter(s => supplierEmails(s).length);
            const all = available.every(s => s.id in recipients);
            setRecipients(all ? {} : Object.fromEntries(available.map(s => [s.id, supplierEmails(s).length === 1 ? supplierEmails(s)[0] : ''])));
          }}>{text('Select all suppliers / clear','Selecionar todos os fornecedores / limpar')}</Button>
          {suppliers.isLoading && <p className="text-sm text-muted-foreground">{text('Loading…', 'Carregando…')}</p>}
          {suppliers.isError && (
            <div className="space-y-2">
              <p className="text-sm text-destructive">{text('Unable to load suppliers', 'Não foi possível carregar os fornecedores')}</p>
              <Button size="sm" variant="outline" onClick={() => void suppliers.refetch()}>{text('Retry', 'Tentar novamente')}</Button>
            </div>
          )}
          {suppliers.data?.length === 0 && <p className="text-sm text-muted-foreground">{text('No suppliers saved yet', 'Nenhum fornecedor cadastrado')}</p>}
          {suppliers.data?.map(supplier => {
            const emails = supplierEmails(supplier);
            const isSelected = supplier.id in recipients;
            return (
              <div key={supplier.id} className="space-y-2 rounded-md border p-3">
                <label className="flex items-center gap-3">
                  <Checkbox aria-label={`${text('Select supplier', 'Selecionar fornecedor')} ${supplier.nome}`} disabled={!emails.length} checked={isSelected}
                    onCheckedChange={v => setRecipients(prev => {
                      const next = { ...prev };
                      if (v) next[supplier.id] = emails.length === 1 ? emails[0] : ''; else delete next[supplier.id];
                      return next;
                    })} />
                  <span translate="no">{supplier.nome}</span>
                </label>
                {isSelected && emails.length > 1 && (
                  <div>
                    <Label htmlFor={`order-recipient-${supplier.id}`}>{text('Email recipient', 'E-mail destinatário')}</Label>
                    <select id={`order-recipient-${supplier.id}`} className="h-10 w-full rounded-md border bg-background px-3" value={recipients[supplier.id]}
                      onChange={e => setRecipients({ ...recipients, [supplier.id]: e.target.value })}>
                      <option value="">{text('Choose an email', 'Escolha um e-mail')}</option>
                      {emails.map(email => <option key={email} value={email}>{email}</option>)}
                    </select>
                  </div>
                )}
                {isSelected && emails.length === 1 && <p className="text-sm text-muted-foreground" translate="no">{emails[0]}</p>}
                {!emails.length && <p className="text-sm text-muted-foreground">{text('Add a supplier email first', 'Cadastre um e-mail para este fornecedor')}</p>}
              </div>
            );
          })}
          {chosen.length > 30 && <p className="text-sm text-destructive">{text('Select up to 30 suppliers', 'Selecione até 30 fornecedores')}</p>}
        </section>

        <div>
          <Label htmlFor="order-supplier-note">{text('Message (optional)', 'Mensagem (opcional)')}</Label>
          <Textarea id="order-supplier-note" maxLength={3000} value={note} onChange={e => setNote(e.target.value)} />
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onDecide(undefined)}>{text('Cancel', 'Cancelar')}</Button>
          <Button variant="outline" onClick={() => onDecide(null)}>{text('Save without sending', 'Salvar sem enviar')}</Button>
          <Button disabled={!ready} onClick={() => onDecide({
            partIndexes: [...selected].sort((a, b) => a - b),
            recipients: Object.entries(recipients).map(([fornecedorId, email]) => ({ fornecedorId, email })),
            mensagem: note,
          })}>{text('Save and send', 'Salvar e enviar')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
