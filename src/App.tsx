
import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { AuthenticatedApp } from "@/components/AuthenticatedApp";

// Public pages - no auth required
import OrdemPorQRCode from "./pages/OrdemPorQRCode";
import AcessoOrdemPublica from "./pages/AcessoOrdemPublica";
import LaudoPublico from "./pages/LaudoPublico";
import Convite from "./pages/Convite";
import ResetPassword from "./pages/ResetPassword";
import CotacaoPublica from "./pages/CotacaoPublica";
import RastreamentoPublico from "./pages/RastreamentoPublico";
import PagamentoStatus from "./pages/PagamentoStatus";
import CustomerPortal from "./pages/CustomerPortal";
import AssinaturaEntrega from "./pages/AssinaturaEntrega";


const queryClient = new QueryClient();

// Component to detect recovery tokens in URL hash and redirect to /reset-password
function RecoveryRedirect() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes('type=recovery') && location.pathname !== '/reset-password') {
      navigate('/reset-password' + hash, { replace: true });
    }
  }, [navigate, location.pathname]);

  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <RecoveryRedirect />
          <Routes>
            {/* Public routes - outside AuthProvider */}
            <Route path="/ordem/:numeroOrdem" element={<OrdemPorQRCode />} />
            <Route path="/acesso-ordem/:numeroOrdem" element={<AcessoOrdemPublica />} />
            <Route path="/laudo-publico/:numeroOrdem" element={<LaudoPublico />} />
            <Route path="/convite/:token" element={<Convite />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/cotacao/:token" element={<CotacaoPublica />} />
            <Route path="/customer-portal" element={<CustomerPortal />} />
            <Route path="/customer-portal/:token" element={<CustomerPortal />} />
            <Route path="/assinatura-entrega/:token" element={<AssinaturaEntrega />} />
            <Route path="/rastreamento/:numeroOrdem" element={<RastreamentoPublico />} />
            <Route path="/pagamento-sucesso" element={<PagamentoStatus sucesso />} />
            <Route path="/pagamento-cancelado" element={<PagamentoStatus sucesso={false} />} />

            
            {/* All other routes - with AuthProvider */}
            <Route path="/*" element={<AuthenticatedApp />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </LanguageProvider>
  </QueryClientProvider>
);

export default App;
