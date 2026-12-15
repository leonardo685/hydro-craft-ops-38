import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { BankTransaction, LedgerEntry } from '@/lib/bank-sync';

export type BankItem = { id: string; institution_name: string | null; status: string; error_code: string | null; last_synced_at: string | null };
export type BankAccount = { id: string; item_id: string; conta_bancaria_id: string | null; name: string; mask: string | null; subtype: string | null; type: string | null; current_balance: number | null; balance_updated_at: string | null };
export type SystemAccount = { id: string; nome: string; banco: string | null };
export type FinanceCategory = { id: string; codigo: string; nome: string; classificacao: string | null };

const day = (date: string, offset: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString(); };
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message); };

/** Connected banks, their accounts and the reference lists the review screen needs; everything is scoped to the active company. */
export function useBankConnections(empresaId: string | null) {
  return useQuery({
    queryKey: ['bank-sync', 'connections', empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const [items, accounts, systemAccounts, categories, suppliers] = await Promise.all([
        supabase.from('plaid_items').select('id, institution_name, status, error_code, last_synced_at').eq('empresa_id', empresaId!).order('created_at'),
        supabase.from('plaid_accounts').select('id, item_id, conta_bancaria_id, name, mask, subtype, type, current_balance, balance_updated_at').eq('empresa_id', empresaId!).order('name'),
        supabase.from('contas_bancarias').select('id, nome, banco').eq('empresa_id', empresaId!).eq('ativo', true).order('nome'),
        supabase.from('categorias_financeiras').select('id, codigo, nome, classificacao').eq('empresa_id', empresaId!),
        supabase.from('fornecedores').select('nome').eq('empresa_id', empresaId!).order('nome'),
      ]);
      [items, accounts, systemAccounts, categories, suppliers].forEach(r => fail(r.error));
      const sorted = ((categories.data || []) as FinanceCategory[]).sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));
      return {
        items: (items.data || []) as BankItem[],
        accounts: (accounts.data || []) as BankAccount[],
        systemAccounts: (systemAccounts.data || []) as SystemAccount[],
        categories: sorted,
        suppliers: (suppliers.data || []).map(s => s.nome as string),
      };
    },
  });
}

export const BANK_FEED_PAGE = 300;

/** Latest transactions in one review state, plus the ledger entries around them for the duplicate check. */
export function useBankTransactions(empresaId: string | null, status: BankTransaction['status'], tipo: 'saida' | 'entrada' | 'all') {
  return useQuery({
    queryKey: ['bank-sync', 'transactions', empresaId, status, tipo],
    enabled: !!empresaId,
    queryFn: async () => {
      let query = supabase.from('plaid_transactions')
        .select('id, account_id, data, descricao, merchant_name, valor, tipo, pending, plaid_categoria, categoria_sugerida_id, fornecedor_sugerido, sugestao_origem, status, categoria_id, fornecedor, lancamento_id, removed_at', { count: 'exact' })
        .eq('empresa_id', empresaId!).eq('status', status);
      if (tipo !== 'all') query = query.eq('tipo', tipo);
      const { data, error, count } = await query.order('data', { ascending: false }).order('id').range(0, BANK_FEED_PAGE - 1);
      fail(error);
      const rows = (data || []).map(r => ({ ...r, valor: Number(r.valor) })) as BankTransaction[];
      let ledger: LedgerEntry[] = [];
      if (status === 'pending_review' && rows.length) {
        const from = day(rows[rows.length - 1].data, -4), to = day(rows[0].data, 4);
        const { data: fromFeed, error: feedError } = await supabase.from('plaid_transactions').select('lancamento_id')
          .eq('empresa_id', empresaId!).eq('status', 'approved').not('lancamento_id', 'is', null).gte('data', from.slice(0, 10)).lte('data', to.slice(0, 10)).range(0, 4999);
        fail(feedError);
        // Entries created from this same feed are not duplicates of other purchases.
        const own = new Set((fromFeed || []).map(r => r.lancamento_id));
        for (let page = 0; page < 10; page++) {
          const { data: part, error: ledgerError } = await supabase.from('lancamentos_financeiros').select('id, tipo, valor, data_esperada, data_realizada')
            .eq('empresa_id', empresaId!).gte('data_esperada', from).lte('data_esperada', to).order('id').range(page * 1000, page * 1000 + 999);
          fail(ledgerError);
          ledger = ledger.concat((part || []).filter(e => !own.has(e.id)).map(e => ({ ...e, valor: Number(e.valor) })));
          if ((part || []).length < 1000) break;
        }
      }
      return { rows, total: count ?? rows.length, ledger };
    },
  });
}
