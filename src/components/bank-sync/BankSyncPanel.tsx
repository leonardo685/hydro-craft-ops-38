import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePlaidLink } from 'react-plaid-link';
import { Landmark, RefreshCw, Check, EyeOff, Undo2, Unlink, AlertTriangle, Sparkles, History } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { BANK_FEED_PAGE, useBankConnections, useBankTransactions, type BankAccount, type BankItem } from '@/hooks/use-bank-sync';
import { approvalBlocker, duplicateStatus, formatBankDate, formatUsd, selectableForBatch, type BankTransaction } from '@/lib/bank-sync';

const field = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
const NEW_ACCOUNT = '__new__';

async function callBank(name: string, body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as Record<string, any>;
  let detail: any = null;
  try { detail = await (error as any).context?.json?.(); } catch { /* no readable body */ }
  if (detail?.code === 'PLAID_NOT_CONFIGURED') throw new Error('The Plaid keys have not been added yet, so banks cannot be connected.');
  throw new Error(typeof detail?.error === 'string' ? detail.error : 'The bank request failed. Please try again.');
}

/** Opens Plaid's own secure window as soon as its token is ready. */
function PlaidLauncher({ token, onSuccess, onClose }: { token: string; onSuccess: (publicToken: string) => void; onClose: () => void }) {
  const { open, ready } = usePlaidLink({ token, onSuccess: publicToken => onSuccess(publicToken), onExit: () => onClose() });
  useEffect(() => { if (ready) open(); }, [ready, open]);
  return null;
}

