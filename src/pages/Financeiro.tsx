import { CompanyText, companyUiText } from "@/components/CompanyText";
import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TrendingUp, TrendingDown, DollarSign, Activity, Edit, Plus, ArrowDownLeft, ArrowUpRight, CalendarIcon, FileDown, ChevronDown, ChevronUp, X, ChevronsUpDown, Check, ArrowUp, ArrowDown, ArrowUpDown, ArrowRightLeft } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import { Checkbox } from "@/components/ui/checkbox";
import { useState, useEffect } from "react";
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useCategoriasFinanceiras } from "@/hooks/use-categorias-financeiras";
import { MultipleSelector, type Option } from "@/components/ui/multiple-selector";
import { useLancamentosFinanceiros } from "@/hooks/use-lancamentos-financeiros";
import { useClientes } from '@/hooks/use-clientes';
import { useFornecedores } from '@/hooks/use-fornecedores';
import { toast } from "sonner";
import { gerarDatasParcelamento } from "@/lib/lancamento-utils";
import { useNavigate } from 'react-router-dom';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { RefreshButton } from "@/components/RefreshButton";
import { BankSyncPanel } from "@/components/bank-sync/BankSyncPanel";
import { supportsBankSync } from "@/lib/company-features";
import { useEmpresa } from "@/contexts/EmpresaContext";

