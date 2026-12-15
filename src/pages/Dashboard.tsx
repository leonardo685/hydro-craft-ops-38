import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { Input } from "@/components/ui/input";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { DollarSign, Activity, TrendingUp, TrendingDown, CalendarIcon, Wallet, Clock3, AlertTriangle, CalendarClock, Landmark, ReceiptText } from "lucide-react";
import { AreaChart } from "@/components/ui/area-chart";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/pie-chart";
import { MultipleSelector, type Option } from "@/components/ui/multiple-selector";
import { useState, useMemo } from "react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useLancamentosFinanceiros } from "@/hooks/use-lancamentos-financeiros";
import { useContasBancarias } from "@/hooks/use-contas-bancarias";
import { useCategoriasFinanceiras } from "@/hooks/use-categorias-financeiras";
import { Label } from "@/components/ui/label";
import { LineChart, Line, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LabelList } from 'recharts';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useNavigate } from "react-router-dom";
import { buildCashOutlook, calculateCurrentBalance, calculateOperationalPerformance, percentageChange, salesByCustomer } from "@/lib/dashboard-finance";
import { buildSalesTaxReport } from "@/lib/sales-tax-report";
import { quoteCardValues } from "@/lib/quote-card-values";
import { hasFiscalBilling } from "@/lib/company-features";
import { QuickBooksExpensesButton } from "@/components/QuickBooksExpensesButton";


// Custom Tooltip for mini charts
const CustomTooltip = ({ active, payload, currency = 'BRL' }: any) => {
  if (active && payload && payload.length) {
    const locale = currency === 'USD' ? 'en-US' : 'pt-BR';
    return (
      <div className="rounded-lg border border-border bg-background/95 p-2 text-sm shadow-md backdrop-blur-sm">
        <p className="text-foreground">{`${currency === 'USD' ? 'Value' : companyUiText("Valor")}: ${new Intl.NumberFormat(locale, { style: 'currency', currency }).format(payload[0].value)}`}</p>
      </div>
    );
  }
  return null;
};

// StatCard Component
interface StatCardProps {
  title: string;
  value: string;
  change?: string;
  changeValue?: number;
  icon: React.ElementType;
  chartData: Array<{ month: string; value: number }>;
  loading?: boolean;
  currency: 'USD' | 'BRL';
  language: string;
}

