import { companyUiText } from "@/components/CompanyText";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ClipboardList, Search, Calculator, CheckCircle, Receipt, TrendingUp, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEmpresaId } from "@/hooks/use-empresa-id";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { hasFiscalBilling } from "@/lib/company-features";
import { translateTerm } from "@/i18n/dynamicTerms";

const Index = () => {
  const navigate = useNavigate();
  const { empresaAtual } = useEmpresa();
  const { empresaId } = useEmpresaId();
  const { language } = useLanguage();
  const en = language === 'en';

  // Buscar estatísticas reais do banco de dados - filtrado por empresa
  const {
    data: statsData
  } = useQuery({
    queryKey: ['dashboard-stats', empresaId],
    queryFn: async () => {
      if (!empresaId) return null;

      const [recebimentos, orcamentos, ordensAprovadas] = await Promise.all([
        supabase.from('recebimentos').select('status', { count: 'exact' }).eq('empresa_id', empresaId),
        supabase.from('orcamentos').select('status', { count: 'exact' }).eq('status', 'pendente').eq('empresa_id', empresaId),
        supabase.from('orcamentos').select('status', { count: 'exact' }).eq('status', 'aprovado').eq('empresa_id', empresaId)
      ]);

      const aguardandoAnalise = recebimentos.data?.filter(r => r.status === 'recebido').length || 0;
      return {
        totalRecebimentos: recebimentos.count || 0,
        emAnalise: aguardandoAnalise,
        orcamentosPendentes: orcamentos.count || 0,
        ordensAprovadas: ordensAprovadas.count || 0
      };
    },
    enabled: !!empresaId
  });

  // Buscar atividades recentes do banco de dados - filtrado por empresa
  const {
    data: atividadesRecentes
  } = useQuery({
    queryKey: ['atividades-recentes', empresaId],
    queryFn: async () => {
      if (!empresaId) return [];

      const { data, error } = await supabase
        .from('atividades_sistema')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      return data || [];
    },
    enabled: !!empresaId
  });

  const formatarTempoRelativo = (dataStr: string) => {
    const data = new Date(dataStr);
    const agora = new Date();
    const diffMs = agora.getTime() - data.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHoras = Math.floor(diffMs / 3600000);
    const diffDias = Math.floor(diffMs / 86400000);
    if (diffMins < 60) {
      if (en) return diffMins <= 1 ? 'just now' : `${diffMins} minutes ago`;
      return diffMins <= 1 ? 'agora mesmo' : `${diffMins} minutos atrás`;
    }
    if (diffHoras < 24) {
      if (en) return diffHoras === 1 ? '1 hour ago' : `${diffHoras} hours ago`;
      return diffHoras === 1 ? '1 hora atrás' : `${diffHoras} horas atrás`;
    }
    if (en) return diffDias === 1 ? '1 day ago' : `${diffDias} days ago`;
    return diffDias === 1 ? '1 dia atrás' : `${diffDias} dias atrás`;
  };

  const stats = [{
    label: en ? "Received Equipment" : "Equipamentos Recebidos",
    value: statsData?.totalRecebimentos.toString() || "0",
    icon: ClipboardList,
    color: "text-primary"
  }, {
    label: en ? "Awaiting Analysis" : "Aguardando Análise",
    value: statsData?.emAnalise.toString() || "0",
    icon: Search,
    color: "text-warning"
  }, {
    label: en ? "Pending Quotes" : "Orçamentos Pendentes",
    value: statsData?.orcamentosPendentes.toString() || "0",
    icon: Calculator,
    color: "text-accent"
  }, {
    label: en ? "Approved Orders" : "Ordens Aprovadas",
    value: statsData?.ordensAprovadas.toString() || "0",
    icon: CheckCircle,
    color: "text-success"
  }];

  const quickActions = [{
    title: en ? "New Receipt" : "Novo Recebimento",
    description: en ? "Register received equipment" : "Registrar equipamento recebido",
    icon: ClipboardList,
    path: "/recebimentos"
  }, {
    title: en ? "Post Transaction" : "Fazer Lançamento",
    description: en ? "Record a financial transaction" : "Registrar movimentação financeira",
    icon: Receipt,
    path: "/dfc?tab=extrato"
  }, {
    title: en ? "Create Quote" : "Criar Orçamento",
    description: en ? "Generate a commercial proposal" : "Gerar proposta comercial",
    icon: Calculator,
    path: "/orcamentos"
  }, {
    title: en ? "Issue Invoice" : "Emitir Nota Fiscal",
    description: en ? "Bill a completed service" : "Faturar serviço concluído",
    icon: Receipt,
    path: "/faturamento"
  }];

  return <AppLayout>
    <div className="space-y-6">
      <div className="bg-gradient-primary rounded-xl p-6 text-primary-foreground shadow-medium">
        <h1 className="text-3xl font-bold mb-2">{en ? 'Welcome to FixZys ERP' : companyUiText("Bem-vindo ao FixZys ERP")}</h1>
        <p className="text-lg opacity-90">{en ? 'Complete management system for industrial equipment repair' : companyUiText("Sistema completo de gestão para reforma de equipamentos industriais")}</p>
        <div className="flex items-center gap-2 mt-4 text-sm opacity-80">
          <Clock className="h-4 w-4" />
          <span>{en ? 'Last updated' : companyUiText("Última atualização")}: {new Date().toLocaleDateString(en ? 'en-US' : 'pt-BR')}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, index) => <Card key={index} className="shadow-soft hover:shadow-medium transition-smooth">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="bg-primary-light p-2 rounded-lg">
                <stat.icon className={`h-6 w-6 ${stat.color}`} />
              </div>
              <div>
                <p className="text-2xl font-bold">{stat.value}</p>
                <p className="text-sm text-muted-foreground">{stat.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>)}
      </div>

      <Card className="shadow-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            {en ? 'Quick Actions' : companyUiText("Ações Rápidas")}
          </CardTitle>
          <CardDescription>
            {en ? 'Quickly access the main system features' : companyUiText("Acesse rapidamente as principais funcionalidades do sistema")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.filter(action => action.path !== '/faturamento' || hasFiscalBilling(empresaAtual?.nome)).map((action, index) => <Button key={index} variant="outline" className="h-auto p-4 flex flex-col items-center gap-3 hover:bg-primary-light hover:border-primary transition-smooth" onClick={() => navigate(action.path)}>
              <action.icon className="h-8 w-8 text-primary" />
              <div className="text-center">
                <p className="font-medium">{action.title}</p>
                <p className="text-xs text-muted-foreground mt-1">{action.description}</p>
              </div>
            </Button>)}
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            {en ? 'Recent Activity' : companyUiText("Atividades Recentes")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {atividadesRecentes && atividadesRecentes.length > 0 ? atividadesRecentes.map(atividade => <div key={atividade.id} className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
              <div className="w-2 h-2 bg-primary rounded-full" />
              <div className="flex-1">
                <p className="text-sm font-medium">{translateTerm(atividade.descricao, language)}</p>
                <p className="text-xs text-muted-foreground">
                  {formatarTempoRelativo(atividade.created_at)}
                </p>
              </div>
            </div>) : <div className="text-center py-8 text-muted-foreground">
              <p className="text-sm">{en ? 'No activity recorded yet' : companyUiText("Nenhuma atividade registrada ainda")}</p>
              <p className="text-xs mt-1">{en ? 'Activities will appear here as you use the system' : companyUiText("As atividades aparecerão aqui conforme você usar o sistema")}</p>
            </div>}
          </div>
        </CardContent>
      </Card>
    </div>
  </AppLayout>;
};

export default Index;
