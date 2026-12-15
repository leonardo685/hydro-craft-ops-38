import { Navigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { BankSyncPanel } from '@/components/bank-sync/BankSyncPanel';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { supportsBankSync } from '@/lib/company-features';

/** Live bank feed and reconciliation; only companies with the bank-feed capability reach it. */
export default function BankFeed() {
  const { empresaAtual, loading } = useEmpresa();
  if (loading || !empresaAtual) return <AppLayout><p className="text-sm text-muted-foreground">Loading…</p></AppLayout>;
  if (!supportsBankSync(empresaAtual.nome)) return <Navigate to="/financeiro/dashboard" replace />;
  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Bank Feed</h1>
          <p className="text-muted-foreground">Transactions from your connected bank accounts, ready to categorize and record.</p>
        </div>
        <BankSyncPanel />
      </div>
    </AppLayout>
  );
}
