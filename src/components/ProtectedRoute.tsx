import { CompanyText } from "@/components/CompanyText";
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { hasFiscalBilling } from '@/lib/company-features';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermission?: string;
  /** Screens that show money without a menu permission of their own. */
  requiresPrices?: boolean;
}

export function ProtectedRoute({ children, requiredPermission, requiresPrices }: ProtectedRouteProps) {
  const { user, loading, hasPermission, canSeePrices } = useAuth();
  const { empresaAtual, loading: empresaLoading } = useEmpresa();

  if (loading || (requiredPermission === 'faturamento' && empresaLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground"><CompanyText text={"Carregando..."} /></p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (requiredPermission === 'faturamento' && !hasFiscalBilling(empresaAtual?.nome)) {
    return <Navigate to="/" replace />;
  }

  if ((requiredPermission && !hasPermission(requiredPermission)) || (requiresPrices && canSeePrices === false)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <h1 className="text-4xl font-bold mb-4"><CompanyText text={"Acesso Negado"} /></h1>
          <p className="text-muted-foreground mb-4">
            
            <CompanyText text={"Você não tem permissão para acessar esta página."} />
          </p>
          <a href="/" className="text-primary hover:underline">
            
            <CompanyText text={"Voltar para a página inicial"} />
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