export default function Financeiro() {
  const navigate = useNavigate();
  const { empresaAtual } = useEmpresa();
  const bankSync = supportsBankSync(empresaAtual?.nome);
  const { getCategoriasForSelect } = useCategoriasFinanceiras();
  const { lancamentos, loading: loadingLancamentos, adicionarLancamento, refetch: refetchLancamentos } = useLancamentosFinanceiros();
  const { clientes } = useClientes();
  const { fornecedores: fornecedoresData } = useFornecedores();
  
  // Estados para filtros de data e período
  const [dataInicial, setDataInicial] = useState("");
  const [dataFinal, setDataFinal] = useState("");
  const [periodoSelecionado, setPeriodoSelecionado] = useState("");
  const [contaBancariaFiltro, setContaBancariaFiltro] = useState("todas");
  const [isSubmittingLancamento, setIsSubmittingLancamento] = useState(false);
  const [movimentacoesFiltradas, setMovimentacoesFiltradas] = useState<any[]>([]);

  // Estados para ordenação de colunas
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);

  // Estados para valores dinâmicos dos cards financeiros
  const [valoresFinanceiros, setValoresFinanceiros] = useState({
    aReceber: 142500,
    aPagar: 98700,
    titulosAberto: 25,
    contasVencer: 18
  });

  // Dados mensais para cada indicador
  const [monthlyData] = useState([
    { mes: 'Jan', faturamento: 75000, margemContribuicao: 32000, lucroLiquido: 4200, despesasTotais: 28500 },
    { mes: 'Fev', faturamento: 68000, margemContribuicao: 29800, lucroLiquido: 3800, despesasTotais: 26200 },
    { mes: 'Mar', faturamento: 82000, margemContribuicao: 35600, lucroLiquido: 4900, despesasTotais: 31100 },
    { mes: 'Abr', faturamento: 79000, margemContribuicao: 34200, lucroLiquido: 4600, despesasTotais: 29600 },
    { mes: 'Mai', faturamento: 85000, margemContribuicao: 37250, lucroLiquido: 5200, despesasTotais: 32050 },
    { mes: 'Jun', faturamento: 92000, margemContribuicao: 40500, lucroLiquido: 5800, despesasTotais: 34700 },
    { mes: 'Jul', faturamento: 88000, margemContribuicao: 38700, lucroLiquido: 5400, despesasTotais: 33300 },
    { mes: 'Ago', faturamento: 95000, margemContribuicao: 42000, lucroLiquido: 6200, despesasTotais: 35800 },
    { mes: 'Set', faturamento: 91000, margemContribuicao: 39800, lucroLiquido: 5700, despesasTotais: 34100 },
    { mes: 'Out', faturamento: 87000, margemContribuicao: 38100, lucroLiquido: 5300, despesasTotais: 32800 },
    { mes: 'Nov', faturamento: 93000, margemContribuicao: 41000, lucroLiquido: 5900, despesasTotais: 35100 },
    { mes: 'Dez', faturamento: 98000, margemContribuicao: 43500, lucroLiquido: 6500, despesasTotais: 37000 }
  ]);

  // Dados de geração de caixa por mês
  const [cashFlowData] = useState([
    { mes: 'Jan', operacional: 3800, investimento: -4500, financiamento: 2200, geracaoTotal: 1500 },
    { mes: 'Fev', operacional: 3400, investimento: -1200, financiamento: 800, geracaoTotal: 3000 },
    { mes: 'Mar', operacional: 4500, investimento: -6200, financiamento: 3500, geracaoTotal: 1800 },
    { mes: 'Abr', operacional: 4100, investimento: -2800, financiamento: 1500, geracaoTotal: 2800 },
    { mes: 'Mai', operacional: 4600, investimento: -3200, financiamento: 2100, geracaoTotal: 3500 },
    { mes: 'Jun', operacional: 5200, investimento: -8500, financiamento: 5800, geracaoTotal: 2500 },
    { mes: 'Jul', operacional: 4800, investimento: -1800, financiamento: 1200, geracaoTotal: 4200 },
    { mes: 'Ago', operacional: 5500, investimento: -9200, financiamento: 8650, geracaoTotal: 4950 },
    { mes: 'Set', operacional: 5100, investimento: -2500, financiamento: 900, geracaoTotal: 3500 },
    { mes: 'Out', operacional: 4700, investimento: -3800, financiamento: 1800, geracaoTotal: 2700 },
    { mes: 'Nov', operacional: 5300, investimento: -4200, financiamento: 2800, geracaoTotal: 3900 },
    { mes: 'Dez', operacional: 5800, investimento: -6500, financiamento: 4200, geracaoTotal: 3500 }
  ]);

  // Estado para controlar quais dados mostrar no gráfico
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

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingMonth, setEditingMonth] = useState('');
  const [editValues, setEditValues] = useState({
    faturamento: 0,
    margemContribuicao: 0,
    lucroLiquido: 0,
    despesasTotais: 0
  });

  // Estados para o extrato bancário
  const [isLancamentoDialogOpen, setIsLancamentoDialogOpen] = useState(false);
  const [contaSelecionada, setContaSelecionada] = useState('todas');
  const [lancamentoForm, setLancamentoForm] = useState({
    tipo: 'entrada',
    valor: '',
    descricao: '',
    categoria: '',
    conta: 'conta_corrente',
    contaDestino: '',
      fornecedor: '',
    paga: false,
    dataEmissao: new Date(), // Data de hoje por padrão
    dataPagamento: new Date(),
    dataRealizada: new Date(),
    dataEsperada: new Date(),
    formaPagamento: 'a_vista' as 'a_vista' | 'parcelado' | 'recorrente',
    numeroParcelas: 2,
    frequenciaRepeticao: 'mensal' as 'semanal' | 'quinzenal' | 'mensal' | 'anual',
    mesesRecorrencia: 12,
  });

  // Estado para datas customizadas das parcelas
  const [datasParcelasCustom, setDatasParcelasCustom] = useState<Date[]>([]);

  // Recalcula datas quando mudar parcelas ou frequência
  useEffect(() => {
    if (lancamentoForm.formaPagamento === 'parcelado' && lancamentoForm.numeroParcelas > 0) {
      const novasDatas = gerarDatasParcelamento(
        lancamentoForm.dataEsperada,
        lancamentoForm.numeroParcelas,
        lancamentoForm.frequenciaRepeticao
      );
      setDatasParcelasCustom(novasDatas);
    }
  }, [lancamentoForm.numeroParcelas, lancamentoForm.frequenciaRepeticao, lancamentoForm.dataEsperada, lancamentoForm.formaPagamento]);

  // Fechar popovers imediatamente ao mudar para transferência
  useEffect(() => {
    if (lancamentoForm.tipo === 'transferencia') {
      setOpenCategoriaCombobox(false);
      setOpenFornecedorCombobox(false);
    }
  }, [lancamentoForm.tipo]);

  // Estados para os filtros do extrato
  const [filtrosExtrato, setFiltrosExtrato] = useState({
    dataInicio: null as Date | null,
    dataFim: null as Date | null,
    valorMinimo: '',
    valorMaximo: '',
    conta: 'todas',
    categoria: 'todas',
    descricao: '',
    tipo: 'todos',
    status: 'todos',
    fornecedor: [] as string[]
  });

  // Estados para os filtros do DRE
  const [filtrosDRE, setFiltrosDRE] = useState({
    ano: '2024',
    mes: '08'
  });

  // Estado para controlar visibilidade das colunas do extrato
  const extratoColumnOptions: Option[] = [
    { value: 'tipo', label: 'Tipo' },
    { value: 'descricao', label: 'Descrição' },
    { value: 'categoria', label: 'Categoria' },
    { value: 'conta', label: 'Conta' },
    { value: 'valor', label: 'Valor' },
    { value: 'dataEsperada', label: 'Data Esperada' },
    { value: 'dataRealizada', label: 'Data Realizada' },
    { value: 'status', label: 'Status' },
    { value: 'fornecedor', label: 'Fornecedor' },
  ];

  const [selectedExtratoColumns, setSelectedExtratoColumns] = useState<Option[]>([
    { value: 'tipo', label: 'Tipo' },
    { value: 'descricao', label: 'Descrição' },
    { value: 'categoria', label: 'Categoria' },
    { value: 'conta', label: 'Conta' },
    { value: 'valor', label: 'Valor' },
    { value: 'dataEsperada', label: 'Data Esperada' },
    { value: 'dataRealizada', label: 'Data Realizada' },
    { value: 'status', label: 'Status' },
    { value: 'fornecedor', label: 'Fornecedor' },
  ]);

  // Dashboard period filter state
  const [dashboardPeriodType, setDashboardPeriodType] = useState<'mes' | 'trimestre' | 'ano'>('mes');
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [selectedQuarter, setSelectedQuarter] = useState<string>('Q1');
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());

  // Estados para collapse das seções
  const [colunasVisiveisExpanded, setColunasVisiveisExpanded] = useState(true);
  const [filtrosExpanded, setFiltrosExpanded] = useState(true);
  const [openCategoriaCombobox, setOpenCategoriaCombobox] = useState(false);
  const [openFornecedorCombobox, setOpenFornecedorCombobox] = useState(false);

  const colunasVisiveis = {
    tipo: selectedExtratoColumns.some(col => col.value === 'tipo'),
    descricao: selectedExtratoColumns.some(col => col.value === 'descricao'),
    categoria: selectedExtratoColumns.some(col => col.value === 'categoria'),
    conta: selectedExtratoColumns.some(col => col.value === 'conta'),
    valor: selectedExtratoColumns.some(col => col.value === 'valor'),
    dataEsperada: selectedExtratoColumns.some(col => col.value === 'dataEsperada'),
    dataRealizada: selectedExtratoColumns.some(col => col.value === 'dataRealizada'),
    status: selectedExtratoColumns.some(col => col.value === 'status'),
    fornecedor: selectedExtratoColumns.some(col => col.value === 'fornecedor'),
  };

  // Combinar clientes e fornecedores em uma lista
  const fornecedoresClientes = [
    ...clientes.map(c => ({ id: c.id, nome: c.nome, tipo: 'cliente' as const, cnpj_cpf: c.cnpj_cpf })),
    ...fornecedoresData.map(f => ({ id: f.id, nome: f.nome, tipo: 'fornecedor' as const, cnpj_cpf: f.cnpj_cpf }))
  ];

  const contasBancarias = [
    { id: 'conta_corrente', nome: 'Conta Corrente - Banco do Brasil', saldo: 25800.00 },
    { id: 'conta_poupanca', nome: 'Poupança - Banco do Brasil', saldo: 15300.00 },
    { id: 'conta_itau', nome: 'Conta Corrente - Itaú', saldo: 8950.00 },
    { id: 'conta_caixa', nome: 'Conta Corrente - Caixa', saldo: 12400.00 }
  ];

  // Dados do extrato do mês atual (com conta bancária)
  const extratoMesAtual = [
    // Entradas do mês
    { id: 1, data: '2024-08-01', tipo: 'entrada', descricao: 'Recebimento à vista', categoria: 'Vendas', valor: 15000.00, conta: 'conta_corrente' },
    { id: 2, data: '2024-08-03', tipo: 'entrada', descricao: 'Transferência PIX', categoria: 'Vendas', valor: 8500.00, conta: 'conta_itau' },
    { id: 3, data: '2024-08-05', tipo: 'entrada', descricao: 'Depósito cartão', categoria: 'Vendas', valor: 12300.00, conta: 'conta_corrente' },
    { id: 4, data: '2024-08-08', tipo: 'entrada', descricao: 'Recebimento duplicata', categoria: 'Vendas', valor: 9800.00, conta: 'conta_poupanca' },
    { id: 5, data: '2024-08-12', tipo: 'entrada', descricao: 'Venda à vista', categoria: 'Vendas', valor: 6700.00, conta: 'conta_caixa' },
    { id: 6, data: '2024-08-15', tipo: 'entrada', descricao: 'Recebimento PIX', categoria: 'Vendas', valor: 4200.00, conta: 'conta_corrente' },
    { id: 7, data: '2024-08-18', tipo: 'entrada', descricao: 'Depósito em dinheiro', categoria: 'Vendas', valor: 3500.00, conta: 'conta_itau' },
    { id: 8, data: '2024-08-22', tipo: 'entrada', descricao: 'Recebimento cartão', categoria: 'Vendas', valor: 7800.00, conta: 'conta_corrente' },
    { id: 9, data: '2024-08-25', tipo: 'entrada', descricao: 'Transferência cliente', categoria: 'Vendas', valor: 5400.00, conta: 'conta_poupanca' },
    { id: 10, data: '2024-08-28', tipo: 'entrada', descricao: 'Venda equipamento', categoria: 'Vendas', valor: 11200.00, conta: 'conta_caixa' },
    
    // Saídas do mês
    { id: 11, data: '2024-08-02', tipo: 'saida', descricao: 'Pagamento fornecedor', categoria: 'Compras', valor: 18500.00, conta: 'conta_corrente' },
    { id: 12, data: '2024-08-04', tipo: 'saida', descricao: 'Folha de pagamento', categoria: 'Folha de Pagamento', valor: 22000.00, conta: 'conta_corrente' },
    { id: 13, data: '2024-08-06', tipo: 'saida', descricao: 'Aluguel escritório', categoria: 'Despesas Operacionais', valor: 3800.00, conta: 'conta_itau' },
    { id: 14, data: '2024-08-09', tipo: 'saida', descricao: 'Combustível veículos', categoria: 'Despesas Operacionais', valor: 1200.00, conta: 'conta_caixa' },
    { id: 15, data: '2024-08-11', tipo: 'saida', descricao: 'Impostos federais', categoria: 'Impostos', valor: 8500.00, conta: 'conta_corrente' },
    { id: 16, data: '2024-08-14', tipo: 'saida', descricao: 'Energia elétrica', categoria: 'Despesas Operacionais', valor: 950.00, conta: 'conta_poupanca' },
    { id: 17, data: '2024-08-16', tipo: 'saida', descricao: 'Internet/telefone', categoria: 'Despesas Operacionais', valor: 480.00, conta: 'conta_itau' },
    { id: 18, data: '2024-08-19', tipo: 'saida', descricao: 'Manutenção equipamentos', categoria: 'Despesas Operacionais', valor: 2300.00, conta: 'conta_corrente' },
    { id: 19, data: '2024-08-21', tipo: 'saida', descricao: 'Material de escritório', categoria: 'Despesas Operacionais', valor: 650.00, conta: 'conta_caixa' },
    { id: 20, data: '2024-08-24', tipo: 'saida', descricao: 'Seguro veículos', categoria: 'Despesas Operacionais', valor: 1850.00, conta: 'conta_poupanca' },
    { id: 21, data: '2024-08-27', tipo: 'saida', descricao: 'Consultoria jurídica', categoria: 'Despesas Operacionais', valor: 2500.00, conta: 'conta_itau' },
    { id: 22, data: '2024-08-29', tipo: 'saida', descricao: 'Empréstimo parcela', categoria: 'Financeiro', valor: 4200.00, conta: 'conta_corrente' }
  ];

  // Função para calcular status de pagamento
  const getStatusPagamento = (dataEsperada: Date, dataRealizada: Date | null, pago: boolean) => {
    // Se tem data realizada válida ou está marcado como pago, considera como pago
    if (pago || (dataRealizada && dataRealizada instanceof Date && !isNaN(dataRealizada.getTime()))) {
      return 'pago';
    }
    
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    dataEsperada.setHours(0, 0, 0, 0);
    
    if (dataEsperada < hoje) return 'atrasado';
    return 'no_prazo';
  };

  // Dados do extrato do dia
  const [extratoData, setExtratoData] = useState([
    {
      id: 1,
      hora: '08:30',
      tipo: 'entrada',
      descricao: 'Recebimento à vista - Cliente João Silva',
      categoria: 'Vendas',
      valor: 2500.00,
      conta: 'conta_corrente',
      dataEsperada: new Date(2024, 7, 29),
      dataRealizada: new Date(2024, 7, 29),
      pago: true,
      fornecedor: 'cliente_joao'
    },
    {
      id: 2,
      hora: '09:15',
      tipo: 'entrada',
      descricao: 'Transferência PIX - Cliente Maria Santos',
      categoria: 'Vendas',
      valor: 1850.00,
      conta: 'conta_itau',
      dataEsperada: new Date(2024, 7, 30),
      dataRealizada: null,
      pago: false,
      fornecedor: 'cliente_maria'
    },
    {
      id: 3,
      hora: '10:45',
      tipo: 'saida',
      descricao: 'Pagamento fornecedor - Peças hidráulicas',
      categoria: 'Compras',
      valor: 3200.00,
      conta: 'conta_corrente',
      dataEsperada: new Date(2024, 7, 25),
      dataRealizada: null,
      pago: false,
      fornecedor: 'fornecedor_hidraulica'
    },
    {
      id: 4,
      hora: '11:30',
      tipo: 'entrada',
      descricao: 'Recebimento cartão - Cliente Pedro Costa',
      categoria: 'Vendas',
      valor: 980.00,
      conta: 'conta_caixa',
      dataEsperada: new Date(2024, 7, 29),
      dataRealizada: new Date(2024, 7, 29),
      pago: true,
      fornecedor: 'cliente_pedro'
    },
    {
      id: 5,
      hora: '14:20',
      tipo: 'saida',
      descricao: 'Pagamento de combustível',
      categoria: 'Despesas Operacionais',
      valor: 150.00,
      conta: 'conta_poupanca',
      dataEsperada: new Date(2024, 8, 5),
      dataRealizada: null,
      pago: false,
      fornecedor: 'posto_combustivel'
    },
    {
      id: 6,
      hora: '15:10',
      tipo: 'entrada',
      descricao: 'Depósito em dinheiro',
      categoria: 'Vendas',
      valor: 750.00,
      conta: 'conta_corrente',
      dataEsperada: new Date(2024, 7, 29),
      dataRealizada: new Date(2024, 7, 29),
      pago: true,
      fornecedor: 'cliente_joao'
    },
    {
      id: 7,
      hora: '16:45',
      tipo: 'saida',
      descricao: 'Pagamento funcionário - Adiantamento',
      categoria: 'Folha de Pagamento',
      valor: 500.00,
      conta: 'conta_itau',
      dataEsperada: new Date(2024, 7, 27),
      dataRealizada: null,
      pago: false,
      fornecedor: 'funcionario'
    }
  ]);

  // Dashboard data
  const dashboardCards = [
    {
      title: "Faturamento Total",
      value: "$ 85.000,00",
      change: "+12.3%",
      changeValue: 12.3,
      icon: DollarSign
    },
    {
      title: "Margem de Contribuição",
      value: "43,8%",
      change: "-2.1%",
      changeValue: -2.1,
      icon: Activity
    },
    {
      title: "Lucro Líquido",
      value: "$ 5.200,00",
      change: "+8.5%",
      changeValue: 8.5,
      icon: TrendingUp
    }
  ];

  // DRE data
  const dreData = [
    { conta: "Receita Bruta", valor: 85000, tipo: "receita" },
    { conta: "(-) Impostos sobre Vendas", valor: -12750, tipo: "deducao" },
    { conta: "Receita Líquida", valor: 72250, tipo: "subtotal" },
    { conta: "(-) CMV - Custo dos Materiais Vendidos", valor: -35000, tipo: "custo" },
    { conta: "Lucro Bruto", valor: 37250, tipo: "subtotal" },
    { conta: "(-) Despesas Operacionais", valor: -18500, tipo: "despesa" },
    { conta: "(-) Despesas Administrativas", valor: -8200, tipo: "despesa" },
    { conta: "(-) Despesas Comerciais", valor: -3500, tipo: "despesa" },
    { conta: "EBITDA", valor: 7050, tipo: "resultado" },
    { conta: "(-) Depreciação", valor: -1200, tipo: "deducao" },
    { conta: "EBIT", valor: 5850, tipo: "resultado" },
    { conta: "(-) Despesas Financeiras", valor: -850, tipo: "despesa" },
    { conta: "(+) Receitas Financeiras", valor: 200, tipo: "receita" },
    { conta: "Lucro Líquido", valor: 5200, tipo: "final" },
  ];

  // DFC data - Nova estrutura
  const receitasOperacionais = [
    { item: "Vendas de Produtos", valor: 65000 },
    { item: "Prestação de Serviços", valor: 20000 },
    { item: "Total Receitas Operacionais", valor: 85000, isTotal: true }
  ];

  const despesasOperacionais = [
    { item: "Custo dos Materiais Vendidos", valor: -35000 },
    { item: "Comissões sobre Vendas", valor: -4200 },
    { item: "Total Despesas Operacionais", valor: -39200, isTotal: true }
  ];

  const margemContribuicao = 85000 + (-39200); // 45800

  const despesasFixas = [
    { item: "Salários e Encargos", valor: -22000 },
    { item: "Aluguel", valor: -3800 },
    { item: "Energia Elétrica", valor: -950 },
    { item: "Telecomunicações", valor: -480 },
    { item: "Outras Despesas Fixas", valor: -2500 },
    { item: "Total Despesas Fixas", valor: -29730, isTotal: true }
  ];

  const lucroOperacional = margemContribuicao + (-29730); // 16070

  const investimentos = [
    { item: "Compra de Equipamentos", valor: -8500 },
    { item: "Aquisição de Software", valor: -2200 },
    { item: "Total Investimentos", valor: -10700, isTotal: true }
  ];

  const jurosAmortizacao = [
    { item: "Juros de Empréstimos", valor: -850 },
    { item: "Amortização de Capital", valor: -3500 },
    { item: "Total Juros e Amortização", valor: -4350, isTotal: true }
  ];

  const lucroLiquido = lucroOperacional + (-10700) + (-4350); // 1020

  const receitasNaoOperacionais = [
    { item: "Receitas Financeiras", valor: 200 },
    { item: "Outras Receitas", valor: 150 },
    { item: "Total Receitas Não Operacionais", valor: 350, isTotal: true }
  ];

  const despesasNaoOperacionais = [
    { item: "Multas e Penalidades", valor: -80 },
    { item: "Perdas Diversas", valor: -120 },
    { item: "Total Despesas Não Operacionais", valor: -200, isTotal: true }
  ];

  const resultadoLiquido = lucroLiquido + 350 + (-200); // 1170

  // Funções de exportação do DFC
  const exportarDFCParaPDF = () => {
    const doc = new jsPDF();
    
    doc.setFontSize(16);
    doc.text('Demonstração Detalhada do Fluxo de Caixa', 14, 15);
    
    doc.setFontSize(10);
    let yPos = 30;
    const lineHeight = 7;
    
    // Helper para adicionar linha
    const addLine = (conta: string, valor: number, percentual: number, isBold = false) => {
      if (yPos > 280) {
        doc.addPage();
        yPos = 20;
      }
      
      if (isBold) {
        doc.setFont('helvetica', 'bold');
      }
      
      doc.text(conta, 14, yPos);
      doc.text(formatCurrency(valor), 120, yPos);
      doc.text(`${percentual.toFixed(1)}%`, 180, yPos);
      
      if (isBold) {
        doc.setFont('helvetica', 'normal');
      }
      
      yPos += lineHeight;
    };
    
    // Cabeçalhos
    doc.setFont('helvetica', 'bold');
    doc.text('Conta', 14, yPos);
    doc.text('Valor', 120, yPos);
    doc.text('% da Receita', 180, yPos);
    doc.setFont('helvetica', 'normal');
    yPos += lineHeight + 2;
    
    // Receitas Operacionais
    receitasOperacionais.forEach(item => {
      addLine(item.item, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    
    // Despesas Operacionais
    despesasOperacionais.forEach(item => {
      addLine(`(-) ${item.item}`, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    addLine('Margem de Contribuição', margemContribuicao, (margemContribuicao / 85000) * 100, true);
    yPos += 3;
    
    // Despesas Fixas
    despesasFixas.forEach(item => {
      addLine(`(-) ${item.item}`, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    addLine('Lucro Operacional', lucroOperacional, (lucroOperacional / 85000) * 100, true);
    yPos += 3;
    
    // Investimentos
    investimentos.forEach(item => {
      addLine(`(-) ${item.item}`, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    
    // Juros e Amortização
    jurosAmortizacao.forEach(item => {
      addLine(`(-) ${item.item}`, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    addLine('Lucro Líquido', lucroLiquido, (lucroLiquido / 85000) * 100, true);
    yPos += 3;
    
    // Receitas Não Operacionais
    receitasNaoOperacionais.forEach(item => {
      addLine(`(+) ${item.item}`, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    
    // Despesas Não Operacionais
    despesasNaoOperacionais.forEach(item => {
      addLine(`(-) ${item.item}`, item.valor, (item.valor / 85000) * 100, item.isTotal);
    });
    
    yPos += 3;
    addLine('Resultado Líquido', resultadoLiquido, (resultadoLiquido / 85000) * 100, true);
    
    doc.save('dfc-detalhado.pdf');
  };

  const exportarDFCParaExcel = () => {
    const dadosDFC = [];
    
    // Cabeçalho
    dadosDFC.push(['Conta', 'Valor', '% da Receita']);
    
    // Receitas Operacionais
    receitasOperacionais.forEach(item => {
      dadosDFC.push([item.item, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    
    // Despesas Operacionais
    despesasOperacionais.forEach(item => {
      dadosDFC.push([`(-) ${item.item}`, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    dadosDFC.push(['Margem de Contribuição', margemContribuicao, `${((margemContribuicao / 85000) * 100).toFixed(1)}%`]);
    dadosDFC.push([]);
    
    // Despesas Fixas
    despesasFixas.forEach(item => {
      dadosDFC.push([`(-) ${item.item}`, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    dadosDFC.push(['Lucro Operacional', lucroOperacional, `${((lucroOperacional / 85000) * 100).toFixed(1)}%`]);
    dadosDFC.push([]);
    
    // Investimentos
    investimentos.forEach(item => {
      dadosDFC.push([`(-) ${item.item}`, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    
    // Juros e Amortização
    jurosAmortizacao.forEach(item => {
      dadosDFC.push([`(-) ${item.item}`, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    dadosDFC.push(['Lucro Líquido', lucroLiquido, `${((lucroLiquido / 85000) * 100).toFixed(1)}%`]);
    dadosDFC.push([]);
    
    // Receitas Não Operacionais
    receitasNaoOperacionais.forEach(item => {
      dadosDFC.push([`(+) ${item.item}`, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    
    // Despesas Não Operacionais
    despesasNaoOperacionais.forEach(item => {
      dadosDFC.push([`(-) ${item.item}`, item.valor, `${((item.valor / 85000) * 100).toFixed(1)}%`]);
    });
    
    dadosDFC.push([]);
    dadosDFC.push(['Resultado Líquido', resultadoLiquido, `${((resultadoLiquido / 85000) * 100).toFixed(1)}%`]);
    
    const ws = XLSX.utils.aoa_to_sheet(dadosDFC);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DFC Detalhado');
    
    // Ajustar largura das colunas
    ws['!cols'] = [
      { wch: 40 },  // Conta
      { wch: 15 },  // Valor
      { wch: 15 }   // % da Receita
    ];
    
    XLSX.writeFile(wb, 'dfc-detalhado.xlsx');
  };

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { 
      style: 'currency', 
      currency: 'BRL' 
    });
  };

  // Funções de ordenação
  const handleSort = (column: string) => {
    if (sortColumn === column) {
      // Mesma coluna: ciclar através dos estados
      if (sortDirection === null) {
        setSortDirection('asc');
      } else if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortDirection(null);
        setSortColumn(null);
      }
    } else {
      // Nova coluna: começar com ascendente
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const sortData = (data: any[]) => {
    if (!sortColumn || !sortDirection) return data;

    return [...data].sort((a, b) => {
      let aVal = a[sortColumn];
      let bVal = b[sortColumn];

      // Tratamento especial para diferentes tipos
      if (sortColumn === 'valor') {
        aVal = parseFloat(aVal) || 0;
        bVal = parseFloat(bVal) || 0;
      } else if (sortColumn === 'dataEsperada' || sortColumn === 'dataRealizada') {
        aVal = aVal ? new Date(aVal).getTime() : 0;
        bVal = bVal ? new Date(bVal).getTime() : 0;
      } else if (sortColumn === 'status') {
        // Status tem ordem: pago < pendente < atrasado
        const getStatusValue = (item: any) => {
          const status = getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago);
          const statusOrder: Record<string, number> = { 'pago': 1, 'pendente': 2, 'atrasado': 3 };
          return statusOrder[status] || 999;
        };
        aVal = getStatusValue(a);
        bVal = getStatusValue(b);
      } else if (sortColumn === 'tipo') {
        const tipoOrder = { entrada: 1, saida: 2, transferencia: 3 };
        aVal = tipoOrder[a.tipo as keyof typeof tipoOrder] || 4;
        bVal = tipoOrder[b.tipo as keyof typeof tipoOrder] || 4;
      } else if (sortColumn === 'categoria') {
        const getCategoriaLabel = (item: any) => {
          const categoriaInfo = getCategoriasForSelect().find(c => c.value === item.categoriaId);
          return categoriaInfo?.label || 'Sem categoria';
        };
        aVal = getCategoriaLabel(a).toLowerCase();
        bVal = getCategoriaLabel(b).toLowerCase();
      } else if (sortColumn === 'conta') {
        const getContaNome = (item: any) => {
          return contasBancarias.find(c => c.id === item.contaBancaria)?.nome.split(' - ')[1] || 'N/A';
        };
        aVal = getContaNome(a).toLowerCase();
        bVal = getContaNome(b).toLowerCase();
      } else if (sortColumn === 'fornecedor') {
        const getFornecedorNome = (item: any) => {
          return fornecedoresClientes.find(f => f.id === item.fornecedorCliente)?.nome || 'N/A';
        };
        aVal = getFornecedorNome(a).toLowerCase();
        bVal = getFornecedorNome(b).toLowerCase();
      } else {
        // String - case insensitive
        aVal = String(aVal || '').toLowerCase();
        bVal = String(bVal || '').toLowerCase();
      }

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  };

  // Componente de cabeçalho ordenável
  const SortableTableHead = ({ 
    column, 
    children, 
    className = "" 
  }: { 
    column: string; 
    children: React.ReactNode; 
    className?: string;
  }) => {
    const isActive = sortColumn === column;
    
    return (
      <TableHead className={className}>
        <button
          onClick={() => handleSort(column)}
          className="flex items-center gap-1 hover:text-foreground transition-colors w-full"
        >
          {children}
          <div className="flex flex-col">
            {isActive && sortDirection === 'asc' && (
              <ArrowUp className="h-3 w-3" />
            )}
            {isActive && sortDirection === 'desc' && (
              <ArrowDown className="h-3 w-3" />
            )}
            {(!isActive || sortDirection === null) && (
              <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
            )}
          </div>
        </button>
      </TableHead>
    );
  };

  const getDreRowStyle = (tipo: string) => {
    switch (tipo) {
      case 'subtotal':
      case 'resultado':
        return "font-semibold bg-muted/50";
      case 'final':
        return "font-bold bg-primary/10 text-primary";
      default:
        return "";
    }
  };

  const getDreValueStyle = (value: number, tipo: string) => {
    if (tipo === 'final') return "text-primary font-bold";
    if (value < 0) return "text-destructive";
    if (tipo === 'receita') return "text-green-600";
    return "";
  };

  const getDfcValueStyle = (value: number, isTotal = false) => {
    if (isTotal) return value >= 0 ? "text-green-600 font-bold" : "text-destructive font-bold";
    return value >= 0 ? "text-green-600" : "text-destructive";
  };

  const FluxoTable = ({ data, title }: { data: any[], title: string }) => (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableBody>
            {data.map((item, index) => (
              <TableRow 
                key={index} 
                className={item.isTotal ? "border-t-2 bg-muted/50" : ""}
              >
                <TableCell className={item.isTotal ? "font-semibold" : ""}>
                  {item.item}
                </TableCell>
                <TableCell 
                  className={`text-right ${getDfcValueStyle(item.valor, item.isTotal)}`}
                >
                  {formatCurrency(item.valor)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );


  const handleEditMonth = (mes: string) => {
    const monthData = monthlyData.find(m => m.mes === mes);
    if (monthData) {
      setEditingMonth(mes);
      setEditValues({
        faturamento: monthData.faturamento,
        margemContribuicao: monthData.margemContribuicao,
        lucroLiquido: monthData.lucroLiquido,
        despesasTotais: monthData.despesasTotais
      });
      setIsEditDialogOpen(true);
    }
  };

  const colors = {
    faturamento: 'hsl(var(--primary))',
    margemContribuicao: 'hsl(var(--accent))',
    lucroLiquido: '#10b981',
    despesasTotais: 'hsl(var(--destructive))'
  };

  const variacaoCaixa = 4200 + (-9200) + 8650; // = 3650
  const saldoInicial = 12500;
  const saldoFinal = saldoInicial + variacaoCaixa;

  // Cálculos do mês atual
  const entradasMesAtual = extratoMesAtual
    .filter(item => item.tipo === 'entrada')
    .reduce((acc, item) => acc + item.valor, 0);
  
  const saidasMesAtual = extratoMesAtual
    .filter(item => item.tipo === 'saida')
    .reduce((acc, item) => acc + item.valor, 0);

  // Saldo total de todas as contas
  const saldoTotal = contasBancarias.reduce((acc, conta) => acc + conta.saldo, 0);

  // Saldo da conta selecionada
  const contaAtual = contasBancarias.find(conta => conta.id === contaSelecionada);
  const saldoContaSelecionada = contaAtual ? contaAtual.saldo : saldoTotal;

  // Dados de exemplo para movimentações
  const movimentacoesExemplo = [
    {
      id: 1,
      data: '2024-01-15',
      descricao: 'Recebimento Cliente João Silva',
      tipo: 'receita',
      categoria: 'Vendas',
      valor: 2500.00,
      status: 'pago'
    },
    {
      id: 2,
      data: '2024-01-16',
      descricao: 'Pagamento Fornecedor ABC',
      tipo: 'despesa',
      categoria: 'Compras',
      valor: 1800.00,
      status: 'pago'
    },
    {
      id: 3,
      data: '2024-01-20',
      descricao: 'Recebimento Cliente Maria Santos',
      tipo: 'receita',
      categoria: 'Vendas',
      valor: 3200.00,
      status: 'pendente'
    },
    {
      id: 4,
      data: '2024-01-25',
      descricao: 'Pagamento Combustível',
      tipo: 'despesa',
      categoria: 'Despesas Operacionais',
      valor: 450.00,
      status: 'vencido'
    },
    {
      id: 5,
      data: '2024-02-01',
      descricao: 'Recebimento PIX Cliente Pedro',
      tipo: 'receita',
      categoria: 'Vendas',
      valor: 1750.00,
      status: 'pago'
    },
    {
      id: 6,
      data: '2024-02-05',
      descricao: 'Pagamento Energia Elétrica',
      tipo: 'despesa',
      categoria: 'Despesas Fixas',
      valor: 680.00,
      status: 'pendente'
    }
  ];

  // Função para buscar movimentações baseado nos filtros
  const handleBuscarMovimentacoes = () => {
    if (!periodoSelecionado && !dataInicial && !dataFinal) {
      setMovimentacoesFiltradas([]);
      return;
    }

    let dataInicio = new Date();
    let dataFim = new Date();

    if (periodoSelecionado) {
      const hoje = new Date();
      switch (periodoSelecionado) {
        case '1dia':
          dataInicio = hoje;
          dataFim = hoje;
          break;
        case '1semana':
          dataInicio = new Date(hoje.getTime() - 7 * 24 * 60 * 60 * 1000);
          dataFim = hoje;
          break;
        case '15dias':
          dataInicio = new Date(hoje.getTime() - 15 * 24 * 60 * 60 * 1000);
          dataFim = hoje;
          break;
        case '1mes':
          dataInicio = new Date(hoje.getTime() - 30 * 24 * 60 * 60 * 1000);
          dataFim = hoje;
          break;
        case '1ano':
          dataInicio = new Date(hoje.getTime() - 365 * 24 * 60 * 60 * 1000);
          dataFim = hoje;
          break;
      }
    } else if (dataInicial && dataFinal) {
      dataInicio = new Date(dataInicial);
      dataFim = new Date(dataFinal);
    }

    // Simular filtro e atualizar valores dos cards baseado na conta bancária selecionada
    let novoAReceber = 142500;
    let novoAPagar = 98700;
    let novoTitulosAberto = 25;
    let novoContasVencer = 18;

    // Aplicar filtro por conta bancária
    if (contaBancariaFiltro !== 'todas') {
      // Simular redução de valores baseado na conta específica
      const fatorReducao = 0.6; // 60% dos valores quando filtrado por conta específica
      novoAReceber = Math.round(novoAReceber * fatorReducao);
      novoAPagar = Math.round(novoAPagar * fatorReducao);
      novoTitulosAberto = Math.round(novoTitulosAberto * fatorReducao);
      novoContasVencer = Math.round(novoContasVencer * fatorReducao);
    }

    // Atualizar os valores dos cards
    setValoresFinanceiros({
      aReceber: novoAReceber,
      aPagar: novoAPagar,
      titulosAberto: novoTitulosAberto,
      contasVencer: novoContasVencer
    });

    // Simular filtro (retorna todas as movimentações de exemplo quando um período é selecionado)
    if (periodoSelecionado) {
      setMovimentacoesFiltradas(movimentacoesExemplo);
    } else {
      setMovimentacoesFiltradas([]);
    }
  };

  // Função para aplicar filtros
  const aplicarFiltros = () => {
    // Filtros já são aplicados automaticamente através do estado
  };

  // Função para limpar filtros
  const limparFiltros = () => {
    setFiltrosExtrato({
      dataInicio: null,
      dataFim: null,
      valorMinimo: '',
      valorMaximo: '',
      conta: 'todas',
      categoria: 'todas',
      descricao: '',
      tipo: 'todos',
      status: 'todos',
      fornecedor: []
    });
  };

  // Dados do extrato filtrados - filtra lançamentos reais do banco de dados
  const extratoFiltrado = lancamentos.filter(item => {
    // IMPORTANTE: Excluir lançamentos PAI de parcelamento (numeroParcelas > 1 e sem lancamentoPaiId)
    if (!item.lancamentoPaiId && item.numeroParcelas && item.numeroParcelas > 1) {
      return false;
    }

    // Filtro por tipo
    if (filtrosExtrato.tipo !== 'todos' && item.tipo !== filtrosExtrato.tipo) {
      return false;
    }

    // Filtro por conta
    if (filtrosExtrato.conta !== 'todas' && item.contaBancaria !== filtrosExtrato.conta) {
      return false;
    }

    // Filtro por categoria
    if (filtrosExtrato.categoria !== 'todas' && item.categoriaId !== filtrosExtrato.categoria) {
      return false;
    }

    // Filtro por fornecedor
    if (filtrosExtrato.fornecedor.length > 0 && !filtrosExtrato.fornecedor.includes(item.fornecedorCliente || '')) {
      return false;
    }

    // Filtro por descrição
    if (filtrosExtrato.descricao && !item.descricao.toLowerCase().includes(filtrosExtrato.descricao.toLowerCase())) {
      return false;
    }

    // Filtro por valor mínimo
    if (filtrosExtrato.valorMinimo && item.valor < parseFloat(filtrosExtrato.valorMinimo)) {
      return false;
    }

    // Filtro por valor máximo
    if (filtrosExtrato.valorMaximo && item.valor > parseFloat(filtrosExtrato.valorMaximo)) {
      return false;
    }

    // Filtro por status
    if (filtrosExtrato.status !== 'todos') {
      const status = getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago);
      if (status !== filtrosExtrato.status) {
        return false;
      }
    }

    // Filtro por data início (baseado na data esperada)
    if (filtrosExtrato.dataInicio) {
      const dataInicioComparar = new Date(filtrosExtrato.dataInicio);
      dataInicioComparar.setHours(0, 0, 0, 0);
      const itemDate = new Date(item.dataEsperada);
      itemDate.setHours(0, 0, 0, 0);
      
      if (itemDate < dataInicioComparar) {
        return false;
      }
    }

    // Filtro por data fim (baseado na data esperada)
    if (filtrosExtrato.dataFim) {
      const dataFimComparar = new Date(filtrosExtrato.dataFim);
      dataFimComparar.setHours(23, 59, 59, 999);
      const itemDate = new Date(item.dataEsperada);
      itemDate.setHours(0, 0, 0, 0);
      
      if (itemDate > dataFimComparar) {
        return false;
      }
    }

    return true;
  });

  // Cálculos do extrato - usando dados filtrados
  const totalEntradas = extratoFiltrado
    .filter(item => item.tipo === 'entrada')
    .reduce((acc, item) => acc + item.valor, 0);
  
  const totalSaidas = extratoFiltrado
    .filter(item => item.tipo === 'saida')
    .reduce((acc, item) => acc + item.valor, 0);

  const saldoDia = totalEntradas - totalSaidas;

  const handleLancamento = async () => {
    if (isSubmittingLancamento) return;
    if (!lancamentoForm.valor || !lancamentoForm.descricao) {
      toast.error(companyUiText("Preencha todos os campos obrigatórios"));
      return;
    }

    // Validação obrigatória da conta bancária
    if (!lancamentoForm.conta) {
      toast.error(companyUiText("Selecione a conta bancária"));
      return;
    }

    // Validação específica para transferências
    if (lancamentoForm.tipo === 'transferencia') {
      if (!lancamentoForm.contaDestino) {
        toast.error(companyUiText("Selecione a conta de destino para transferência"));
        return;
      }
      if (lancamentoForm.conta === lancamentoForm.contaDestino) {
        toast.error(companyUiText("Conta de origem e destino devem ser diferentes"));
        return;
      }
    } else {
      // Só valida categoria se NÃO for transferência
      if (!lancamentoForm.categoria) {
        toast.error(companyUiText("Selecione uma categoria"));
        return;
      }
      
      // Só valida fornecedor se NÃO for transferência
      if (!lancamentoForm.fornecedor) {
        toast.error(companyUiText("Selecione um fornecedor/cliente"));
        return;
      }
    }

    setIsSubmittingLancamento(true);
    try {
    const valorTotal = parseFloat(lancamentoForm.valor);
    const dataBase = lancamentoForm.dataEsperada;

    // Lógica especial para transferências entre contas
    if (lancamentoForm.tipo === 'transferencia') {
      const contaOrigem = contasBancarias.find(c => c.id === lancamentoForm.conta);
      const contaDestinoObj = contasBancarias.find(c => c.id === lancamentoForm.contaDestino);
      
      const descricaoBase = lancamentoForm.descricao || 'Transferência entre contas';
      
      // Lançamento 1: SAÍDA da conta origem
      await adicionarLancamento({
        tipo: 'saida',
        descricao: `${descricaoBase} - Origem: ${contaOrigem?.nome} → Destino: ${contaDestinoObj?.nome}`,
        categoriaId: undefined,
        valor: valorTotal,
        contaBancaria: lancamentoForm.conta,
        contaDestino: lancamentoForm.contaDestino,
        dataEsperada: dataBase,
        dataRealizada: lancamentoForm.paga ? lancamentoForm.dataRealizada : null,
        dataEmissao: lancamentoForm.dataEmissao,
        pago: lancamentoForm.paga,
        fornecedorCliente: lancamentoForm.fornecedor,
        formaPagamento: 'a_vista',
      });
      
      // Lançamento 2: ENTRADA na conta destino
      await adicionarLancamento({
        tipo: 'entrada',
        descricao: `${descricaoBase} - Origem: ${contaOrigem?.nome} → Destino: ${contaDestinoObj?.nome}`,
        categoriaId: undefined,
        valor: valorTotal,
        contaBancaria: lancamentoForm.contaDestino,
        contaDestino: lancamentoForm.conta,
        dataEsperada: dataBase,
        dataRealizada: lancamentoForm.paga ? lancamentoForm.dataRealizada : null,
        dataEmissao: lancamentoForm.dataEmissao,
        pago: lancamentoForm.paga,
        fornecedorCliente: lancamentoForm.fornecedor,
        formaPagamento: 'a_vista',
      });
      
      toast.success(companyUiText("Transferência registrada com sucesso!"));
      setLancamentoForm({
        tipo: 'entrada',
        valor: '',
        descricao: '',
        categoria: '',
        conta: 'conta_corrente',
        contaDestino: '',
        fornecedor: '',
        paga: false,
        dataEmissao: new Date(),
        dataPagamento: new Date(),
        dataRealizada: new Date(),
        dataEsperada: new Date(),
        formaPagamento: 'a_vista',
        numeroParcelas: 2,
        frequenciaRepeticao: 'mensal',
        mesesRecorrencia: 12,
      });
      setDatasParcelasCustom([]);
      setIsLancamentoDialogOpen(false);
      return;
    }
    
    if (lancamentoForm.formaPagamento === 'a_vista') {
      // Lançamento único
      const resultado = await adicionarLancamento({
        tipo: lancamentoForm.tipo as 'entrada' | 'saida',
        descricao: lancamentoForm.descricao,
        categoriaId: lancamentoForm.categoria,
        valor: valorTotal,
        contaBancaria: lancamentoForm.conta,
        fornecedorCliente: lancamentoForm.fornecedor,
        dataEsperada: dataBase,
        dataRealizada: lancamentoForm.paga ? lancamentoForm.dataRealizada : null,
        dataEmissao: lancamentoForm.dataEmissao,
        pago: lancamentoForm.paga,
        formaPagamento: 'a_vista',
      });
      
      if (resultado.success) {
        setLancamentoForm({
          tipo: 'entrada',
          valor: '',
          descricao: '',
          categoria: '',
          conta: 'conta_corrente',
          contaDestino: '',
          fornecedor: 'cliente_joao',
          paga: false,
          dataEmissao: new Date(),
          dataPagamento: new Date(),
          dataRealizada: new Date(),
          dataEsperada: new Date(),
          formaPagamento: 'a_vista',
          numeroParcelas: 2,
          frequenciaRepeticao: 'mensal',
          mesesRecorrencia: 12,
        });
        setDatasParcelasCustom([]);
        setIsLancamentoDialogOpen(false);
      }
    } else if (lancamentoForm.formaPagamento === 'parcelado') {
      // Criar lançamento pai primeiro
      const resultadoPai = await adicionarLancamento({
        tipo: lancamentoForm.tipo as 'entrada' | 'saida',
        descricao: `${lancamentoForm.descricao} (Parcelado - ${lancamentoForm.numeroParcelas}x)`,
        categoriaId: lancamentoForm.categoria,
        valor: valorTotal,
        contaBancaria: lancamentoForm.conta,
        fornecedorCliente: lancamentoForm.fornecedor,
        dataEsperada: dataBase,
        dataRealizada: null,
        dataEmissao: lancamentoForm.dataEmissao,
        pago: false,
        formaPagamento: 'parcelado',
        numeroParcelas: lancamentoForm.numeroParcelas,
        frequenciaRepeticao: lancamentoForm.frequenciaRepeticao,
      });
      
      if (resultadoPai.success && resultadoPai.id) {
        // Usar datas customizadas das parcelas
        const datas = datasParcelasCustom.length > 0 ? datasParcelasCustom : gerarDatasParcelamento(
          dataBase,
          lancamentoForm.numeroParcelas,
          lancamentoForm.frequenciaRepeticao
        );
        
        const valorParcela = valorTotal / lancamentoForm.numeroParcelas;
        
        for (let i = 0; i < datas.length; i++) {
          await adicionarLancamento({
            tipo: lancamentoForm.tipo as 'entrada' | 'saida',
            descricao: `${lancamentoForm.descricao} - Parcela ${i + 1}/${lancamentoForm.numeroParcelas}`,
            categoriaId: lancamentoForm.categoria,
            valor: valorParcela,
            contaBancaria: lancamentoForm.conta,
            fornecedorCliente: lancamentoForm.fornecedor,
            dataEsperada: datas[i],
            dataRealizada: null,
            dataEmissao: lancamentoForm.dataEmissao,
            pago: false,
            formaPagamento: 'parcelado',
            numeroParcelas: lancamentoForm.numeroParcelas,
            parcelaNumero: i + 1,
            frequenciaRepeticao: lancamentoForm.frequenciaRepeticao,
            lancamentoPaiId: resultadoPai.id,
          });
        }
        
        setLancamentoForm({
          tipo: 'entrada',
          valor: '',
          descricao: '',
          categoria: '',
          conta: 'conta_corrente',
          contaDestino: '',
          fornecedor: 'cliente_joao',
          paga: false,
          dataEmissao: new Date(),
          dataPagamento: new Date(),
          dataRealizada: new Date(),
          dataEsperada: new Date(),
          formaPagamento: 'a_vista',
          numeroParcelas: 2,
          frequenciaRepeticao: 'mensal',
          mesesRecorrencia: 12,
        });
        setDatasParcelasCustom([]);
        setIsLancamentoDialogOpen(false);
      }
    } else if (lancamentoForm.formaPagamento === 'recorrente') {
      // Gerar lançamentos recorrentes
      const { gerarDatasRecorrencia } = await import('@/lib/lancamento-utils');
      const datas = gerarDatasRecorrencia(
        dataBase,
        lancamentoForm.mesesRecorrencia,
        lancamentoForm.frequenciaRepeticao
      );
      
      for (let i = 0; i < datas.length; i++) {
        await adicionarLancamento({
          tipo: lancamentoForm.tipo as 'entrada' | 'saida',
          descricao: `${lancamentoForm.descricao} - Recorrência ${i + 1}`,
          categoriaId: lancamentoForm.categoria,
          valor: valorTotal,
          contaBancaria: lancamentoForm.conta,
          fornecedorCliente: lancamentoForm.fornecedor,
          dataEsperada: datas[i],
          dataRealizada: null,
          dataEmissao: datas[i], // Data de emissão é a data da recorrência
          pago: false,
          formaPagamento: 'recorrente',
          frequenciaRepeticao: lancamentoForm.frequenciaRepeticao,
          mesesRecorrencia: lancamentoForm.mesesRecorrencia,
        });
      }
      
      setLancamentoForm({
        tipo: 'entrada',
        valor: '',
        descricao: '',
        categoria: '',
        conta: 'conta_corrente',
        contaDestino: '',
        fornecedor: 'cliente_joao',
        paga: false,
        dataEmissao: new Date(),
        dataPagamento: new Date(),
        dataRealizada: new Date(),
        dataEsperada: new Date(),
        formaPagamento: 'a_vista',
        numeroParcelas: 2,
        frequenciaRepeticao: 'mensal',
        mesesRecorrencia: 12,
      });
      setDatasParcelasCustom([]);
      setIsLancamentoDialogOpen(false);
    }
    } finally {
      setIsSubmittingLancamento(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground"><CompanyText text={"Financeiro"} /></h1>
            <p className="text-muted-foreground"><CompanyText text={"Gestão financeira e relatórios"} /></p>
          </div>
          <RefreshButton onRefresh={refetchLancamentos} />
        </div>

        <Tabs defaultValue="dashboard" className="space-y-6">
          <TabsList className={cn("grid w-full", bankSync ? "grid-cols-4" : "grid-cols-3")}>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="extrato"><CompanyText text={"DRE"} /></TabsTrigger>
            <TabsTrigger value="dfc"><CompanyText text={"DFC"} /></TabsTrigger>
            {bankSync && <TabsTrigger value="bank-feed">Bank Feed</TabsTrigger>}
          </TabsList>
          {bankSync && (
            <TabsContent value="bank-feed" className="space-y-6">
              <BankSyncPanel onLedgerChanged={refetchLancamentos} />
            </TabsContent>
          )}

          <TabsContent value="dashboard" className="space-y-6">
            {/* Period Filter */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base"><CompanyText text={"Filtro de Período"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Period Type Selector */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium"><CompanyText text={"Tipo de Período"} /></label>
                    <Select value={dashboardPeriodType} onValueChange={(value: 'mes' | 'trimestre' | 'ano') => setDashboardPeriodType(value)}>
                      <SelectTrigger>
                        <SelectValue placeholder={companyUiText("Selecione o tipo")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mes"><CompanyText text={"Mês"} /></SelectItem>
                        <SelectItem value="trimestre"><CompanyText text={"Trimestre"} /></SelectItem>
                        <SelectItem value="ano"><CompanyText text={"Ano"} /></SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Month Selector */}
                  {dashboardPeriodType === 'mes' && (
                    <div className="space-y-2">
                      <label className="text-sm font-medium"><CompanyText text={"Selecionar Mês"} /></label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !selectedMonth && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {selectedMonth ? format(selectedMonth, "MMMM yyyy") : <span><CompanyText text={"Escolha o mês"} /></span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={selectedMonth}
                            onSelect={(date) => date && setSelectedMonth(date)}
                            initialFocus
                            className={cn("p-3 pointer-events-auto")}
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}

                  {/* Quarter Selector */}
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

                  {/* Year Selector */}
                  {(dashboardPeriodType === 'trimestre' || dashboardPeriodType === 'ano') && (
                    <div className="space-y-2">
                      <label className="text-sm font-medium"><CompanyText text={"Selecionar Ano"} /></label>
                      <Select value={selectedYear} onValueChange={setSelectedYear}>
                        <SelectTrigger>
                          <SelectValue placeholder={companyUiText("Escolha o ano")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="2023">2023</SelectItem>
                          <SelectItem value="2024">2024</SelectItem>
                          <SelectItem value="2025">2025</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Apply Filter Button */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-transparent"><CompanyText text={"Aplicar"} /></label>
                    <Button className="w-full"><CompanyText text={"Aplicar Filtro"} /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {dashboardCards.map((card, index) => (
                <Card key={index}>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">{card.title}</CardTitle>
                    <card.icon className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{card.value}</div>
                    <p className={`text-xs ${card.changeValue >= 0 ? 'text-green-600' : 'text-destructive'}`}>
                      {card.change}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Gráfico de Colunas Editável */}
            <Card>
              <CardHeader>
                <CardTitle><CompanyText text={"Indicadores Financeiros - Comparativo Mensal"} /></CardTitle>
                <div className="mt-4">
                  <Label className="text-sm font-medium mb-2 block"><CompanyText text={"Colunas Visíveis"} /></Label>
                  <MultipleSelector
                    value={selectedColumns}
                    onChange={setSelectedColumns}
                    defaultOptions={columnOptions}
                    placeholder={companyUiText("Selecione as colunas...")}
                    emptyIndicator={
                      <p className="text-center text-sm text-muted-foreground"><CompanyText text={"Nenhuma coluna encontrada."} /></p>
                    }
                  />
                </div>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={monthlyData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <XAxis dataKey="mes" />
                    <YAxis tickFormatter={(value) => `$ ${(value / 1000).toFixed(0)}k`} />
                    <Tooltip 
                      formatter={(value: number, name: string) => [
                        formatCurrency(value), 
                        name === 'faturamento' ? 'Faturamento' :
                        name === 'margemContribuicao' ? 'Margem de Contribuição' :
                        name === 'lucroLiquido' ? 'Lucro Líquido' : 'Despesas Totais'
                      ]}
                      labelStyle={{ color: 'hsl(var(--foreground))' }}
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--background))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '6px'
                      }}
                    />
                    <Legend />
                    {visibleData.faturamento && (
                      <Bar 
                        dataKey="faturamento" 
                        fill={colors.faturamento}
                        name="Faturamento" 
                        radius={[2, 2, 0, 0]}
                      />
                    )}
                    {visibleData.margemContribuicao && (
                      <Bar 
                        dataKey="margemContribuicao" 
                        fill={colors.margemContribuicao}
                        name="Margem de Contribuição" 
                        radius={[2, 2, 0, 0]}
                      />
                    )}
                    {visibleData.lucroLiquido && (
                      <Bar 
                        dataKey="lucroLiquido" 
                        fill={colors.lucroLiquido}
                        name="Lucro Líquido" 
                        radius={[2, 2, 0, 0]}
                      />
                    )}
                    {visibleData.despesasTotais && (
                      <Bar 
                        dataKey="despesasTotais" 
                        fill={colors.despesasTotais}
                        name="Despesas Totais" 
                        radius={[2, 2, 0, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Gráfico de Geração de Caixa */}
            <Card>
              <CardHeader>
                <CardTitle><CompanyText text={"Geração de Caixa por Mês"} /></CardTitle>
                <p className="text-sm text-muted-foreground">
                  
                  <CompanyText text={"Geração total de caixa da empresa"} />
                </p>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <LineChart data={cashFlowData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <XAxis dataKey="mes" />
                    <YAxis tickFormatter={(value) => `$ ${(value / 1000).toFixed(0)}k`} />
                    <Tooltip 
                      formatter={(value: number) => [formatCurrency(value), 'Geração Total']}
                      labelStyle={{ color: 'hsl(var(--foreground))' }}
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--background))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '6px'
                      }}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="geracaoTotal" 
                      stroke="#00ff41" 
                      strokeWidth={3}
                      name="Geração Total"
                      dot={{ r: 5, fill: '#00ff41' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dre" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Receita Líquida"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">
                    {formatCurrency(72250)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Período Atual"} />
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">EBITDA</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatCurrency(7050)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Margem: 9,8%"} />
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Lucro Líquido"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-primary">
                    {formatCurrency(5200)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Margem: 7,2%"} />
                  </Badge>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle><CompanyText text={"Demonstração Detalhada do Resultado do Exercício"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead><CompanyText text={"Conta"} /></TableHead>
                      <TableHead className="text-right"><CompanyText text={"Valor"} /></TableHead>
                      <TableHead className="text-right"><CompanyText text={"% da Receita"} /></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dreData.map((item, index) => (
                      <TableRow key={index} className={getDreRowStyle(item.tipo)}>
                        <TableCell>{item.conta}</TableCell>
                        <TableCell 
                          className={`text-right ${getDreValueStyle(item.valor, item.tipo)}`}
                        >
                          {formatCurrency(item.valor)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {((item.valor / 85000) * 100).toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dfc" className="space-y-6">

            {/* Cards de Resumo Financeiro */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    {contaSelecionada === 'todas' ? companyUiText("Saldo Total") : companyUiText("Saldo da Conta")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-bold text-primary">
                    {formatCurrency(contaSelecionada === 'todas' ? saldoTotal : saldoContaSelecionada)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    {contaSelecionada === 'todas' ? companyUiText("Todas as contas") : contaAtual?.nome.split(' - ')[1]}
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Entradas do Mês"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-bold text-green-600">
                    {formatCurrency(entradasMesAtual)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    {new Date(2024, 7, 29).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Saídas do Mês"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-bold text-destructive">
                    {formatCurrency(saidasMesAtual)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    {new Date(2024, 7, 29).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Resultado do Mês"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className={`text-xl font-bold ${(entradasMesAtual - saidasMesAtual) >= 0 ? 'text-green-600' : 'text-destructive'}`}>
                    {formatCurrency(entradasMesAtual - saidasMesAtual)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    {(entradasMesAtual - saidasMesAtual) >= 0 ? companyUiText("Positivo") : companyUiText("Negativo")}
                  </Badge>
                </CardContent>
              </Card>
            </div>

            <Tabs defaultValue="operacional" className="space-y-4">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="operacional"><CompanyText text={"DFC"} /></TabsTrigger>
                <TabsTrigger value="investimento"><CompanyText text={"Extrato"} /></TabsTrigger>
                <TabsTrigger value="financiamento"><CompanyText text={"Planejamento"} /></TabsTrigger>
              </TabsList>

              <TabsContent value="operacional" className="space-y-6">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle><CompanyText text={"Demonstração Detalhada do Fluxo de Caixa"} /></CardTitle>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={exportarDFCParaPDF}
                        >
                          <FileDown className="h-4 w-4 mr-2" />
                          PDF
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={exportarDFCParaExcel}
                        >
                          <FileDown className="h-4 w-4 mr-2" />
                          Excel
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead><CompanyText text={"Conta"} /></TableHead>
                          <TableHead className="text-right"><CompanyText text={"Valor"} /></TableHead>
                          <TableHead className="text-right"><CompanyText text={"% da Receita"} /></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {/* Receitas Operacionais */}
                        {receitasOperacionais.map((item, index) => (
                          <TableRow key={`receita-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>{item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}
                        
                        {/* Despesas Operacionais */}
                        {despesasOperacionais.map((item, index) => (
                          <TableRow key={`despesa-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>(-) {item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* Margem de Contribuição */}
                        <TableRow className="font-semibold bg-muted/50">
                          <TableCell><CompanyText text={"Margem de Contribuição"} /></TableCell>
                          <TableCell className="text-right text-green-600 font-bold">
                            {formatCurrency(margemContribuicao)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {((margemContribuicao / 85000) * 100).toFixed(1)}%
                          </TableCell>
                        </TableRow>

                        {/* Despesas Fixas */}
                        {despesasFixas.map((item, index) => (
                          <TableRow key={`fixa-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>(-) {item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* Lucro Operacional */}
                        <TableRow className="font-semibold bg-muted/50">
                          <TableCell><CompanyText text={"Lucro Operacional"} /></TableCell>
                          <TableCell className="text-right text-green-600 font-bold">
                            {formatCurrency(lucroOperacional)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {((lucroOperacional / 85000) * 100).toFixed(1)}%
                          </TableCell>
                        </TableRow>

                        {/* Investimentos */}
                        {investimentos.map((item, index) => (
                          <TableRow key={`invest-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>(-) {item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* Juros e Amortização */}
                        {jurosAmortizacao.map((item, index) => (
                          <TableRow key={`juros-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>(-) {item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* Lucro Líquido */}
                        <TableRow className="font-semibold bg-muted/50">
                          <TableCell><CompanyText text={"Lucro Líquido"} /></TableCell>
                          <TableCell className="text-right text-green-600 font-bold">
                            {formatCurrency(lucroLiquido)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {((lucroLiquido / 85000) * 100).toFixed(1)}%
                          </TableCell>
                        </TableRow>

                        {/* Receitas Não Operacionais */}
                        {receitasNaoOperacionais.map((item, index) => (
                          <TableRow key={`rec-nao-op-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>(+) {item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* Despesas Não Operacionais */}
                        {despesasNaoOperacionais.map((item, index) => (
                          <TableRow key={`desp-nao-op-${index}`} className={item.isTotal ? "font-semibold bg-muted/50" : ""}>
                            <TableCell>(-) {item.item}</TableCell>
                            <TableCell className={`text-right ${item.valor >= 0 ? "text-green-600" : "text-destructive"} ${item.isTotal ? "font-bold" : ""}`}>
                              {formatCurrency(item.valor)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {((item.valor / 85000) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* Resultado Líquido Final */}
                        <TableRow className="font-bold bg-primary/10 text-primary">
                          <TableCell><CompanyText text={"Resultado Líquido"} /></TableCell>
                          <TableCell className="text-right text-primary font-bold">
                            {formatCurrency(resultadoLiquido)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {((resultadoLiquido / 85000) * 100).toFixed(1)}%
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="investimento" className="space-y-4">
                {/* Resumo do Dia */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <ArrowUpRight className="h-4 w-4 text-green-600" />
                        
                        <CompanyText text={"Entradas"} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-lg font-bold text-green-600">
                        {formatCurrency(totalEntradas)}
                      </div>
                      <Badge variant="outline" className="text-xs mt-1">
                        {extratoData.filter(item => item.tipo === 'entrada').length}  <CompanyText text={"transações"} />
                      </Badge>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <ArrowDownLeft className="h-4 w-4 text-destructive" />
                        
                        <CompanyText text={"Saídas"} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-lg font-bold text-destructive">
                        {formatCurrency(totalSaidas)}
                      </div>
                      <Badge variant="outline" className="text-xs mt-1">
                        {extratoData.filter(item => item.tipo === 'saida').length}  <CompanyText text={"transações"} />
                      </Badge>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium">
                        
                        <CompanyText text={"Saldo do Dia"} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className={`text-lg font-bold ${saldoDia >= 0 ? 'text-green-600' : 'text-destructive'}`}>
                        {formatCurrency(saldoDia)}
                      </div>
                      <Badge variant="outline" className="text-xs mt-1">
                        {saldoDia >= 0 ? companyUiText("Positivo") : companyUiText("Negativo")}
                      </Badge>
                    </CardContent>
                  </Card>
                </div>

                {/* Extrato Bancário */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle><CompanyText text={"Extrato Bancário -"} /> {new Date(2024, 7, 29).toLocaleDateString('pt-BR')}</CardTitle>
                      <Dialog 
                        open={isLancamentoDialogOpen} 
                        onOpenChange={(open) => {
                          setIsLancamentoDialogOpen(open);
                          if (!open) {
                            // Resetar formulário ao fechar
                            setLancamentoForm({
                              tipo: 'entrada',
                              valor: '',
                              descricao: '',
                              categoria: '',
                              conta: 'conta_corrente',
                              contaDestino: '',
                              fornecedor: '',
                              paga: false,
                              dataEmissao: new Date(),
                              dataPagamento: new Date(),
                              dataRealizada: new Date(),
                              dataEsperada: new Date(),
                              formaPagamento: 'a_vista',
                              numeroParcelas: 2,
                              frequenciaRepeticao: 'mensal',
                              mesesRecorrencia: 12,
                            });
                            setOpenCategoriaCombobox(false);
                            setOpenFornecedorCombobox(false);
                          }
                        }}
                      >
                        <DialogTrigger asChild>
                          <Button>
                            <Plus className="h-4 w-4 mr-2" />
                            
                            <CompanyText text={"Novo Lançamento"} />
                          </Button>
                        </DialogTrigger>
                        <DialogContent 
                          key={`${lancamentoForm.tipo}-${isLancamentoDialogOpen}`} 
                          className="max-w-2xl max-h-[90vh] p-0 flex flex-col"
                        >
                          <div className="p-6 overflow-y-auto flex-1">
                            <DialogHeader>
                              <DialogTitle><CompanyText text={"Novo Lançamento"} /></DialogTitle>
                             <DialogDescription>
                                
                                <CompanyText text={"Adicione uma nova entrada ou saída no extrato do dia."} />
                              </DialogDescription>
                            </DialogHeader>
                          <div className="space-y-4">
                            <div>
                              <Label htmlFor="dataEmissao"><CompanyText text={"Data da Emissão"} /></Label>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="outline"
                                    className={cn(
                                      "w-full justify-start text-left font-normal",
                                      !lancamentoForm.dataEmissao && "text-muted-foreground"
                                    )}
                                  >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {lancamentoForm.dataEmissao ? format(lancamentoForm.dataEmissao, "dd/MM/yyyy") : <span><CompanyText text={"Selecionar data"} /></span>}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <Calendar
                                    mode="single"
                                    selected={lancamentoForm.dataEmissao}
                                    onSelect={(date) => setLancamentoForm(prev => ({ ...prev, dataEmissao: date || new Date() }))}
                                    initialFocus
                                    className={cn("p-3 pointer-events-auto")}
                                  />
                                </PopoverContent>
                              </Popover>
                            </div>
                            
                            <div>
                              <Label htmlFor="tipo"><CompanyText text={"Tipo de Lançamento"} /></Label>
                              <Select 
                                value={lancamentoForm.tipo} 
                                onValueChange={(value) => {
                                  setLancamentoForm(prev => ({
                                    ...prev,
                                    tipo: value,
                                    categoria: value === 'transferencia' ? '' : prev.categoria,
                                    fornecedor: value === 'transferencia' ? '' : prev.fornecedor
                                  }));
                                }}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="entrada"><CompanyText text={"Entrada"} /></SelectItem>
                                  <SelectItem value="saida"><CompanyText text={"Saída"} /></SelectItem>
                                  <SelectItem value="transferencia"><CompanyText text={"Transferência entre Contas"} /></SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label htmlFor="valor"><CompanyText text={"Valor"} /></Label>
                              <Input
                                id="valor"
                                type="number"
                                step="0.01"
                                placeholder="0,00"
                                value={lancamentoForm.valor}
                                onChange={(e) => setLancamentoForm(prev => ({ ...prev, valor: e.target.value }))}
                              />
                            </div>
                            <div>
                              <Label htmlFor="descricao"><CompanyText text={"Descrição"} /></Label>
                              <Textarea
                                id="descricao"
                                placeholder={companyUiText("Descrição do lançamento...")}
                                value={lancamentoForm.descricao}
                                onChange={(e) => setLancamentoForm(prev => ({ ...prev, descricao: e.target.value }))}
                              />
                            </div>
                            <div>
                              <Label htmlFor="conta">
                                {lancamentoForm.tipo === 'transferencia' ? companyUiText("Conta Bancária de Origem *") : companyUiText("Conta Bancária *")}
                              </Label>
                              <Select 
                                value={lancamentoForm.conta} 
                                onValueChange={(value) => setLancamentoForm(prev => ({ ...prev, conta: value }))}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder={companyUiText("Selecione a conta...")} />
                                </SelectTrigger>
                                <SelectContent>
                                  {contasBancarias.map((conta) => (
                                    <SelectItem key={conta.id} value={conta.id}>
                                      {conta.nome}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            
                            {/* Campo condicional para Conta de Destino */}
                            {lancamentoForm.tipo === 'transferencia' && (
                              <div>
                                <Label htmlFor="contaDestino"><CompanyText text={"Conta Bancária de Destino"} /></Label>
                                <Select 
                                  value={lancamentoForm.contaDestino} 
                                  onValueChange={(value) => setLancamentoForm(prev => ({ ...prev, contaDestino: value }))}
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder={companyUiText("Selecione a conta de destino")} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {contasBancarias
                                      .filter(conta => conta.id !== lancamentoForm.conta)
                                      .map((conta) => (
                                        <SelectItem key={conta.id} value={conta.id}>
                                          {conta.nome}
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            )}
                            
                            {/* Categoria - só aparece para entrada ou saída */}
                            {lancamentoForm.tipo === 'transferencia' ? null : (lancamentoForm.tipo === 'entrada' || lancamentoForm.tipo === 'saida') ? (
                              <div key="categoria-field">
                                <Label htmlFor="categoria"><CompanyText text={"Categoria"} /></Label>
                                <Popover open={openCategoriaCombobox} onOpenChange={setOpenCategoriaCombobox}>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      aria-expanded={openCategoriaCombobox}
                                      className="w-full justify-between"
                                    >
                                      {lancamentoForm.categoria
                                        ? getCategoriasForSelect().find((cat) => cat.value === lancamentoForm.categoria)?.label
                                        : companyUiText("Selecionar categoria")}
                                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-full p-0 pointer-events-auto" align="start">
                                    <Command>
                                      <CommandInput placeholder={companyUiText("Buscar categoria...")} />
                                      <CommandList className="max-h-[200px]">
                                        <CommandEmpty><CompanyText text={"Nenhuma categoria encontrada."} /></CommandEmpty>
                                        <CommandGroup>
                                          {getCategoriasForSelect().map((categoria) => (
                                            <CommandItem
                                              key={categoria.value}
                                              value={categoria.label}
                                              onSelect={() => {
                                                setLancamentoForm(prev => ({ ...prev, categoria: categoria.value }));
                                                setOpenCategoriaCombobox(false);
                                              }}
                                            >
                                              <Check
                                                className={cn(
                                                  "mr-2 h-4 w-4",
                                                  lancamentoForm.categoria === categoria.value ? "opacity-100" : "opacity-0"
                                                )}
                                              />
                                              {categoria.label}
                                            </CommandItem>
                                          ))}
                                        </CommandGroup>
                                      </CommandList>
                                    </Command>
                                  </PopoverContent>
                                </Popover>
                                <Button 
                                  type="button"
                                  variant="outline" 
                                  size="sm" 
                                  className="w-full mt-2"
                                  onClick={() => {
                                    navigate('/cadastros', { state: { activeTab: 'categorias' } });
                                  }}
                                >
                                  <Plus className="h-4 w-4 mr-2" />
                                  
                                  <CompanyText text={"Cadastrar Nova Categoria"} />
                                </Button>
                              </div>
                            ) : null}
                            
                            {/* Forma de Pagamento */}
                            <div>
                              <Label htmlFor="formaPagamento"><CompanyText text={"Forma de Pagamento"} /></Label>
                              <Select 
                                value={lancamentoForm.formaPagamento} 
                                onValueChange={(value) => setLancamentoForm(prev => ({ 
                                  ...prev, 
                                  formaPagamento: value as 'a_vista' | 'parcelado' | 'recorrente'
                                }))}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="a_vista"><CompanyText text={"À Vista"} /></SelectItem>
                                  <SelectItem value="parcelado"><CompanyText text={"Parcelado"} /></SelectItem>
                                  <SelectItem value="recorrente"><CompanyText text={"Recorrente"} /></SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            {/* Campos condicionais para PARCELADO */}
                            {lancamentoForm.formaPagamento === 'parcelado' && (
                              <>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <Label htmlFor="numeroParcelas"><CompanyText text={"Número de Parcelas"} /></Label>
                                    <Input
                                      id="numeroParcelas"
                                      type="number"
                                      min="2"
                                      value={lancamentoForm.numeroParcelas}
                                      onChange={(e) => setLancamentoForm(prev => ({ 
                                        ...prev, 
                                        numeroParcelas: parseInt(e.target.value) || 2 
                                      }))}
                                    />
                                  </div>
                                  <div>
                                    <Label htmlFor="frequenciaRepeticao"><CompanyText text={"Frequência"} /></Label>
                                    <Select 
                                      value={lancamentoForm.frequenciaRepeticao} 
                                      onValueChange={(value) => setLancamentoForm(prev => ({ 
                                        ...prev, 
                                        frequenciaRepeticao: value as 'semanal' | 'quinzenal' | 'mensal' | 'anual'
                                      }))}
                                    >
                                      <SelectTrigger>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="semanal"><CompanyText text={"Semanal"} /></SelectItem>
                                        <SelectItem value="quinzenal"><CompanyText text={"Quinzenal"} /></SelectItem>
                                        <SelectItem value="mensal"><CompanyText text={"Mensal"} /></SelectItem>
                                        <SelectItem value="anual"><CompanyText text={"Anual"} /></SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>

                                {/* Prévia das Parcelas */}
                                {lancamentoForm.valor && lancamentoForm.numeroParcelas > 0 && datasParcelasCustom.length > 0 && (
                                  <div className="space-y-2 p-4 bg-muted/30 rounded-lg border">
                                    <Label className="text-sm font-medium"><CompanyText text={"Prévia das Parcelas (clique na data para editar)"} /></Label>
                                    <div className="space-y-2 max-h-64 overflow-y-auto">
                                      {(() => {
                                        const valorTotal = parseFloat(lancamentoForm.valor);
                                        const valorParcela = valorTotal / lancamentoForm.numeroParcelas;

                                        return datasParcelasCustom.map((data, index) => (
                                          <div 
                                            key={index}
                                            className="flex items-center justify-between p-2 bg-background rounded border text-sm gap-2"
                                          >
                                            <span className="font-medium whitespace-nowrap">
                                              
                                              <CompanyText text={"Parcela"} /> {index + 1}/{lancamentoForm.numeroParcelas}
                                            </span>
                                            <span className="text-primary font-semibold whitespace-nowrap">
                                              $ {valorParcela.toFixed(2)}
                                            </span>
                                            <Popover>
                                              <PopoverTrigger asChild>
                                                <Button 
                                                  variant="ghost" 
                                                  size="sm"
                                                  className="h-8 text-muted-foreground hover:text-foreground"
                                                >
                                                  <CalendarIcon className="mr-2 h-3 w-3" />
                                                  {format(data, "dd/MM/yyyy")}
                                                </Button>
                                              </PopoverTrigger>
                                              <PopoverContent className="w-auto p-0" align="end">
                                                <Calendar
                                                  mode="single"
                                                  selected={data}
                                                  onSelect={(novaData) => {
                                                    if (novaData) {
                                                      const novasDatas = [...datasParcelasCustom];
                                                      novasDatas[index] = novaData;
                                                      setDatasParcelasCustom(novasDatas);
                                                    }
                                                  }}
                                                  initialFocus
                                                  className={cn("p-3 pointer-events-auto")}
                                                />
                                              </PopoverContent>
                                            </Popover>
                                          </div>
                                        ));
                                      })()}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}

                            {/* Campos condicionais para RECORRENTE */}
                            {lancamentoForm.formaPagamento === 'recorrente' && (
                              <>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <Label htmlFor="mesesRecorrencia"><CompanyText text={"Meses de Recorrência"} /></Label>
                                    <Input
                                      id="mesesRecorrencia"
                                      type="number"
                                      min="1"
                                      value={lancamentoForm.mesesRecorrencia}
                                      onChange={(e) => setLancamentoForm(prev => ({ 
                                        ...prev, 
                                        mesesRecorrencia: parseInt(e.target.value) || 12 
                                      }))}
                                    />
                                  </div>
                                  <div>
                                    <Label htmlFor="frequenciaRepeticao"><CompanyText text={"Frequência"} /></Label>
                                    <Select 
                                      value={lancamentoForm.frequenciaRepeticao} 
                                      onValueChange={(value) => setLancamentoForm(prev => ({ 
                                        ...prev, 
                                        frequenciaRepeticao: value as 'semanal' | 'quinzenal' | 'mensal' | 'anual'
                                      }))}
                                    >
                                      <SelectTrigger>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="semanal"><CompanyText text={"Semanal"} /></SelectItem>
                                        <SelectItem value="quinzenal"><CompanyText text={"Quinzenal"} /></SelectItem>
                                        <SelectItem value="mensal"><CompanyText text={"Mensal"} /></SelectItem>
                                        <SelectItem value="anual"><CompanyText text={"Anual"} /></SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                              </>
                            )}
                            
                            {/* Fornecedor/Cliente - só aparece para entrada ou saída */}
                            {lancamentoForm.tipo === 'transferencia' ? null : (lancamentoForm.tipo === 'entrada' || lancamentoForm.tipo === 'saida') ? (
                              <div key="fornecedor-field">
                                <Label htmlFor="fornecedor"><CompanyText text={"Fornecedor/Cliente"} /></Label>
                                <Popover open={openFornecedorCombobox} onOpenChange={setOpenFornecedorCombobox}>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      aria-expanded={openFornecedorCombobox}
                                      className="w-full justify-between"
                                    >
                                      {lancamentoForm.fornecedor
                                        ? (() => {
                                            const item = fornecedoresClientes.find((f) => f.id === lancamentoForm.fornecedor);
                                            return item ? (
                                              <div className="flex items-center gap-2">
                                                <Badge variant={item.tipo === 'cliente' ? 'default' : 'secondary'} className="text-xs">
                                                  {item.tipo === 'cliente' ? companyUiText("Cliente") : companyUiText("Fornecedor")}
                                                </Badge>
                                                {item.nome}
                                              </div>
                                            ) : "Selecione um fornecedor/cliente";
                                          })()
                                        : companyUiText("Selecione um fornecedor/cliente")}
                                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-full p-0">
                                    <Command>
                                      <CommandInput placeholder={companyUiText("Buscar fornecedor/cliente...")} />
                                      <CommandList>
                                        <CommandEmpty><CompanyText text={"Nenhum fornecedor/cliente encontrado."} /></CommandEmpty>
                                        <CommandGroup>
                                          {fornecedoresClientes.map((item) => (
                                            <CommandItem
                                              key={item.id}
                                              value={item.nome}
                                              onSelect={() => {
                                                setLancamentoForm(prev => ({ ...prev, fornecedor: item.id }));
                                                setOpenFornecedorCombobox(false);
                                              }}
                                            >
                                              <Check
                                                className={cn(
                                                  "mr-2 h-4 w-4",
                                                  lancamentoForm.fornecedor === item.id ? "opacity-100" : "opacity-0"
                                                )}
                                              />
                                              <div className="flex items-center gap-2">
                                                <Badge variant={item.tipo === 'cliente' ? 'default' : 'secondary'} className="text-xs">
                                                  {item.tipo === 'cliente' ? companyUiText("Cliente") : companyUiText("Fornecedor")}
                                                </Badge>
                                                {item.nome}
                                              </div>
                                            </CommandItem>
                                          ))}
                                        </CommandGroup>
                                      </CommandList>
                                    </Command>
                                  </PopoverContent>
                                </Popover>
                                <Button 
                                  type="button"
                                  variant="outline" 
                                  size="sm" 
                                  className="w-full mt-2"
                                  onClick={() => {
                                    navigate('/cadastros', { state: { activeTab: lancamentoForm.tipo === 'entrada' ? 'clientes' : 'fornecedores' } });
                                  }}
                                >
                                  <Plus className="h-4 w-4 mr-2" />
                                  
                                  <CompanyText text={"Cadastrar Novo"} />
                                </Button>
                              </div>
                            ) : null}
                            
                            <div>
                              <Label htmlFor="paga"><CompanyText text={"Status do Pagamento"} /></Label>
                              <Select 
                                value={lancamentoForm.paga ? 'sim' : 'nao'} 
                                onValueChange={(value) => {
                                  const isPaga = value === 'sim';
                                  setLancamentoForm(prev => ({ 
                                    ...prev, 
                                    paga: isPaga,
                                    dataRealizada: isPaga ? new Date(2024, 7, 29) : prev.dataRealizada
                                  }));
                                }}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder={companyUiText("Selecione se foi pago")} />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="nao"><CompanyText text={"Não Pago"} /></SelectItem>
                                  <SelectItem value="sim"><CompanyText text={"Pago"} /></SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <Label><CompanyText text={"Data do Pagamento"} /></Label>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className={cn(
                                        "w-full justify-start text-left font-normal",
                                        !lancamentoForm.dataPagamento && "text-muted-foreground"
                                      )}
                                    >
                                      <CalendarIcon className="mr-2 h-4 w-4" />
                                      {lancamentoForm.dataPagamento ? format(lancamentoForm.dataPagamento, "dd/MM/yyyy") : <span><CompanyText text={"Selecionar data"} /></span>}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                      mode="single"
                                      selected={lancamentoForm.dataPagamento}
                                      onSelect={(date) => setLancamentoForm(prev => ({ ...prev, dataPagamento: date || new Date() }))}
                                      initialFocus
                                      className={cn("p-3 pointer-events-auto")}
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>

                              <div>
                                <Label><CompanyText text={"Data Realizada"} /></Label>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      disabled={lancamentoForm.paga}
                                      className={cn(
                                        "w-full justify-start text-left font-normal",
                                        !lancamentoForm.dataRealizada && "text-muted-foreground",
                                        lancamentoForm.paga && "opacity-60"
                                      )}
                                    >
                                      <CalendarIcon className="mr-2 h-4 w-4" />
                                      {lancamentoForm.dataRealizada ? format(lancamentoForm.dataRealizada, "dd/MM/yyyy") : <span><CompanyText text={"Selecionar data"} /></span>}
                                    </Button>
                                  </PopoverTrigger>
                                  {!lancamentoForm.paga && (
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <Calendar
                                        mode="single"
                                        selected={lancamentoForm.dataRealizada}
                                        onSelect={(date) => setLancamentoForm(prev => ({ ...prev, dataRealizada: date || new Date() }))}
                                        initialFocus
                                        className={cn("p-3 pointer-events-auto")}
                                      />
                                    </PopoverContent>
                                  )}
                                </Popover>
                                {lancamentoForm.paga && (
                                  <p className="text-xs text-muted-foreground mt-1">
                                    
                                    <CompanyText text={"Definida automaticamente como hoje quando marcado como pago"} />
                                  </p>
                                )}
                              </div>

                              <div>
                                <Label><CompanyText text={"Data Esperada"} /></Label>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className={cn(
                                        "w-full justify-start text-left font-normal",
                                        !lancamentoForm.dataEsperada && "text-muted-foreground"
                                      )}
                                    >
                                      <CalendarIcon className="mr-2 h-4 w-4" />
                                      {lancamentoForm.dataEsperada ? format(lancamentoForm.dataEsperada, "dd/MM/yyyy") : <span><CompanyText text={"Selecionar data"} /></span>}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                      mode="single"
                                      selected={lancamentoForm.dataEsperada}
                                      onSelect={(date) => setLancamentoForm(prev => ({ ...prev, dataEsperada: date || new Date() }))}
                                      initialFocus
                                      className={cn("p-3 pointer-events-auto")}
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>
                            </div>

                            <div className="flex gap-2 pt-4">
                              <Button onClick={handleLancamento} disabled={isSubmittingLancamento}>
                                {isSubmittingLancamento ? companyUiText("Adicionando...") : companyUiText("Adicionar Lançamento")}
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => setIsLancamentoDialogOpen(false)}
                                disabled={isSubmittingLancamento}
                              >
                                
                                <CompanyText text={"Cancelar"} />
                              </Button>
                            </div>
                          </div>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </CardHeader>
                  
                  {/* Controle de Colunas */}
                  <div className="px-6 pb-4 border-b">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm font-medium"><CompanyText text={"Colunas Visíveis"} /></Label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setColunasVisiveisExpanded(!colunasVisiveisExpanded)}
                          className="h-8 px-2"
                        >
                          {colunasVisiveisExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      
                      {colunasVisiveisExpanded && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            {selectedExtratoColumns.map((col) => (
                              <Badge 
                                key={col.value} 
                                variant="destructive" 
                                className="px-3 py-1 cursor-pointer hover:bg-destructive/80"
                                onClick={() => {
                                  setSelectedExtratoColumns(prev => prev.filter(c => c.value !== col.value));
                                }}
                              >
                                {col.label}
                                <X className="h-3 w-3 ml-1" />
                              </Badge>
                            ))}
                          </div>
                          <MultipleSelector
                            value={selectedExtratoColumns}
                            onChange={setSelectedExtratoColumns}
                            defaultOptions={extratoColumnOptions}
                            placeholder={companyUiText("Selecione as colunas...")}
                            emptyIndicator={
                              <p className="text-center text-sm text-muted-foreground"><CompanyText text={"Nenhuma coluna encontrada."} /></p>
                            }
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Filtros do Extrato */}
                  <div className="px-6 pb-4 border-b">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-medium text-muted-foreground"><CompanyText text={"Filtros"} /></h3>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setFiltrosExpanded(!filtrosExpanded)}
                          className="h-8 px-2"
                        >
                          {filtrosExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      </div>

                      {filtrosExpanded && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                          {/* Data Início e Fim */}
                          <div className="flex gap-2">
                            <div className="flex-1">
                              <Label className="text-xs"><CompanyText text={"Data Início"} /></Label>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="outline"
                                    className={cn(
                                      "w-full justify-start text-left font-normal text-xs h-8",
                                      !filtrosExtrato.dataInicio && "text-muted-foreground"
                                    )}
                                  >
                                    <CalendarIcon className="mr-2 h-3 w-3" />
                                    {filtrosExtrato.dataInicio ? format(filtrosExtrato.dataInicio, "dd/MM/yyyy") : <span><CompanyText text={"Início"} /></span>}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <Calendar
                                    mode="single"
                                    selected={filtrosExtrato.dataInicio}
                                    onSelect={(date) => setFiltrosExtrato(prev => ({ ...prev, dataInicio: date }))}
                                    initialFocus
                                    className={cn("p-3 pointer-events-auto")}
                                  />
                                </PopoverContent>
                              </Popover>
                            </div>
                            <div className="flex-1">
                              <Label className="text-xs"><CompanyText text={"Data Fim"} /></Label>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="outline"
                                    className={cn(
                                      "w-full justify-start text-left font-normal text-xs h-8",
                                      !filtrosExtrato.dataFim && "text-muted-foreground"
                                    )}
                                  >
                                    <CalendarIcon className="mr-2 h-3 w-3" />
                                    {filtrosExtrato.dataFim ? format(filtrosExtrato.dataFim, "dd/MM/yyyy") : <span><CompanyText text={"Fim"} /></span>}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <Calendar
                                    mode="single"
                                    selected={filtrosExtrato.dataFim}
                                    onSelect={(date) => setFiltrosExtrato(prev => ({ ...prev, dataFim: date }))}
                                    initialFocus
                                    className={cn("p-3 pointer-events-auto")}
                                  />
                                </PopoverContent>
                              </Popover>
                            </div>
                          </div>

                          {/* Valor Mínimo e Máximo */}
                          <div className="flex gap-2">
                            <div className="flex-1">
                              <Label className="text-xs"><CompanyText text={"Valor Mín."} /></Label>
                              <Input
                                placeholder="$ 0,00"
                                type="number"
                                step="0.01"
                                className="h-8 text-xs"
                                value={filtrosExtrato.valorMinimo}
                                onChange={(e) => setFiltrosExtrato(prev => ({ ...prev, valorMinimo: e.target.value }))}
                              />
                            </div>
                            <div className="flex-1">
                              <Label className="text-xs"><CompanyText text={"Valor Máx."} /></Label>
                              <Input
                                placeholder="$ 0,00"
                                type="number"
                                step="0.01"
                                className="h-8 text-xs"
                                value={filtrosExtrato.valorMaximo}
                                onChange={(e) => setFiltrosExtrato(prev => ({ ...prev, valorMaximo: e.target.value }))}
                              />
                            </div>
                          </div>

                          {/* Conta */}
                          <div>
                            <Label className="text-xs"><CompanyText text={"Conta"} /></Label>
                            <Select value={filtrosExtrato.conta} onValueChange={(value) => setFiltrosExtrato(prev => ({ ...prev, conta: value }))}>
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder={companyUiText("Todas as contas")} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="todas"><CompanyText text={"Todas as contas"} /></SelectItem>
                                {contasBancarias.map((conta) => (
                                  <SelectItem key={conta.id} value={conta.id}>
                                    {conta.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Categoria */}
                          <div>
                            <Label className="text-xs"><CompanyText text={"Categoria"} /></Label>
                            <Select value={filtrosExtrato.categoria} onValueChange={(value) => setFiltrosExtrato(prev => ({ ...prev, categoria: value }))}>
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder={companyUiText("Todas categorias")} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="todas"><CompanyText text={"Todas categorias"} /></SelectItem>
                                {getCategoriasForSelect().map(categoria => (
                                  <SelectItem key={categoria.value} value={categoria.value}>
                                    <div className="flex items-center gap-2">
                                      <Badge variant={categoria.tipo === 'mae' ? 'default' : 'secondary'} className="text-xs">
                                        {categoria.tipo === 'mae' ? companyUiText("Mãe") : companyUiText("Filha")}
                                      </Badge>
                                      <span className="text-xs">{categoria.label}</span>
                                    </div>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Descrição */}
                          <div>
                            <Label className="text-xs"><CompanyText text={"Descrição"} /></Label>
                            <Input
                              placeholder={companyUiText("Buscar descrição...")}
                              className="h-8 text-xs"
                              value={filtrosExtrato.descricao}
                              onChange={(e) => setFiltrosExtrato(prev => ({ ...prev, descricao: e.target.value }))}
                            />
                          </div>

                          {/* Tipo */}
                          <div>
                            <Label className="text-xs"><CompanyText text={"Tipo"} /></Label>
                            <Select value={filtrosExtrato.tipo} onValueChange={(value) => setFiltrosExtrato(prev => ({ ...prev, tipo: value }))}>
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder={companyUiText("Todos os tipos")} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="todos"><CompanyText text={"Todos os tipos"} /></SelectItem>
                                <SelectItem value="entrada"><CompanyText text={"Entrada"} /></SelectItem>
                                <SelectItem value="saida"><CompanyText text={"Saída"} /></SelectItem>
                                <SelectItem value="transferencia"><CompanyText text={"Transferência"} /></SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Status */}
                          <div>
                            <Label className="text-xs">Status</Label>
                            <Select value={filtrosExtrato.status} onValueChange={(value) => setFiltrosExtrato(prev => ({ ...prev, status: value }))}>
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder={companyUiText("Todos os status")} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="todos"><CompanyText text={"Todos os status"} /></SelectItem>
                                <SelectItem value="pago"><CompanyText text={"Pago"} /></SelectItem>
                                <SelectItem value="no_prazo"><CompanyText text={"No Prazo"} /></SelectItem>
                                <SelectItem value="atrasado"><CompanyText text={"Atrasado"} /></SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Fornecedor */}
                          <div>
                            <Label className="text-xs">
                              
                              <CompanyText text={"Fornecedor/Cliente"} />
                              {filtrosExtrato.fornecedor.length > 0 && (
                                <span className="ml-2 text-primary">({filtrosExtrato.fornecedor.length}  <CompanyText text={"selecionado"} />{filtrosExtrato.fornecedor.length > 1 ? 's' : ''})</span>
                              )}
                            </Label>
                            <MultipleSelector
                              value={filtrosExtrato.fornecedor.map(id => {
                                const entity = fornecedoresClientes.find(f => f.id === id);
                                return {
                                  value: id,
                                  label: entity ? `${entity.nome}${entity.cnpj_cpf ? ` (${entity.cnpj_cpf})` : ''}` : id
                                };
                              })}
                              onChange={(options) => setFiltrosExtrato(prev => ({ 
                                ...prev, 
                                fornecedor: options.map(opt => opt.value) 
                              }))}
                              options={fornecedoresClientes.map(fornecedor => ({
                                value: fornecedor.id,
                                label: `${fornecedor.nome}${fornecedor.cnpj_cpf ? ` (${fornecedor.cnpj_cpf})` : ''}`,
                                group: fornecedor.tipo === 'cliente' ? 'Clientes' : 'Fornecedores'
                              }))}
                              placeholder={companyUiText("Selecionar fornecedores/clientes...")}
                              emptyIndicator={
                                <p className="text-center text-xs leading-10 text-muted-foreground">
                                  
                                  <CompanyText text={"Nenhum resultado encontrado"} />
                                </p>
                              }
                              className="h-8 text-xs"
                              badgeClassName="text-xs"
                            />
                          </div>

                          {/* Botões de Ação */}
                          <div className="flex gap-2 items-end">
                            <Button size="sm" className="h-8 text-xs" onClick={aplicarFiltros}>
                              
                              <CompanyText text={"Aplicar Filtros"} />
                            </Button>
                            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={limparFiltros}>
                              
                              <CompanyText text={"Limpar"} />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {colunasVisiveis.tipo && <SortableTableHead column="tipo"><CompanyText text={"Tipo"} /></SortableTableHead>}
                          {colunasVisiveis.descricao && <SortableTableHead column="descricao"><CompanyText text={"Descrição"} /></SortableTableHead>}
                          {colunasVisiveis.categoria && <SortableTableHead column="categoria"><CompanyText text={"Categoria"} /></SortableTableHead>}
                          {colunasVisiveis.conta && <SortableTableHead column="conta"><CompanyText text={"Conta"} /></SortableTableHead>}
                          {colunasVisiveis.valor && <SortableTableHead column="valor" className="text-right"><CompanyText text={"Valor"} /></SortableTableHead>}
                          {colunasVisiveis.dataEsperada && <SortableTableHead column="dataEsperada"><CompanyText text={"Data Esperada"} /></SortableTableHead>}
                          {colunasVisiveis.dataRealizada && <SortableTableHead column="dataRealizada"><CompanyText text={"Data Realizada"} /></SortableTableHead>}
                          {colunasVisiveis.status && <SortableTableHead column="status">Status</SortableTableHead>}
                          {colunasVisiveis.fornecedor && <SortableTableHead column="fornecedor"><CompanyText text={"Fornecedor"} /></SortableTableHead>}
                        </TableRow>
                      </TableHeader>
                       <TableBody>
                        {sortData(extratoFiltrado).map((item) => {
                            // Buscar informações de categoria
                            const categoriaInfo = getCategoriasForSelect().find(c => c.value === item.categoriaId);
                            
                            return (
                          <TableRow key={item.id}>
                            {colunasVisiveis.tipo && (
                              <TableCell>
                                <Badge 
                                  variant={
                                    item.contaDestino ? 'outline' : 
                                    item.tipo === 'entrada' ? 'secondary' : 'destructive'
                                  }
                                  className={`flex items-center gap-1 w-fit ${
                                    item.contaDestino ? 'bg-blue-100 text-blue-700 border-blue-200' :
                                    item.tipo === 'entrada' ? 'bg-green-100 text-green-700 border-green-200' : ''
                                  }`}
                                >
                                  {item.contaDestino ? (
                                    <ArrowRightLeft className="h-3 w-3" />
                                  ) : item.tipo === 'entrada' ? (
                                    <ArrowUpRight className="h-3 w-3" />
                                  ) : (
                                    <ArrowDownLeft className="h-3 w-3" />
                                  )}
                                  {item.contaDestino ? companyUiText("Transferência") : 
                                   item.tipo === 'entrada' ? companyUiText("Entrada") : companyUiText("Saída")}
                                </Badge>
                              </TableCell>
                            )}
                            {colunasVisiveis.descricao && (
                              <TableCell>{item.descricao}</TableCell>
                            )}
                            {colunasVisiveis.categoria && (
                              <TableCell>
                                <Badge variant="outline">
                                  {categoriaInfo?.label || 'Sem categoria'}
                                </Badge>
                              </TableCell>
                            )}
                            {colunasVisiveis.conta && (
                              <TableCell>
                                <Badge variant="outline" className="text-xs">
                                  {contasBancarias.find(c => c.id === item.contaBancaria)?.nome.split(' - ')[1] || 'N/A'}
                                </Badge>
                              </TableCell>
                            )}
                            {colunasVisiveis.valor && (
                              <TableCell 
                                className={`text-right font-semibold ${
                                  item.contaDestino ? 'text-blue-600' :
                                  item.tipo === 'entrada' ? 'text-green-600' : 'text-destructive'
                                }`}
                              >
                                {item.contaDestino ? '↔' : 
                                 item.tipo === 'entrada' ? '+' : '-'} {formatCurrency(item.valor)}
                              </TableCell>
                            )}
                            {colunasVisiveis.dataEsperada && (
                              <TableCell>
                                {item.dataEsperada.toLocaleDateString('pt-BR')}
                              </TableCell>
                            )}
                            {colunasVisiveis.dataRealizada && (
                              <TableCell>
                                {item.dataRealizada ? item.dataRealizada.toLocaleDateString('pt-BR') : '-'}
                              </TableCell>
                            )}
                            {colunasVisiveis.status && (
                              <TableCell>
                                <Badge 
                                  variant={
                                    getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago) === 'pago' ? 'default' :
                                    getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago) === 'atrasado' ? 'destructive' : 'secondary'
                                  }
                                  className={`${
                                    getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago) === 'pago' ? 'bg-green-100 text-green-700 border-green-200' :
                                    getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago) === 'atrasado' ? '' : 'bg-yellow-100 text-yellow-700 border-yellow-200'
                                  }`}
                                >
                                  {getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago) === 'pago' ? companyUiText("Pago") :
                                   getStatusPagamento(item.dataEsperada, item.dataRealizada, item.pago) === 'atrasado' ? companyUiText("Atrasado") : companyUiText("No Prazo")}
                                </Badge>
                              </TableCell>
                             )}
                             {colunasVisiveis.fornecedor && (
                               <TableCell>
                                 <div className="flex items-center gap-2">
                                    <Badge 
                                      variant={
                                        fornecedoresClientes.find(f => f.id === item.fornecedorCliente)?.tipo === 'cliente' ? 'default' : 'secondary'
                                      } 
                                      className="text-xs"
                                    >
                                      {(() => {
                                        const fornecedor = fornecedoresClientes.find(f => f.id === item.fornecedorCliente);
                                        return fornecedor?.tipo === 'cliente' ? 'Cliente' : 'Fornecedor';
                                      })()}
                                    </Badge>
                                    <span className="text-sm">
                                      {fornecedoresClientes.find(f => f.id === item.fornecedorCliente)?.nome || 'N/A'}
                                    </span>
                                 </div>
                               </TableCell>
                             )}
                          </TableRow>
                        );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="financiamento" className="space-y-6">
                {/* Cards de Planejamento Financeiro */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <ArrowUpRight className="h-4 w-4 text-green-600" />
                        
                        <CompanyText text={"A Receber"} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-green-600">
                        {formatCurrency(valoresFinanceiros.aReceber)}
                      </div>
                      <Badge variant="outline" className="text-xs mt-1">
                        
                        <CompanyText text={"Próximos 30 dias"} />
                      </Badge>
                      <div className="mt-2 text-xs text-muted-foreground">
                        {valoresFinanceiros.titulosAberto}  <CompanyText text={"títulos em aberto"} />
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <ArrowDownLeft className="h-4 w-4 text-destructive" />
                        
                        <CompanyText text={"A Pagar"} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-destructive">
                        {formatCurrency(valoresFinanceiros.aPagar)}
                      </div>
                      <Badge variant="outline" className="text-xs mt-1">
                        
                        <CompanyText text={"Próximos 30 dias"} />
                      </Badge>
                      <div className="mt-2 text-xs text-muted-foreground">
                        {valoresFinanceiros.contasVencer}  <CompanyText text={"contas a vencer"} />
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <DollarSign className="h-4 w-4 text-primary" />
                        
                        <CompanyText text={"Saldo Previsto"} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-primary">
                        {formatCurrency(valoresFinanceiros.aReceber - valoresFinanceiros.aPagar + saldoTotal)}
                      </div>
                      <Badge variant="outline" className="text-xs mt-1">
                        
                        <CompanyText text={"Saldo final projetado"} />
                      </Badge>
                      <div className="mt-2 text-xs text-muted-foreground">
                        {(((valoresFinanceiros.aReceber - valoresFinanceiros.aPagar) / saldoTotal * 100) || 0).toFixed(1)}<CompanyText text={"% de crescimento"} />
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Filtros de Data e Período */}
                <Card>
                  <CardHeader>
                    <CardTitle><CompanyText text={"Filtros de Consulta"} /></CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                      <div>
                        <Label htmlFor="dataInicial"><CompanyText text={"Data Inicial"} /></Label>
                        <Input
                          id="dataInicial"
                          type="date"
                          value={dataInicial}
                          onChange={(e) => setDataInicial(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label htmlFor="dataFinal"><CompanyText text={"Data Final"} /></Label>
                        <Input
                          id="dataFinal"
                          type="date"
                          value={dataFinal}
                          onChange={(e) => setDataFinal(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label htmlFor="periodoRapido"><CompanyText text={"Período Rápido"} /></Label>
                        <Select value={periodoSelecionado} onValueChange={setPeriodoSelecionado}>
                          <SelectTrigger>
                            <SelectValue placeholder={companyUiText("Selecione o período")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1dia"><CompanyText text={"1 Dia"} /></SelectItem>
                            <SelectItem value="1semana"><CompanyText text={"1 Semana"} /></SelectItem>
                            <SelectItem value="15dias"><CompanyText text={"15 Dias"} /></SelectItem>
                            <SelectItem value="1mes"><CompanyText text={"1 Mês"} /></SelectItem>
                            <SelectItem value="1ano"><CompanyText text={"1 Ano"} /></SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="contaBancaria"><CompanyText text={"Conta Bancária"} /></Label>
                        <Select value={contaBancariaFiltro} onValueChange={setContaBancariaFiltro}>
                          <SelectTrigger>
                            <SelectValue placeholder={companyUiText("Selecione a conta")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="todas"><CompanyText text={"Todas as Contas"} /></SelectItem>
                            <SelectItem value="conta_corrente"><CompanyText text={"001 - Conta Corrente Banco do Brasil"} /></SelectItem>
                            <SelectItem value="conta_poupanca"><CompanyText text={"013 - Poupança Banco do Brasil"} /></SelectItem>
                            <SelectItem value="conta_itau"><CompanyText text={"341 - Conta Corrente Itaú"} /></SelectItem>
                            <SelectItem value="conta_santander"><CompanyText text={"033 - Conta Corrente Santander"} /></SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex items-end">
                        <Button onClick={handleBuscarMovimentacoes} className="w-full">
                          
                          <CompanyText text={"Buscar"} />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Planejamento Financeiro Detalhado */}
                <Card>
                  <CardHeader>
                    <CardTitle><CompanyText text={"Planejamento Financeiro Detalhado"} /></CardTitle>
                    <p className="text-sm text-muted-foreground">
                      
                      <CompanyText text={"Listagem das movimentações financeiras do período selecionado"} />
                    </p>
                  </CardHeader>
                  <CardContent>
                    {movimentacoesFiltradas.length > 0 ? (
                      <div className="space-y-4">
                        <div className="text-sm text-muted-foreground">
                          
                          <CompanyText text={"Exibindo"} /> {movimentacoesFiltradas.length}  <CompanyText text={"movimentações para o período selecionado"} />
                        </div>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead><CompanyText text={"Data"} /></TableHead>
                              <TableHead><CompanyText text={"Descrição"} /></TableHead>
                              <TableHead><CompanyText text={"Tipo"} /></TableHead>
                              <TableHead><CompanyText text={"Categoria"} /></TableHead>
                              <TableHead className="text-right"><CompanyText text={"Valor"} /></TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {movimentacoesFiltradas.map((mov) => (
                              <TableRow key={mov.id}>
                                <TableCell>
                                  {new Date(mov.data).toLocaleDateString('pt-BR')}
                                </TableCell>
                                <TableCell>{mov.descricao}</TableCell>
                                <TableCell>
                                  <Badge variant={mov.tipo === 'receita' ? 'default' : 'secondary'}>
                                    {mov.tipo === 'receita' ? companyUiText("Receita") : companyUiText("Despesa")}
                                  </Badge>
                                </TableCell>
                                <TableCell>{mov.categoria}</TableCell>
                                <TableCell className={`text-right ${mov.tipo === 'receita' ? 'text-green-600' : 'text-destructive'}`}>
                                  {mov.tipo === 'receita' ? '+' : '-'} {formatCurrency(mov.valor)}
                                </TableCell>
                                <TableCell>
                                  <Badge 
                                    variant={mov.status === 'pago' ? 'default' : 'outline'}
                                    className={mov.status === 'vencido' ? 'border-destructive text-destructive' : ''}
                                  >
                                    {mov.status}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <p className="text-muted-foreground">
                          {periodoSelecionado ? 
                            companyUiText("Nenhuma movimentação encontrada para o período selecionado") : 
                            companyUiText("Selecione um período para visualizar as movimentações")
                          }
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            <Card>
              <CardHeader>
                <CardTitle><CompanyText text={"Resumo da Variação do Caixa"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    <TableRow>
                      <TableCell><CompanyText text={"Saldo Inicial de Caixa"} /></TableCell>
                      <TableCell className="text-right">{formatCurrency(saldoInicial)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell><CompanyText text={"(+) Fluxo Operacional"} /></TableCell>
                      <TableCell className="text-right text-green-600">{formatCurrency(4200)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell><CompanyText text={"(-) Fluxo de Investimento"} /></TableCell>
                      <TableCell className="text-right text-destructive">{formatCurrency(-9200)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell><CompanyText text={"(+) Fluxo de Financiamento"} /></TableCell>
                      <TableCell className="text-right text-green-600">{formatCurrency(8650)}</TableCell>
                    </TableRow>
                    <TableRow className="border-t-2 bg-muted/50">
                      <TableCell className="font-bold"><CompanyText text={"Variação Líquida do Caixa"} /></TableCell>
                      <TableCell className="text-right font-bold text-primary">
                        {formatCurrency(variacaoCaixa)}
                      </TableCell>
                    </TableRow>
                    <TableRow className="border-t-2 bg-primary/10">
                      <TableCell className="font-bold"><CompanyText text={"Saldo Final de Caixa"} /></TableCell>
                      <TableCell className="text-right font-bold text-primary">
                        {formatCurrency(saldoFinal)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="extrato" className="space-y-6">
            {/* Cards de Resumo DRE */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Receita Líquida"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">
                    {formatCurrency(72250)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Período Atual"} />
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">EBITDA</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatCurrency(7050)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Margem: 9,8%"} />
                  </Badge>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium"><CompanyText text={"Lucro Líquido"} /></CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-primary">
                    {formatCurrency(5200)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Margem: 7,2%"} />
                  </Badge>
                </CardContent>
              </Card>
            </div>

            {/* Filtros DRE */}
            <Card>
              <CardHeader>
                <CardTitle><CompanyText text={"Filtros de Período"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <Label htmlFor="ano-dre"><CompanyText text={"Ano"} /></Label>
                    <Select 
                      value={filtrosDRE.ano} 
                      onValueChange={(value) => setFiltrosDRE(prev => ({ ...prev, ano: value }))}
                    >
                      <SelectTrigger id="ano-dre">
                        <SelectValue placeholder={companyUiText("Selecione o ano")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2022">2022</SelectItem>
                        <SelectItem value="2023">2023</SelectItem>
                        <SelectItem value="2024">2024</SelectItem>
                        <SelectItem value="2025">2025</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex-1">
                    <Label htmlFor="mes-dre"><CompanyText text={"Mês"} /></Label>
                    <Select 
                      value={filtrosDRE.mes} 
                      onValueChange={(value) => setFiltrosDRE(prev => ({ ...prev, mes: value }))}
                    >
                      <SelectTrigger id="mes-dre">
                        <SelectValue placeholder={companyUiText("Selecione o mês")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="01"><CompanyText text={"Janeiro"} /></SelectItem>
                        <SelectItem value="02"><CompanyText text={"Fevereiro"} /></SelectItem>
                        <SelectItem value="03"><CompanyText text={"Março"} /></SelectItem>
                        <SelectItem value="04"><CompanyText text={"Abril"} /></SelectItem>
                        <SelectItem value="05"><CompanyText text={"Maio"} /></SelectItem>
                        <SelectItem value="06"><CompanyText text={"Junho"} /></SelectItem>
                        <SelectItem value="07"><CompanyText text={"Julho"} /></SelectItem>
                        <SelectItem value="08"><CompanyText text={"Agosto"} /></SelectItem>
                        <SelectItem value="09"><CompanyText text={"Setembro"} /></SelectItem>
                        <SelectItem value="10"><CompanyText text={"Outubro"} /></SelectItem>
                        <SelectItem value="11"><CompanyText text={"Novembro"} /></SelectItem>
                        <SelectItem value="12"><CompanyText text={"Dezembro"} /></SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Demonstrativo de Resultado de Exercício */}
            <Card>
              <CardHeader>
                <CardTitle>
                  
                  <CompanyText text={"Demonstrativo de Resultado de Exercício (DRE) -"} /> 
                  {filtrosDRE.mes === '01' && 'Janeiro'}
                  {filtrosDRE.mes === '02' && 'Fevereiro'}
                  {filtrosDRE.mes === '03' && 'Março'}
                  {filtrosDRE.mes === '04' && 'Abril'}
                  {filtrosDRE.mes === '05' && 'Maio'}
                  {filtrosDRE.mes === '06' && 'Junho'}
                  {filtrosDRE.mes === '07' && 'Julho'}
                  {filtrosDRE.mes === '08' && 'Agosto'}
                  {filtrosDRE.mes === '09' && 'Setembro'}
                  {filtrosDRE.mes === '10' && 'Outubro'}
                  {filtrosDRE.mes === '11' && 'Novembro'}
                  {filtrosDRE.mes === '12' && 'Dezembro'} de {filtrosDRE.ano}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead><CompanyText text={"Conta"} /></TableHead>
                      <TableHead className="text-right"><CompanyText text={"Valor"} /></TableHead>
                      <TableHead className="text-right"><CompanyText text={"% da Receita"} /></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dreData.map((item, index) => (
                      <TableRow key={index} className={getDreRowStyle(item.tipo)}>
                        <TableCell>{item.conta}</TableCell>
                        <TableCell 
                          className={`text-right ${getDreValueStyle(item.valor, item.tipo)}`}
                        >
                          {formatCurrency(item.valor)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {((item.valor / 85000) * 100).toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dfc" className="space-y-6">
            {/* Conteúdo do DFC aqui */}
            <Card>
              <CardHeader>
                <CardTitle><CompanyText text={"Demonstração do Fluxo de Caixa"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground"><CompanyText text={"Conteúdo do DFC será implementado aqui."} /></p>
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>
      </div>
    </AppLayout>
  );
};