export function BankSyncPanel({ onLedgerChanged }: { onLedgerChanged?: () => void }) {
  const { empresaAtual } = useEmpresa();
  const empresaId = empresaAtual?.id || null;
  const queryClient = useQueryClient();
  const connections = useBankConnections(empresaId);
  const [status, setStatus] = useState<BankTransaction['status']>('pending_review');
  const [tipo, setTipo] = useState<'saida' | 'entrada' | 'all'>('saida');
  const feed = useBankTransactions(empresaId, status, tipo);
  const [link, setLink] = useState<{ token: string; itemId?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, { categoria?: string; fornecedor?: string }>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toDisconnect, setToDisconnect] = useState<BankItem | null>(null);

  const data = connections.data;
  const accountsById = useMemo(() => new Map((data?.accounts || []).map(a => [a.id, a])), [data]);
  const systemNames = useMemo(() => new Map((data?.systemAccounts || []).map(a => [a.id, a.nome])), [data]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['bank-sync'] });
  useEffect(() => { setSelected(new Set()); }, [status, tipo, empresaId]);

  const run = async (key: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try { await work(); } catch (error) { toast.error(error instanceof Error ? error.message : 'Something went wrong'); } finally { setBusy(null); }
  };

  const startLink = (itemId?: string) => run(itemId ? `reconnect-${itemId}` : 'link', async () => {
    const result = await callBank('plaid-create-link-token', { empresa_id: empresaId, ...(itemId ? { item_id: itemId } : {}) });
    setLink({ token: result.link_token, itemId });
  });

  const finishLink = (publicToken: string) => {
    const current = link;
    setLink(null);
    run('finish', async () => {
      if (current?.itemId) {
        await callBank('plaid-sync-transactions', { empresa_id: empresaId });
        toast.success('Bank reconnected');
      } else {
        const result = await callBank('plaid-exchange-token', { empresa_id: empresaId, public_token: publicToken });
        toast.success(`${result.institution_name} connected`, { description: result.imported ? `${result.imported} transactions imported` : 'The first transactions arrive within a few minutes.' });
      }
      await refresh();
    });
  };

  const syncNow = () => run('sync', async () => {
    const result = await callBank('plaid-sync-transactions', { empresa_id: empresaId });
    if (result.failed?.length) toast.error(`Could not update ${result.failed.map((f: any) => f.institution || 'a bank').join(', ')}`);
    else toast.success(result.added ? `${result.added} new transactions` : 'Everything is up to date');
    await refresh();
  });

  const disconnect = (item: BankItem) => run(`disconnect-${item.id}`, async () => {
    await callBank('plaid-disconnect', { empresa_id: empresaId, item_id: item.id });
    toast.success('Bank disconnected');
    setToDisconnect(null);
    await refresh();
  });

  const mapAccount = (account: BankAccount, item: BankItem, value: string) => run(`map-${account.id}`, async () => {
    let target: string | null = value || null;
    if (value === NEW_ACCOUNT) {
      const nome = `${item.institution_name || 'Bank'} ${account.name}${account.mask ? ` ••${account.mask}` : ''}`.slice(0, 120);
      const { data: created, error } = await supabase.from('contas_bancarias')
        .insert({ nome, banco: item.institution_name, conta: account.mask, saldo_inicial: 0, ativo: true, empresa_id: empresaId })
        .select('id').single();
      if (error || !created) throw new Error('Could not create the bank account');
      target = created.id;
    }
    const { error } = await supabase.rpc('vincular_conta_plaid', { p_empresa_id: empresaId!, p_account_id: account.id, p_conta_bancaria_id: target as string });
    if (error) throw new Error(error.message);
    await refresh();
  });

  const rows = feed.data?.rows || [];
  const view = useMemo(() => rows.map(tx => {
    const account = accountsById.get(tx.account_id);
    const mapped = !!account?.conta_bancaria_id && systemNames.has(account.conta_bancaria_id);
    const categoria = edits[tx.id]?.categoria ?? tx.categoria_sugerida_id ?? '';
    const fornecedor = edits[tx.id]?.fornecedor ?? tx.fornecedor_sugerido ?? '';
    const duplicate = status === 'pending_review' ? duplicateStatus(tx, feed.data?.ledger || []) : 'new';
    return { tx, account, mapped, categoria, fornecedor, duplicate, blocker: approvalBlocker(tx, mapped, categoria), batch: selectableForBatch(tx, duplicate, mapped, categoria) };
  }), [rows, accountsById, systemNames, edits, status, feed.data]);
  const batchIds = view.filter(v => v.batch).map(v => v.tx.id);
  const chosen = view.filter(v => selected.has(v.tx.id) && !v.blocker);

  const approve = (items: typeof view) => run('approve', async () => {
    const { data: count, error } = await supabase.rpc('aprovar_transacoes_plaid', {
      p_empresa_id: empresaId!,
      p_itens: items.map(v => ({ id: v.tx.id, categoria_id: v.categoria, fornecedor: v.fornecedor.trim() })),
    });
    if (error) throw new Error(error.message);
    toast.success(`${count} ${count === 1 ? 'entry' : 'entries'} recorded`);
    setSelected(new Set());
    await refresh();
    onLedgerChanged?.();
  });

  const approveOne = (item: (typeof view)[number]) => {
    if (item.duplicate === 'duplicate' && !window.confirm('An entry with the same amount and date is already recorded. Record this one anyway?')) return;
    approve([item]);
  };

  const setIgnored = (ids: string[], ignore: boolean) => run('ignore', async () => {
    const { error } = await supabase.rpc('ignorar_transacoes_plaid', { p_empresa_id: empresaId!, p_ids: ids, p_ignorar: ignore });
    if (error) throw new Error(error.message);
    setSelected(new Set());
    await refresh();
  });

  const toggle = (id: string, on: boolean) => setSelected(prev => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next; });
  const categoryName = (id: string | null) => { const c = data?.categories.find(x => x.id === id); return c ? `${c.codigo} ${c.nome}` : '—'; };
  const unmapped = (data?.accounts || []).some(a => !a.conta_bancaria_id);

  return (
    <div className="space-y-6">
      {link && <PlaidLauncher token={link.token} onSuccess={finishLink} onClose={() => setLink(null)} />}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Bank connections</CardTitle>
            <CardDescription>Connected banks send new transactions here automatically, with a suggested category for you to confirm.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={syncNow} disabled={!!busy || !data?.items.length} title="Check the bank for new transactions now">
              <RefreshCw className={`mr-2 h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} />Sync now
            </Button>
            <Button onClick={() => startLink()} disabled={!!busy || !empresaId} title="Connect a bank account through Plaid">
              <Landmark className="mr-2 h-4 w-4" />Link Bank Account
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {connections.isLoading && <p className="text-sm text-muted-foreground">Loading bank connections…</p>}
          {connections.isError && <p className="text-sm text-destructive">Could not load the bank connections.</p>}
          {data && !data.items.length && <p className="text-sm text-muted-foreground">No bank connected yet. Use “Link Bank Account” to connect your first one.</p>}
          {data?.items.map(item => (
            <div key={item.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium" translate="no">{item.institution_name || 'Bank'}</span>
                  {item.status === 'active' && <Badge variant="secondary">Connected</Badge>}
                  {item.status === 'login_required' && <Badge variant="destructive">Sign-in required</Badge>}
                  {item.status === 'error' && <Badge variant="destructive">Connection problem</Badge>}
                  <span className="text-xs text-muted-foreground">{item.last_synced_at ? `Updated ${new Date(item.last_synced_at).toLocaleString('en-US')}` : 'Not updated yet'}</span>
                </div>
                <div className="flex gap-2">
                  {item.status !== 'active' && <Button size="sm" onClick={() => startLink(item.id)} disabled={!!busy} title="Sign in to the bank again to resume updates">Reconnect</Button>}
                  <Button size="sm" variant="ghost" onClick={() => setToDisconnect(item)} disabled={!!busy} title="Disconnect this bank" aria-label={`Disconnect ${item.institution_name || 'bank'}`}><Unlink className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="mt-3 space-y-2">
                {data.accounts.filter(a => a.item_id === item.id).map(account => (
                  <div key={account.id} className="grid items-center gap-2 text-sm sm:grid-cols-[1fr_auto_220px]">
                    <span><span translate="no">{account.name}</span>{account.mask ? ` ••${account.mask}` : ''} <span className="text-muted-foreground">{account.subtype || account.type || ''}</span></span>
                    <span className="tabular-nums" title="Balance reported by the bank">{formatUsd(account.current_balance)}</span>
                    <select className={field} aria-label={`System account for ${account.name}`} title="Account in the system where these transactions are recorded" value={account.conta_bancaria_id || ''} disabled={!!busy} onChange={e => mapAccount(account, item, e.target.value)}>
                      <option value="">Choose system account…</option>
                      {data.systemAccounts.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                      <option value={NEW_ACCOUNT}>+ Create new account</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {unmapped && <p className="flex items-center gap-2 text-sm text-muted-foreground"><AlertTriangle className="h-4 w-4" />Choose the system account for each bank account before approving its transactions.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <div>
            <CardTitle>Recent transactions / Reconciliation</CardTitle>
            <CardDescription>Confirm the category and approve to record the entry in your finances.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {([['pending_review', 'To review'], ['approved', 'Approved'], ['ignored', 'Ignored']] as const).map(([value, label]) => (
              <Button key={value} size="sm" variant={status === value ? 'default' : 'outline'} onClick={() => setStatus(value)}>{label}{status === value && feed.data ? ` (${feed.data.total})` : ''}</Button>
            ))}
            <select className={`${field} w-40`} aria-label="Transaction type" value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>
              <option value="saida">Expenses</option>
              <option value="entrada">Deposits</option>
              <option value="all">All</option>
            </select>
            {status === 'pending_review' && (
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" disabled={!!busy || !selected.size} onClick={() => setIgnored([...selected], true)} title="Hide the selected transactions without recording them">Ignore selected</Button>
                <Button size="sm" disabled={!!busy || !chosen.length} onClick={() => approve(chosen)} title="Record the selected transactions as paid entries">Approve selected ({chosen.length})</Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {feed.isLoading && <p className="text-sm text-muted-foreground">Loading transactions…</p>}
          {feed.isError && <p className="text-sm text-destructive">Could not load the transactions.</p>}
          {feed.data && !rows.length && <p className="text-sm text-muted-foreground">Nothing here.</p>}
          {!!rows.length && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {status === 'pending_review' && <TableHead className="w-8"><Checkbox aria-label="Select all ready to approve" checked={batchIds.length > 0 && batchIds.every(id => selected.has(id))} onCheckedChange={on => setSelected(on ? new Set(batchIds) : new Set())} /></TableHead>}
                    <TableHead>Date</TableHead>
                    <TableHead>Merchant</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="min-w-[200px]">Category</TableHead>
                    <TableHead className="min-w-[160px]">Supplier</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {view.map(item => {
                    const { tx } = item;
                    const options = (data?.categories || []).filter(c => (c.classificacao || 'entrada') === tx.tipo);
                    return (
                      <TableRow key={tx.id}>
                        {status === 'pending_review' && <TableCell><Checkbox aria-label={`Select ${tx.merchant_name || tx.descricao}`} checked={selected.has(tx.id)} onCheckedChange={on => toggle(tx.id, !!on)} /></TableCell>}
                        <TableCell className="whitespace-nowrap">{formatBankDate(tx.data)}</TableCell>
                        <TableCell>
                          <div className="font-medium" translate="no">{tx.merchant_name || tx.descricao}</div>
                          <div className="text-xs text-muted-foreground" translate="no">{tx.merchant_name ? tx.descricao : ''}{item.account ? ` · ${item.account.name}${item.account.mask ? ` ••${item.account.mask}` : ''}` : ''}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">{tx.tipo === 'entrada' ? '+' : '−'}{formatUsd(tx.valor)}</TableCell>
                        <TableCell>
                          {status === 'pending_review' ? (
                            <div className="flex items-center gap-1">
                              <select className={field} aria-label={`Category for ${tx.merchant_name || tx.descricao}`} value={item.categoria} onChange={e => setEdits(prev => ({ ...prev, [tx.id]: { ...prev[tx.id], categoria: e.target.value } }))}>
                                <option value="">Choose category…</option>
                                {options.map(c => <option key={c.id} value={c.id}>{c.codigo} {c.nome}</option>)}
                              </select>
                              {!edits[tx.id]?.categoria && tx.categoria_sugerida_id && (tx.sugestao_origem === 'ai'
                                ? <span title="Suggested by AI"><Sparkles className="h-4 w-4 text-muted-foreground" /></span>
                                : <span title="Same category you approved before for this merchant"><History className="h-4 w-4 text-muted-foreground" /></span>)}
                            </div>
                          ) : categoryName(tx.categoria_id)}
                        </TableCell>
                        <TableCell>
                          {status === 'pending_review' ? (
                            <>
                              <input className={field} name="supplier" translate="no" list="bank-feed-suppliers" aria-label={`Supplier for ${tx.merchant_name || tx.descricao}`} placeholder="Optional" value={item.fornecedor} onChange={e => setEdits(prev => ({ ...prev, [tx.id]: { ...prev[tx.id], fornecedor: e.target.value } }))} />
                            </>
                          ) : <span translate="no">{tx.fornecedor || '—'}</span>}
                        </TableCell>
                        <TableCell>
                          {status === 'approved' && <Badge variant="secondary">Recorded</Badge>}
                          {status === 'ignored' && <Badge variant="outline">Ignored</Badge>}
                          {status === 'pending_review' && (tx.pending ? <Badge variant="outline">Pending at bank</Badge>
                            : item.duplicate === 'duplicate' ? <Badge variant="destructive">Already recorded</Badge>
                            : item.duplicate === 'possible' ? <Badge variant="outline">Possible duplicate</Badge>
                            : <Badge variant="secondary">New</Badge>)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          {status === 'pending_review' && <>
                            <Button size="icon" variant="ghost" disabled={!!busy || !!item.blocker} title={item.blocker || 'Approve and record this entry'} aria-label={`Approve ${tx.merchant_name || tx.descricao}`} onClick={() => approveOne(item)}><Check className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" disabled={!!busy} title="Ignore this transaction" aria-label={`Ignore ${tx.merchant_name || tx.descricao}`} onClick={() => setIgnored([tx.id], true)}><EyeOff className="h-4 w-4" /></Button>
                          </>}
                          {status === 'ignored' && <Button size="icon" variant="ghost" disabled={!!busy} title="Send back to review" aria-label={`Restore ${tx.merchant_name || tx.descricao}`} onClick={() => setIgnored([tx.id], false)}><Undo2 className="h-4 w-4" /></Button>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <datalist id="bank-feed-suppliers">{(data?.suppliers || []).map(name => <option key={name} value={name} />)}</datalist>
              {feed.data && feed.data.total > BANK_FEED_PAGE && <p className="mt-3 text-xs text-muted-foreground">Showing the latest {BANK_FEED_PAGE} of {feed.data.total}. Approve or ignore these to see older ones.</p>}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!toDisconnect} onOpenChange={open => { if (!open) setToDisconnect(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {toDisconnect?.institution_name || 'this bank'}?</AlertDialogTitle>
            <AlertDialogDescription>New transactions will stop arriving and the ones still waiting for review are removed. Entries you already approved stay in your finances.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={e => { e.preventDefault(); if (toDisconnect) disconnect(toDisconnect); }}>Disconnect</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
