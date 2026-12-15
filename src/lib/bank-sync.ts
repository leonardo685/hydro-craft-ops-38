/** Review rules for transactions imported from the bank feed. */
export type BankTransaction = {
  id: string;
  account_id: string;
  data: string;
  descricao: string;
  merchant_name: string | null;
  valor: number;
  tipo: 'entrada' | 'saida';
  pending: boolean;
  plaid_categoria: string | null;
  categoria_sugerida_id: string | null;
  fornecedor_sugerido: string | null;
  sugestao_origem: string | null;
  status: 'pending_review' | 'approved' | 'ignored';
  categoria_id: string | null;
  fornecedor: string | null;
  lancamento_id: string | null;
  removed_at: string | null;
};
export type LedgerEntry = { id: string; tipo: string; valor: number; data_esperada: string | null; data_realizada: string | null };
export type DuplicateStatus = 'new' | 'possible' | 'duplicate';

const DAY = 86_400_000;
const bankDay = (date: string) => { const [y, m, d] = date.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d, 12); };

/**
 * Same rule as the statement upload: an existing entry of the same type within $0.50 and 3 days is a possible duplicate;
 * the exact amount within 1 day is treated as already recorded.
 */
export function duplicateStatus(tx: Pick<BankTransaction, 'tipo' | 'valor' | 'data'>, entries: LedgerEntry[]): DuplicateStatus {
  let status: DuplicateStatus = 'new';
  const day = bankDay(tx.data);
  for (const entry of entries) {
    if (entry.tipo !== tx.tipo) continue;
    const date = entry.data_realizada || entry.data_esperada;
    if (!date) continue;
    const days = Math.abs(new Date(date).getTime() - day) / DAY;
    const difference = Math.abs(Number(entry.valor) - tx.valor);
    if (days > 3.5 || difference > 0.5) continue;
    if (days <= 1.5 && difference < 0.01) return 'duplicate';
    status = 'possible';
  }
  return status;
}

/** A transaction can become a financial entry only once the bank posted it, it has a category and its account is mapped. */
export function approvalBlocker(tx: Pick<BankTransaction, 'pending' | 'removed_at'>, accountMapped: boolean, categoryId: string | null | undefined): string | null {
  if (tx.pending) return 'Still pending at the bank';
  if (tx.removed_at) return 'Removed by the bank';
  if (!accountMapped) return 'Choose the system account for this bank account';
  if (!categoryId) return 'Choose a category';
  return null;
}

/** "Select all" never picks entries that look already recorded or cannot be approved yet. */
export function selectableForBatch(tx: BankTransaction, duplicate: DuplicateStatus, accountMapped: boolean, categoryId: string | null | undefined): boolean {
  return duplicate !== 'duplicate' && approvalBlocker(tx, accountMapped, categoryId) === null;
}

export const formatUsd = (value: number | null | undefined) =>
  value == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);

export const formatBankDate = (date: string) => { const [y, m, d] = date.slice(0, 10).split('-'); return `${m}/${d}/${y}`; };