function StatCard({ title, value, change, changeValue = 0, icon: Icon, chartData, loading, currency, language }: StatCardProps) {
  // Detectar se o valor principal é negativo verificando a string
  const isNegativeValue = value.includes('-');
  
  // Determinar cor baseado no valor negativo OU na variação
  const isNegative = isNegativeValue || changeValue < 0;
  const isPositive = !isNegativeValue && changeValue >= 0;
  
  // Cores neon para positivo/negativo
  const chartColor = isNegative ? '#ef4444' : '#10b981'; // vermelho/verde neon
  const valueColor = isNegativeValue 
    ? 'text-red-500' 
    : isPositive && changeValue > 0 
      ? 'text-green-500' 
      : 'text-foreground';

  return (
    <div
      className="group rounded-2xl border border-border/50
                 bg-card/40 p-5 shadow-lg
                 transition-all duration-300 ease-in-out
                 hover:border-border hover:bg-card/60
                 hover:-translate-y-1 cursor-pointer"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="mt-4 flex items-end justify-between">
        {loading ? (
          <div className="text-sm text-muted-foreground">{language === 'en' ? 'Loading...' : companyUiText("Carregando...")}</div>
        ) : (
          <>
            <div className="flex flex-col">
              <p className={`text-2xl font-bold tracking-tighter ${valueColor}`}>{value}</p>
              {change && (
                <div className="flex items-center gap-1 mt-1">
                  {changeValue >= 0 ? (
                    <TrendingUp className="h-3 w-3 text-green-500" />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-red-500" />
                  )}
                  <span className={`text-xs ${changeValue >= 0 ? "text-green-500" : "text-red-500"}`}>
                    {change}
                  </span>
                </div>
              )}
            </div>
            <div className="h-12 w-28">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                  <defs>
                    <linearGradient id={`gradient-${title.replace(/\s/g, '-')}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartColor} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={chartColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip
                    content={<CustomTooltip currency={currency} />}
                    cursor={{
                      stroke: 'hsl(var(--border))',
                      strokeWidth: 1,
                      strokeDasharray: '3 3',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={chartColor}
                    strokeWidth={2}
                    dot={false}
                    fillOpacity={1}
                    fill={`url(#gradient-${title.replace(/\s/g, '-')})`}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface CashCardProps {
  title: string;
  value: string;
  detail: string;
  icon: React.ElementType;
  onClick: () => void;
  alert?: boolean;
}

function CashCard({ title, value, detail, icon: Icon, onClick, alert }: CashCardProps) {
  return (
    <button type="button" onClick={onClick} className="rounded-2xl border border-border/50 bg-card/40 p-5 text-left shadow-sm transition-colors hover:bg-card/70">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
        <Icon className={`h-4 w-4 ${alert ? 'text-destructive' : 'text-muted-foreground'}`} />
      </div>
      <p className={`mt-4 text-2xl font-bold tracking-tight ${alert ? 'text-destructive' : 'text-foreground'}`}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </button>
  );
}

export default function Dashboard() {
  const { lancamentos, loading, refetch } = useLancamentosFinanceiros();
  const { contas, loading: loadingContas } = useContasBancarias();
  const { categorias } = useCategoriasFinanceiras();
  const { t, language } = useLanguage();
  const { empresaAtual } = useEmpresa();
  const navigate = useNavigate();
  const english = language === 'en';
  const usCompany = !hasFiscalBilling(empresaAtual?.nome);
  const currency: 'USD' | 'BRL' = usCompany ? 'USD' : 'BRL';
  const locale = english ? 'en-US' : 'pt-BR';
  const formatCurrency = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value);
  
  const { data: orcamentos = [], isLoading: loadingOrcamentos } = useQuery({
    queryKey: ['orcamentos', empresaAtual?.id],
    queryFn: async () => {
      if (!empresaAtual?.id) return [];
      
      const { data, error } = await supabase
        .from('orcamentos')
        .select('*')
        .eq('empresa_id', empresaAtual.id)
        .order('data_criacao', { ascending: false });
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!empresaAtual?.id
  });
  
  const [dashboardPeriodType, setDashboardPeriodType] = useState<'mes' | 'trimestre' | 'ano' | 'personalizado'>('mes');
  const [customStart, setCustomStart] = useState<string>(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; });
  const [customEnd, setCustomEnd] = useState<string>(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; });
  const inCustomRange = (d: Date) => {
    const ymd = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return (!customStart || ymd >= customStart) && (!customEnd || ymd <= customEnd);
  };
  const yearOptions = Array.from({ length: new Date().getFullYear() - 2022 + 2 }, (_, i) => String(2023 + i));
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [selectedQuarter, setSelectedQuarter] = useState<string>('Q1');
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [showFaturamentoModal, setShowFaturamentoModal] = useState(false);

  // Helper: Filtrar lançamentos por período selecionado
  const getLancamentosFiltrados = useMemo(() => {
    return lancamentos.filter(l => {
      // Mesma lógica do DRE: híbrida de competência
      const ehRecorrencia = !!l.frequenciaRepeticao;
      const dataReferencia = ehRecorrencia ? l.dataEsperada : l.dataEmissao;
      
      // Validar se a data de referência existe
      if (!dataReferencia) return false;
      
      const dataLanc = new Date(dataReferencia);
      
      if (dashboardPeriodType === 'personalizado') {
        return inCustomRange(dataLanc);
      }
      if (dashboardPeriodType === 'mes') {
        return dataLanc.getMonth() === selectedMonth.getMonth() 
          && dataLanc.getFullYear() === selectedMonth.getFullYear();
      } else if (dashboardPeriodType === 'trimestre') {
        const ano = parseInt(selectedYear);
        const quarterMonths = {
          'Q1': [0, 1, 2],
          'Q2': [3, 4, 5],
          'Q3': [6, 7, 8],
          'Q4': [9, 10, 11]
        };
        return quarterMonths[selectedQuarter as keyof typeof quarterMonths].includes(dataLanc.getMonth())
          && dataLanc.getFullYear() === ano;
      } else { // ano
        return dataLanc.getFullYear() === parseInt(selectedYear);
      }
    });
  }, [lancamentos, dashboardPeriodType, selectedMonth, selectedQuarter, selectedYear, customStart, customEnd]);

  // Helper: Obter cor dinâmica por categoria
  const getCorCategoria = (categoria: any, index: number): string => {
    // Se já tem cor definida no banco e não é null, usar ela
    if (categoria.cor) return categoria.cor;
    
    // Paletas de cores por tipo de categoria
    const paletaReceitas = [
      '#065f46', // verde escuro
      '#047857',
      '#059669',
      '#10b981', // verde médio
      '#34d399',
      '#6ee7b7'  // verde claro
    ];
    
    const paletaDespesas = [
      '#991b1b', // vermelho escuro
      '#dc2626',
      '#ef4444', // vermelho médio
      '#f87171',
      '#fca5a5',
      '#fecaca'  // vermelho claro
    ];
    
    const paletaDespesasFixas = [
      '#ea580c', // laranja escuro
      '#f97316',
      '#fb923c',
      '#fdba74',
      '#fed7aa'
    ];
    
    const paletaInvestimentos = [
      '#ca8a04', // amarelo escuro
      '#eab308',
      '#facc15',
      '#fde047',
      '#fef08a'
    ];
    
    // Identificar tipo pela categoria
    const codigo = categoria.codigo || '';
    if (codigo.startsWith('1')) { // Receitas
      return paletaReceitas[index % paletaReceitas.length];
    } else if (codigo.startsWith('2')) { // Custos Variáveis
      return paletaDespesas[index % paletaDespesas.length];
    } else if (codigo.startsWith('3')) { // Despesas Fixas
      return paletaDespesasFixas[index % paletaDespesasFixas.length];
    } else if (codigo.startsWith('4')) { // Investimentos
      return paletaInvestimentos[index % paletaInvestimentos.length];
    }
    
    // Fallback para cores neutras
    return ['#64748b', '#94a3b8', '#cbd5e1'][index % 3];
  };

  // Helper: Obter label do período selecionado
  const getPeriodoLabel = (): string => {
    if (dashboardPeriodType === 'personalizado') {
      const f = (x: string) => x ? x.split('-').reverse().join('/') : '...';
      return `${f(customStart)} a ${f(customEnd)}`;
    }
    if (dashboardPeriodType === 'mes') {
      return selectedMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    } else if (dashboardPeriodType === 'trimestre') {
      return `${selectedQuarter}/${selectedYear}`;
    } else {
      return selectedYear;
    }
  };

  // Calcular dados mensais a partir dos lançamentos reais - últimos 12 meses
  const monthlyData = useMemo(() => {
    const hoje = new Date();
    const dados = [];
    
    for (let i = 11; i >= 0; i--) {
      const data = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const mes = data.toLocaleDateString('pt-BR', { month: 'short' });
      const ano = data.getFullYear();
      const mesIndex = data.getMonth();
      
      const lancamentosMes = lancamentos.filter(l => {
        const dataLanc = new Date(l.dataEsperada);
        return dataLanc.getMonth() === mesIndex && dataLanc.getFullYear() === ano;
      });

      // Receitas Operacionais (categoria 1)
      const receitasOperacionais = lancamentosMes
        .filter(l => l.tipo === 'entrada' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('1'))
        .reduce((acc, l) => acc + l.valor, 0);

      // Custos Variáveis (categoria 2)
      const custosVariaveis = lancamentosMes
        .filter(l => l.tipo === 'saida' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('2'))
        .reduce((acc, l) => acc + l.valor, 0);

      // Despesas Fixas (categoria 3)
      const despesasFixas = lancamentosMes
        .filter(l => l.tipo === 'saida' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('3'))
        .reduce((acc, l) => acc + l.valor, 0);

      // Investimentos (categoria 4)
      const investimentos = lancamentosMes
        .filter(l => l.tipo === 'saida' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('4'))
        .reduce((acc, l) => acc + l.valor, 0);

      // Receitas Não Operacionais (categoria 5)
      const receitasNaoOperacionais = lancamentosMes
        .filter(l => l.tipo === 'entrada' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('5'))
        .reduce((acc, l) => acc + l.valor, 0);

      // Saídas Não Operacionais (categoria 6)
      const saidasNaoOperacionais = lancamentosMes
        .filter(l => l.tipo === 'saida' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('6'))
        .reduce((acc, l) => acc + l.valor, 0);

      const totalReceitas = receitasOperacionais + receitasNaoOperacionais;
      const margemContribuicao = totalReceitas - custosVariaveis;
      const lucroLiquido = margemContribuicao - despesasFixas - investimentos - saidasNaoOperacionais;

      dados.push({
        mes: `${mes}/${ano.toString().slice(2)}`,
        faturamento: receitasOperacionais,
        custosVariaveis,
        despesasFixas,
        investimentos,
        margemContribuicao,
        lucroLiquido,
      });
    }
    
    return dados;
  }, [lancamentos, categorias]);

  const columnOptions: Option[] = [
    { value: 'faturamento', label: 'Faturamento' },
    { value: 'margemContribuicao', label: 'Margem de Contribuição' },
    { value: 'lucroLiquido', label: 'Lucro Líquido' },
    { value: 'despesasTotais', label: 'Despesas Totais' },
  ];

  const [selectedColumns, setSelectedColumns] = useState<Option[]>([
    { value: 'faturamento', label: 'Faturamento' },
    { value: 'margemContribuicao', label: 'Margem de Contribuição' },
    { value: 'lucroLiquido', label: 'Lucro Líquido' },
  ]);

  const visibleData = {
    faturamento: selectedColumns.some(col => col.value === 'faturamento'),
    margemContribuicao: selectedColumns.some(col => col.value === 'margemContribuicao'),
    lucroLiquido: selectedColumns.some(col => col.value === 'lucroLiquido'),
    despesasTotais: selectedColumns.some(col => col.value === 'despesasTotais'),
  };

  // Actual bank balance, independent of the reporting period.
  const saldoAtual = useMemo(() => calculateCurrentBalance(contas, lancamentos), [contas, lancamentos]);
  const cashOutlook = useMemo(() => buildCashOutlook(lancamentos, saldoAtual), [lancamentos, saldoAtual]);
  const salesTaxSummary = useMemo(() => {
    const reference = dashboardPeriodType === 'mes' ? selectedMonth : new Date();
    const entries = lancamentos.map(entry => ({
      descricao: entry.descricao,
      pago: entry.pago,
      data_realizada: entry.dataRealizada?.toISOString() || null,
    }));
    return buildSalesTaxReport(orcamentos, entries, empresaAtual?.nome, reference.getFullYear(), reference.getMonth());
  }, [orcamentos, lancamentos, empresaAtual?.nome, dashboardPeriodType, selectedMonth]);

  // Calcular impostos pagos do período filtrado
  const impostosPagosPeriodo = useMemo(() => {
    return getLancamentosFiltrados
      .filter(l => 
        l.tipo === 'saida'
        && l.pago
        && l.descricao?.toLowerCase().includes('imposto')
      )
      .reduce((acc, l) => acc + l.valor, 0);
  }, [getLancamentosFiltrados]);

  // Calcular investimentos do período filtrado (categoria 4)
  const investimentosPeriodo = useMemo(() => {
    return getLancamentosFiltrados
      .filter(l => 
        l.tipo === 'saida'
        && l.categoriaId 
        && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('4')
      )
      .reduce((acc, l) => acc + l.valor, 0);
  }, [getLancamentosFiltrados, categorias]);

  // Filtrar receitas operacionais no período usando data_emissao
  const receitasOperacionaisPeriodo = useMemo(() => {
    // Encontrar categoria "Receitas Operacionais" (código 1)
    const categoriaReceitasOperacionais = categorias.find(c => c.tipo === 'mae' && c.codigo === '1');
    const categoriasReceitasFilhas = categorias.filter(c => c.tipo === 'filha' && c.categoriaMaeId === categoriaReceitasOperacionais?.id);
    const idsReceitasOperacionais = [
      categoriaReceitasOperacionais?.id,
      ...categoriasReceitasFilhas.map(c => c.id)
    ].filter(Boolean);
    
    // Filtrar lançamentos de entrada (receitas) da categoria 1
    return getLancamentosFiltrados.filter(l => 
      l.tipo === 'entrada' 
      && l.categoriaId 
      && idsReceitasOperacionais.includes(l.categoriaId)
    );
  }, [getLancamentosFiltrados, categorias]);

  const previousMonthPerformance = useMemo(() => {
    const previous = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1);
    const entries = lancamentos.filter(entry => {
      const reference = entry.frequenciaRepeticao ? entry.dataEsperada : entry.dataEmissao;
      if (!reference) return false;
      const date = new Date(reference);
      return date.getMonth() === previous.getMonth() && date.getFullYear() === previous.getFullYear();
    });
    return calculateOperationalPerformance(entries, categorias);
  }, [lancamentos, categorias, selectedMonth]);

  const comparisonText = (current: number, previous: number) => {
    const change = percentageChange(current, previous);
    if (change === null) return english ? 'New vs previous month' : 'Novo em relação ao mês anterior';
    return `${change >= 0 ? '+' : ''}${change}% ${english ? 'vs previous month' : 'vs mês anterior'}`;
  };

  // Calcular cards do dashboard com base no período selecionado
  const dashboardCards = useMemo(() => {
    // Receitas Operacionais do período filtrado (APENAS categoria 1 - igual ao DRE)
    const categoriaReceitasOperacionais = categorias.find(c => c.tipo === 'mae' && c.codigo === '1');
    const categoriasReceitasFilhas = categorias.filter(c => c.tipo === 'filha' && c.categoriaMaeId === categoriaReceitasOperacionais?.id);
    const idsReceitasOperacionais = categoriasReceitasFilhas.map(c => c.id);
    
    const receitasPeriodo = getLancamentosFiltrados
      .filter(l => l.tipo === 'entrada' && l.categoriaId && idsReceitasOperacionais.includes(l.categoriaId))
      .reduce((acc, l) => acc + l.valor, 0);
    
    // Custos Variáveis do período filtrado (categoria 2)
    const custosVariaveisPeriodo = getLancamentosFiltrados
      .filter(l => l.tipo === 'saida' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('2'))
      .reduce((acc, l) => acc + l.valor, 0);
    
    // Despesas Fixas do período filtrado (categoria 3)
    const despesasFixasPeriodo = getLancamentosFiltrados
      .filter(l => l.tipo === 'saida' && l.categoriaId && categorias.find(c => c.id === l.categoriaId)?.codigo?.startsWith('3'))
      .reduce((acc, l) => acc + l.valor, 0);
    
    // Margem de Contribuição
    const margemContribuicao = receitasPeriodo - custosVariaveisPeriodo;
    const margemPercentual = receitasPeriodo > 0 ? (margemContribuicao / receitasPeriodo) * 100 : 0;
    
    // Lucro Líquido
    const lucroLiquido = margemContribuicao - despesasFixasPeriodo - investimentosPeriodo;
    
    // Preparar dados dos mini gráficos (últimos 7 meses)
    const last7Months = monthlyData.slice(-7);
    
    return [
      {
        title: t('dashboard.revenue'),
        value: formatCurrency(receitasPeriodo),
        change: dashboardPeriodType === 'mes' ? comparisonText(receitasPeriodo, previousMonthPerformance.revenue) : "",
        changeValue: percentageChange(receitasPeriodo, previousMonthPerformance.revenue) ?? 0,
        icon: TrendingUp,
        chartData: last7Months.map(m => ({ month: m.mes, value: m.faturamento }))
      },
      {
        title: t('dashboard.contributionMargin'),
        value: `${margemPercentual.toFixed(1)}%`,
        change: "",
        changeValue: 0,
        icon: Activity,
        chartData: last7Months.map(m => ({ month: m.mes, value: m.margemContribuicao }))
      },
      {
        title: t('dashboard.netProfit'),
        value: formatCurrency(lucroLiquido),
        change: dashboardPeriodType === 'mes' ? comparisonText(lucroLiquido, previousMonthPerformance.netProfit) : "",
        changeValue: percentageChange(lucroLiquido, previousMonthPerformance.netProfit) ?? 0,
        icon: TrendingUp,
        chartData: last7Months.map(m => ({ month: m.mes, value: m.lucroLiquido }))
      },
      {
        title: english ? "Taxes Paid" : "Impostos Pagos",
        value: formatCurrency(impostosPagosPeriodo),
        change: "",
        changeValue: 0,
        icon: Activity,
        chartData: last7Months.map(m => ({ month: m.mes, value: 0 }))
      },
      {
        title: english ? "Investments" : "Investimentos",
        value: formatCurrency(investimentosPeriodo),
        change: "",
        changeValue: 0,
        icon: Activity,
        chartData: last7Months.map(m => ({ month: m.mes, value: m.investimentos }))
      }
    ];
  }, [getLancamentosFiltrados, categorias, monthlyData, saldoAtual, impostosPagosPeriodo, investimentosPeriodo, t, dashboardPeriodType, previousMonthPerformance, english, currency]);

  const orcamentosAprovadosPeriodo = useMemo(() => orcamentos.filter(orc => {
    if (orc.status !== 'aprovado' && orc.status !== 'finalizado') return false;
    const dataRef = new Date(orc.data_aprovacao || orc.data_criacao);
    if (dashboardPeriodType === 'personalizado') return inCustomRange(dataRef);
    if (dashboardPeriodType === 'mes') {
      return dataRef.getMonth() === selectedMonth.getMonth() && dataRef.getFullYear() === selectedMonth.getFullYear();
    }
    if (dashboardPeriodType === 'trimestre') {
      const quarterMonths = { Q1: [0, 1, 2], Q2: [3, 4, 5], Q3: [6, 7, 8], Q4: [9, 10, 11] };
      return quarterMonths[selectedQuarter as keyof typeof quarterMonths].includes(dataRef.getMonth()) && dataRef.getFullYear() === parseInt(selectedYear);
    }
    return dataRef.getFullYear() === parseInt(selectedYear);
  }), [orcamentos, dashboardPeriodType, selectedMonth, selectedQuarter, selectedYear, customStart, customEnd]);

  const vendasCards = useMemo(() => {
    const totalVendas = orcamentosAprovadosPeriodo.reduce((acc, quote) => acc + quoteCardValues(quote, empresaAtual?.nome).value, 0);
    const quantidadePedidos = orcamentosAprovadosPeriodo.length;
    const ticketMedio = quantidadePedidos > 0 ? totalVendas / quantidadePedidos : 0;
    const previousMonth = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1);
    const previousMonthSales = orcamentos.filter(quote => {
      if (quote.status !== 'aprovado' && quote.status !== 'finalizado') return false;
      const date = new Date(quote.data_aprovacao || quote.data_criacao);
      return date.getMonth() === previousMonth.getMonth() && date.getFullYear() === previousMonth.getFullYear();
    }).reduce((acc, quote) => acc + quoteCardValues(quote, empresaAtual?.nome).value, 0);

    const last7MonthsVendas = monthlyData.slice(-7).map((month, index) => {
      const monthDate = new Date();
      monthDate.setMonth(monthDate.getMonth() - (6 - index));
      const value = orcamentos.filter(quote => {
        if (quote.status !== 'aprovado' && quote.status !== 'finalizado') return false;
        const date = new Date(quote.data_aprovacao || quote.data_criacao);
        return date.getMonth() === monthDate.getMonth() && date.getFullYear() === monthDate.getFullYear();
      }).reduce((acc, quote) => acc + quoteCardValues(quote, empresaAtual?.nome).value, 0);
      return { month: month.mes, value };
    });

    return [
      {
        title: english ? "Net Sales" : "Vendas Líquidas",
        value: formatCurrency(totalVendas),
        change: dashboardPeriodType === 'mes' ? comparisonText(totalVendas, previousMonthSales) : "",
        changeValue: percentageChange(totalVendas, previousMonthSales) ?? 0,
        icon: DollarSign,
        chartData: last7MonthsVendas
      },
      {
        title: english ? "Invoices" : "Quantidade de Pedidos",
        value: quantidadePedidos.toString(),
        change: "",
        changeValue: 0,
        icon: Activity,
        chartData: last7MonthsVendas.map(m => ({ ...m, value: m.value > 0 ? 1 : 0 }))
      },
      {
        title: english ? "Average Invoice" : "Ticket Médio",
        value: formatCurrency(ticketMedio),
        change: "",
        changeValue: 0,
        icon: TrendingUp,
        chartData: last7MonthsVendas
      }
    ];
  }, [orcamentos, orcamentosAprovadosPeriodo, dashboardPeriodType, selectedMonth, monthlyData, empresaAtual?.nome, english, currency]);

  const vendasPorCliente = useMemo(
    () => salesByCustomer(orcamentosAprovadosPeriodo, empresaAtual?.nome),
    [orcamentosAprovadosPeriodo, empresaAtual?.nome],
  );
  const maiorVendaCliente = Math.max(1, ...vendasPorCliente.map(item => item.total));

  // Dados para gráfico de pizza - Categorias de Faturamento (com filtro de período)
  const faturamentoPorCategoria = useMemo(() => {
    const categoriaMap = new Map<string, { valor: number; categoria: any }>();
    
    getLancamentosFiltrados
      .filter(l => l.tipo === 'entrada' && l.categoriaId)
      .forEach(l => {
        const categoria = categorias.find(c => c.id === l.categoriaId);
        if (categoria) {
          const atual = categoriaMap.get(categoria.nome) || { valor: 0, categoria };
          categoriaMap.set(categoria.nome, { valor: atual.valor + l.valor, categoria });
        }
      });
    
    return Array.from(categoriaMap.entries())
      .map(([name, data], index) => ({ 
        name, 
        value: data.valor,
        fill: getCorCategoria(data.categoria, index)
      }))
      .sort((a, b) => b.value - a.value);
  }, [getLancamentosFiltrados, categorias]);

  // Dados para gráfico de pizza - Categorias de Despesas Variáveis (com filtro de período)
  const despesasVariaveisPorCategoria = useMemo(() => {
    const categoriaMap = new Map<string, { valor: number; categoria: any }>();
    
    // Paleta expandida de tons de vermelho para despesas variáveis
    const paletaVermelho = [
      '#7f1d1d', // vermelho muito escuro
      '#991b1b', // vermelho escuro
      '#b91c1c', // vermelho escuro médio
      '#dc2626', // vermelho
      '#ef4444', // vermelho médio
      '#f87171', // vermelho claro
      '#fca5a5', // vermelho mais claro
      '#fecaca', // vermelho bem claro
      '#fee2e2', // vermelho muito claro
      '#9f1239', // rosa escuro
      '#e11d48', // rosa médio
      '#f43f5e', // rosa
    ];
    
    getLancamentosFiltrados
      .filter(l => {
        const categoria = categorias.find(c => c.id === l.categoriaId);
        return l.tipo === 'saida' && categoria?.codigo?.startsWith('2'); // Categoria 2 = Custos Variáveis
      })
      .forEach(l => {
        const categoria = categorias.find(c => c.id === l.categoriaId);
        if (categoria) {
          const atual = categoriaMap.get(categoria.nome) || { valor: 0, categoria };
          categoriaMap.set(categoria.nome, { valor: atual.valor + l.valor, categoria });
        }
      });
    
    return Array.from(categoriaMap.entries())
      .map(([name, data], index) => ({ 
        name, 
        value: data.valor,
        fill: paletaVermelho[index % paletaVermelho.length] // Usar paleta de vermelhos
      }))
      .sort((a, b) => b.value - a.value); // Ordena do maior para o menor
  }, [getLancamentosFiltrados, categorias]);

  // Configuração de cores para os gráficos de pizza
  const faturamentoChartConfig = useMemo(() => {
    const config: ChartConfig = {
      value: {
        label: "Valor",
      },
    };
    
    faturamentoPorCategoria.forEach((item, index) => {
      config[item.name] = {
        label: item.name,
        color: item.fill,
      };
    });
    
    return config;
  }, [faturamentoPorCategoria]);

  const despesasChartConfig = useMemo(() => {
    const config: ChartConfig = {
      value: {
        label: "Valor",
      },
    };
    
    despesasVariaveisPorCategoria.forEach((item, index) => {
      config[item.name] = {
        label: item.name,
        color: item.fill,
      };
    });
    
    return config;
  }, [despesasVariaveisPorCategoria]);

  const colors = {
    faturamento: '#10b981',        // Verde
    custosVariaveis: '#ef4444',    // Vermelho
    despesasFixas: '#f59e0b',      // Laranja
    margemContribuicao: '#3b82f6', // Azul
    lucroLiquido: '#10b981',
    despesasTotais: 'hsl(var(--destructive))'
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{english ? 'Financial Dashboard' : companyUiText("Dashboard Financeiro")}</h1>
            <p className="text-muted-foreground">{english ? 'Cash, profit, sales and obligations' : companyUiText("Caixa, lucro, vendas e obrigações")}</p>
          </div>
          <QuickBooksExpensesButton onReconciled={refetch} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{english ? 'Period Filter' : companyUiText("Filtro de Período")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium"><CompanyText text={"Tipo de Período"} /></label>
                <Select value={dashboardPeriodType} onValueChange={(value: 'mes' | 'trimestre' | 'ano' | 'personalizado') => setDashboardPeriodType(value)}>
                  <SelectTrigger>
                    <SelectValue placeholder={companyUiText("Selecione o tipo")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mes"><CompanyText text={"Mês"} /></SelectItem>
                    <SelectItem value="trimestre"><CompanyText text={"Trimestre"} /></SelectItem>
                    <SelectItem value="ano"><CompanyText text={"Ano"} /></SelectItem>
                    <SelectItem value="personalizado"><CompanyText text={"Período personalizado"} /></SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {dashboardPeriodType === 'mes' && (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium"><CompanyText text={"Selecionar Mês"} /></label>
                    <Select value={String(selectedMonth.getMonth())} onValueChange={(v) => setSelectedMonth(new Date(selectedMonth.getFullYear(), parseInt(v), 1))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"].map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium"><CompanyText text={"Selecionar Ano"} /></label>
                    <Select value={String(selectedMonth.getFullYear())} onValueChange={(v) => setSelectedMonth(new Date(parseInt(v), selectedMonth.getMonth(), 1))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {yearOptions.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              {dashboardPeriodType === 'personalizado' && (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium"><CompanyText text={"Data inicial"} /></label>
                    <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium"><CompanyText text={"Data final"} /></label>
                    <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
                  </div>
                </>
              )}

              {dashboardPeriodType === 'trimestre' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium"><CompanyText text={"Selecionar Trimestre"} /></label>
                  <Select value={selectedQuarter} onValueChange={setSelectedQuarter}>
                    <SelectTrigger>
                      <SelectValue placeholder={companyUiText("Escolha o trimestre")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Q1">Q1 (Jan - Mar)</SelectItem>
                      <SelectItem value="Q2"><CompanyText text={"Q2 (Abr - Jun)"} /></SelectItem>
                      <SelectItem value="Q3"><CompanyText text={"Q3 (Jul - Set)"} /></SelectItem>
                      <SelectItem value="Q4"><CompanyText text={"Q4 (Out - Dez)"} /></SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(dashboardPeriodType === 'trimestre' || dashboardPeriodType === 'ano') && (
                <div className="space-y-2">
                  <label className="text-sm font-medium"><CompanyText text={"Selecionar Ano"} /></label>
                  <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger>
                      <SelectValue placeholder={companyUiText("Escolha o ano")} />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}

            </div>
          </CardContent>
        </Card>

        <section aria-labelledby="cash-dashboard-heading" className="space-y-4">
          <div>
            <h2 id="cash-dashboard-heading" className="text-xl font-semibold text-foreground">{english ? 'Cash & receivables' : companyUiText("Caixa e recebimentos")}</h2>
            <p className="text-sm text-muted-foreground">{english ? 'Actual cash, open receivables and the next 30 days.' : companyUiText("Caixa real, valores a receber e os próximos 30 dias.")}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <CashCard title={english ? 'Current bank balance' : companyUiText("Saldo bancário atual")} value={formatCurrency(saldoAtual)} detail={english ? 'Opening balances + realized transactions' : 'Saldos iniciais + lançamentos realizados'} icon={Wallet} onClick={() => navigate('/dfc')} />
            <CashCard title={english ? 'To receive' : companyUiText("A receber")} value={formatCurrency(cashOutlook.toReceive)} detail={`${formatCurrency(cashOutlook.expectedReceipts)} ${english ? 'expected in the next 30 days' : 'previstos para os próximos 30 dias'}`} icon={Clock3} onClick={() => navigate('/orcamentos')} />
            <CashCard title={english ? 'Overdue receivables' : companyUiText("Recebimentos em atraso")} value={formatCurrency(cashOutlook.overdue)} detail={`${cashOutlook.overdueCount} ${english ? 'overdue receivables' : 'recebimentos em atraso'}`} icon={AlertTriangle} alert={cashOutlook.overdue > 0} onClick={() => navigate('/orcamentos')} />
            <CashCard title={english ? 'Payments due in 30 days' : companyUiText("Pagamentos nos próximos 30 dias")} value={formatCurrency(cashOutlook.upcomingPayments)} detail={`${cashOutlook.upcomingPaymentCount} ${english ? 'upcoming payments' : 'pagamentos previstos'}`} icon={CalendarClock} onClick={() => navigate('/dfc')} />
            <CashCard title={english ? 'Projected balance in 30 days' : companyUiText("Saldo projetado em 30 dias")} value={formatCurrency(cashOutlook.projectedBalance)} detail={english ? 'Balance + expected receipts − upcoming payments' : 'Saldo + recebimentos previstos − pagamentos'} icon={Landmark} onClick={() => navigate('/dfc')} />
            {usCompany && <CashCard title={english ? 'Texas sales tax collected' : companyUiText("Sales Tax recebido no Texas")} value={formatCurrency(salesTaxSummary.salesTax)} detail={`${(dashboardPeriodType === 'mes' ? selectedMonth : new Date()).toLocaleDateString(locale, { month: 'long', year: 'numeric' })} · ${english ? 'View report' : 'Ver relatório'}`} icon={ReceiptText} onClick={() => navigate('/orcamentos/sales-tax')} />}
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {dashboardCards.map((card, index) => (
            <div 
              key={index}
              onClick={() => {
                if (card.title === "Faturamento Total") {
                  setShowFaturamentoModal(true);
                }
              }}
            >
              <StatCard
                title={card.title}
                value={card.value}
                change={card.change}
                changeValue={card.changeValue}
                icon={card.icon}
                chartData={card.chartData}
                loading={loading || loadingContas}
                currency={currency}
                language={language}
              />
            </div>
          ))}
        </div>

        {/* Cards de Vendas */}
        <Card>
          <CardHeader>
            <CardTitle>{english ? 'Sales Metrics' : companyUiText("Métricas de Vendas")} - {getPeriodoLabel()}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {vendasCards.map((card, index) => (
                <StatCard
                  key={index}
                  title={card.title}
                  value={card.value}
                  change={card.change}
                  changeValue={card.changeValue}
                  icon={card.icon}
                  chartData={card.chartData}
                  loading={loadingOrcamentos}
                  currency={currency}
                  language={language}
                />
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{english ? `Sales by Customer — ${getPeriodoLabel()}` : companyUiFormat("Vendas por Cliente — {{0}}", [getPeriodoLabel()])}</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingOrcamentos ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{english ? 'Loading data...' : companyUiText("Carregando dados...")}</p>
            ) : vendasPorCliente.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{english ? 'No approved or finalized invoices in this period.' : companyUiText("Nenhuma venda aprovada ou finalizada neste período.")}</p>
            ) : (
              <div className="space-y-4">
                {vendasPorCliente.slice(0, 8).map(item => (
                  <div key={item.customer} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                    <div className="min-w-0">
                      <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-foreground">{item.customer}</span>
                        <span className="shrink-0 text-muted-foreground">{item.invoices} {english ? (item.invoices === 1 ? 'invoice' : 'invoices') : (item.invoices === 1 ? companyUiText("venda") : companyUiText("vendas"))}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, item.total / maiorVendaCliente * 100)}%` }} /></div>
                    </div>
                    <span className="self-end text-sm font-semibold text-foreground">{formatCurrency(item.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{english ? 'Financial Overview — Last 12 Months' : companyUiText("Visão Geral Financeira - Últimos 12 Meses")}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center h-80 text-muted-foreground">
                
                <CompanyText text={"Carregando dados..."} />
              </div>
            ) : monthlyData.every(m => m.faturamento === 0) ? (
              <div className="flex items-center justify-center h-80 text-muted-foreground">
                
                <CompanyText text={"Nenhum dado disponível. Comece adicionando lançamentos financeiros."} />
              </div>
            ) : (
              <AreaChart
                data={monthlyData}
                categories={["faturamento", "custosVariaveis", "despesasFixas", "margemContribuicao"]}
                index="mes"
                colors={[colors.faturamento, colors.custosVariaveis, colors.despesasFixas, colors.margemContribuicao]}
                className="h-80"
              />
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle><CompanyText text={"Faturamento por Categoria -"} /> {getPeriodoLabel()}</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-80 text-muted-foreground">
                  
                  <CompanyText text={"Carregando dados..."} />
                </div>
              ) : faturamentoPorCategoria.length === 0 ? (
                <div className="flex items-center justify-center h-80 text-muted-foreground">
                  
                  <CompanyText text={"Nenhum dado disponível para o período selecionado."} />
                </div>
              ) : (
                <ChartContainer
                  config={faturamentoChartConfig}
                  className="mx-auto aspect-square max-h-[350px]"
                >
                  <PieChart>
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          nameKey="name"
                          formatter={(value) => 
                            new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL'
                            }).format(Number(value))
                          }
                        />
                      }
                    />
                    <Pie
                      data={faturamentoPorCategoria}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      paddingAngle={4}
                      cornerRadius={8}
                    >
                      {faturamentoPorCategoria.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                      <LabelList
                        dataKey="name"
                        position="outside"
                        className="fill-foreground text-xs"
                        stroke="none"
                        fontSize={12}
                        formatter={(value: any) => {
                          const item = faturamentoPorCategoria.find(i => i.name === value);
                          if (!item) return value;
                          const total = faturamentoPorCategoria.reduce((sum, i) => sum + i.value, 0);
                          const percent = ((item.value / total) * 100).toFixed(0);
                          return `${value} ${percent}%`;
                        }}
                      />
                    </Pie>
                  </PieChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle><CompanyText text={"Despesas Variáveis por Categoria -"} /> {getPeriodoLabel()}</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-80 text-muted-foreground">
                  
                  <CompanyText text={"Carregando dados..."} />
                </div>
              ) : despesasVariaveisPorCategoria.length === 0 ? (
                <div className="flex items-center justify-center h-80 text-muted-foreground">
                  
                  <CompanyText text={"Nenhum dado disponível para o período selecionado."} />
                </div>
              ) : (
                <ChartContainer
                  config={despesasChartConfig}
                  className="mx-auto aspect-square max-h-[350px]"
                >
                  <PieChart>
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          nameKey="name"
                          formatter={(value) => 
                            new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL'
                            }).format(Number(value))
                          }
                        />
                      }
                    />
                    <Pie
                      data={despesasVariaveisPorCategoria}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      paddingAngle={4}
                      cornerRadius={8}
                    >
                      {despesasVariaveisPorCategoria.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                      <LabelList
                        dataKey="name"
                        position="outside"
                        className="fill-foreground text-xs"
                        stroke="none"
                        fontSize={12}
                        formatter={(value: any) => {
                          const item = despesasVariaveisPorCategoria.find(i => i.name === value);
                          if (!item) return value;
                          const total = despesasVariaveisPorCategoria.reduce((sum, i) => sum + i.value, 0);
                          const percent = ((item.value / total) * 100).toFixed(0);
                          return `${value} ${percent}%`;
                        }}
                      />
                    </Pie>
                  </PieChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Modal de Detalhes de Faturamento */}
        <Dialog open={showFaturamentoModal} onOpenChange={setShowFaturamentoModal}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle><CompanyText text={"Receitas Operacionais -"} /> {getPeriodoLabel()}</DialogTitle>
            </DialogHeader>
            <div className="mt-4">
              {receitasOperacionaisPeriodo.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  
                  <CompanyText text={"Nenhuma receita operacional neste período."} />
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead><CompanyText text={"Data Emissão"} /></TableHead>
                      <TableHead><CompanyText text={"Descrição"} /></TableHead>
                      <TableHead><CompanyText text={"Categoria"} /></TableHead>
                      <TableHead><CompanyText text={"Forma Pagamento"} /></TableHead>
                      <TableHead className="text-right"><CompanyText text={"Valor"} /></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receitasOperacionaisPeriodo.map((lanc) => {
                      const categoria = categorias.find(c => c.id === lanc.categoriaId);
                      return (
                        <TableRow key={lanc.id}>
                          <TableCell>
                            {lanc.dataEmissao ? format(new Date(lanc.dataEmissao), "dd/MM/yyyy") : "-"}
                          </TableCell>
                          <TableCell className="font-medium">{lanc.descricao}</TableCell>
                          <TableCell>{categoria?.nome || "-"}</TableCell>
                          <TableCell>{lanc.formaPagamento || "-"}</TableCell>
                          <TableCell className="text-right font-semibold text-green-600">
                            {new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL'
                            }).format(lanc.valor)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>
          </DialogContent>
        </Dialog>

      </div>
    </AppLayout>
  );
}
