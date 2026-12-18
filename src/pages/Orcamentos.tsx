import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { expectedPaymentDate, invoiceDeliveryDate, quoteServiceCategoryId, shouldCreateInvoiceFinancialEntry } from '@/lib/delivery-billing';
import { preparePDFPrint } from '@/lib/print-pdf';
import { Printer } from 'lucide-react';
import { quoteCardValues } from "@/lib/quote-card-values";
import { deleteQuote } from "@/lib/delete-quote";
import { withoutDeletedQuote } from "@/lib/delete-rejected-quote";
import { DeleteQuoteButton } from "@/components/DeleteQuoteButton";
import { completionStatus, hasFiscalBilling } from "@/lib/company-features";
import { numeroOrcamentoParaArquivo } from "@/lib/quote-filename";
import { gerarOrcamentoModernoPDF } from "@/lib/orcamento-modern-pdf";
import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, FileText, Edit, Check, X, Copy, Search, Download, DollarSign, CalendarIcon, TrendingUp, TrendingDown, XCircle, FileCheck, Link2, AlertTriangle, CreditCard, Truck, Trash2, Mail, Calculator } from "lucide-react";
import { LineChart, Line, Tooltip, ResponsiveContainer } from 'recharts';
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { AprovarOrcamentoModal } from "@/components/AprovarOrcamentoModal";
import { PrecificacaoModal } from "@/components/PrecificacaoModal";
import { VincularOrdensModal } from "@/components/VincularOrdensModal";
import { EnviarPecasFornecedoresModal } from "@/components/EnviarPecasFornecedoresModal";
import { EnviarDocumentoEmailModal } from "@/components/EnviarDocumentoEmailModal";
import { EditarPOModal } from "@/components/EditarPOModal";
import { EmailSentBadge } from "@/components/EmailSentBadge";
import { DeliverySignatureBadges } from "@/components/DeliverySignatureBadges";
import { PagamentoStripeModal } from "@/components/PagamentoStripeModal";
import jsPDF from "jspdf";
import { applyMinimalPdfStyle, setPdfGridMode } from "@/lib/pdf-minimal";
import { addLogoToPDF } from "@/lib/pdf-logo-utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import { translations, Language } from "@/i18n/translations";
import { translateTerm } from "@/i18n/dynamicTerms";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useRealtimeSubscription } from "@/hooks/use-realtime-subscription";

// Função para extrair número do pedido do campo descricao
const extrairNumeroPedido = (descricao: string | null): string | null => {
  if (!descricao) return null;
  const match = descricao.match(/- Número do Pedido:\s*(.+?)(?:\n|$)/);
  return match ? match[1].trim() : null;
};

// Custom Tooltip for mini charts (valores monetários)
const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-border bg-background/95 p-2 text-sm shadow-md backdrop-blur-sm">
        <p className="text-foreground">{companyUiFormat("Valor: {{0}}", [new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(payload[0].value)])}</p>
      </div>
    );
  }
  return null;
};

// Custom Tooltip for count values (valores absolutos)
const CustomTooltipCount = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const count = payload[0].value;
    return (
      <div className="rounded-lg border border-border bg-background/95 p-2 text-sm shadow-md backdrop-blur-sm">
        <p className="text-foreground">{companyUiFormat("Quantidade: {{0}} orçamento{{1}}", [count, count !== 1 ? 's' : ''])}</p>
      </div>
    );
  }
  return null;
};

export default function Orcamentos() {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [ordensServico, setOrdensServico] = useState<any[]>([]);
  const [ordensFiltered, setOrdensFiltered] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedOrdemServico, setSelectedOrdemServico] = useState<any>(null);
  const [orcamentos, setOrcamentos] = useState<any[]>([]);
  const [quoteParaExcluir, setQuoteParaExcluir] = useState<any>(null);
  const [excluindoQuote, setExcluindoQuote] = useState(false);
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { empresaAtual } = useEmpresa();
  const isUSCompany = !hasFiscalBilling(empresaAtual?.nome);
  // Filtros de período (ano/mês) aplicados aos cards de métricas
  const [filtroAnoCards, setFiltroAnoCards] = useState<string>('todos');
  const [filtroMesCards, setFiltroMesCards] = useState<string>('todos');
  const anosDisponiveisCards = useMemo(() => {
    const anos = new Set<number>();
    anos.add(new Date().getFullYear());
    orcamentos.forEach(o => {
      const d = new Date(o.created_at || o.data_criacao);
      if (!isNaN(d.getTime())) anos.add(d.getFullYear());
    });
    return Array.from(anos).sort((a, b) => b - a);
  }, [orcamentos]);
  const noPeriodoCards = useCallback((o: any) => {
    const d = new Date(o.created_at || o.data_criacao);
    if (filtroAnoCards !== 'todos' && d.getFullYear() !== Number(filtroAnoCards)) return false;
    if (filtroMesCards !== 'todos' && d.getMonth() !== Number(filtroMesCards)) return false;
    return true;
  }, [filtroAnoCards, filtroMesCards]);

  const salesTaxSummary = useMemo(() => orcamentos.filter(noPeriodoCards).reduce((summary, quote) => {
    const { salesTax } = quoteCardValues(quote, empresaAtual?.nome);
    return { total: summary.total + salesTax, count: summary.count + (salesTax > 0 ? 1 : 0) };
  }, { total: 0, count: 0 }), [orcamentos, empresaAtual?.nome, noPeriodoCards]);

  // Totais de finalizados calculados no topo (hooks não podem ficar dentro de renderização condicional)
  const finalizadosTotal = useMemo(() => orcamentos
    .filter(o => o.status === 'finalizado' && noPeriodoCards(o))
    .reduce((acc, o) => acc + quoteCardValues(o, empresaAtual?.nome).value, 0),
  [orcamentos, empresaAtual?.nome, noPeriodoCards]);
  const finalizadosCount = useMemo(() => orcamentos.filter(o => o.status === 'finalizado' && noPeriodoCards(o)).length, [orcamentos, noPeriodoCards]);
  const finalizadosChartData = useMemo(() => {
    const hoje = new Date();
    const fim = filtroAnoCards !== 'todos'
      ? new Date(Number(filtroAnoCards), filtroMesCards !== 'todos' ? Number(filtroMesCards) : 11, 1)
      : filtroMesCards !== 'todos'
        ? new Date(hoje.getFullYear(), Number(filtroMesCards), 1)
        : hoje;
    const dados = [];
    for (let i = 5; i >= 0; i--) {
      const data = new Date(fim.getFullYear(), fim.getMonth() - i, 1);
      const mes = data.toLocaleDateString('en-US', { month: 'short' });
      const mesIndex = data.getMonth();
      const ano = data.getFullYear();
      const valor = orcamentos
        .filter(o => {
          const dataOrc = new Date(o.created_at || o.data_criacao);
          return o.status === 'finalizado' &&
                 dataOrc.getMonth() === mesIndex &&
                 dataOrc.getFullYear() === ano;
        })
        .reduce((acc, o) => acc + quoteCardValues(o, empresaAtual?.nome).value, 0);
      dados.push({ mes, value: valor });
    }
    return dados;
  }, [orcamentos, empresaAtual?.nome, filtroAnoCards, filtroMesCards]);

  // Totais dos cards de métricas — hooks sempre no topo, nunca dentro de JSX condicional
  const aguardandoTotal = useMemo(() => orcamentos.filter(o => o.status === 'pendente' && noPeriodoCards(o)).reduce((acc, o) => acc + quoteCardValues(o, empresaAtual?.nome).value, 0), [orcamentos, noPeriodoCards, empresaAtual?.nome]);
  const aguardandoCount = useMemo(() => orcamentos.filter(o => o.status === 'pendente' && noPeriodoCards(o)).length, [orcamentos, noPeriodoCards]);
  const aprovadosTotal = useMemo(() => orcamentos.filter(o => (o.status === 'aprovado' || o.status === 'faturamento') && noPeriodoCards(o)).reduce((acc, o) => acc + quoteCardValues(o, empresaAtual?.nome).value, 0), [orcamentos, noPeriodoCards, empresaAtual?.nome]);
  const aprovadosCount = useMemo(() => orcamentos.filter(o => (o.status === 'aprovado' || o.status === 'faturamento') && noPeriodoCards(o)).length, [orcamentos, noPeriodoCards]);
  const reprovadosTotal = useMemo(() => orcamentos.filter(o => o.status === 'rejeitado' && noPeriodoCards(o)).reduce((acc, o) => acc + quoteCardValues(o, empresaAtual?.nome).value, 0), [orcamentos, noPeriodoCards, empresaAtual?.nome]);
  const reprovadosCount = useMemo(() => orcamentos.filter(o => o.status === 'rejeitado' && noPeriodoCards(o)).length, [orcamentos, noPeriodoCards]);
  const totalAnualCount = useMemo(() => {
    if (filtroAnoCards !== 'todos' || filtroMesCards !== 'todos') return orcamentos.filter(noPeriodoCards).length;
    const anoAtual = new Date().getFullYear();
    return orcamentos.filter(o => new Date(o.created_at || o.data_criacao).getFullYear() === anoAtual).length;
  }, [orcamentos, filtroAnoCards, filtroMesCards, noPeriodoCards]);
  const chartDataCards = useMemo(() => {
    const hoje = new Date();
    const fim = filtroAnoCards !== 'todos'
      ? new Date(Number(filtroAnoCards), filtroMesCards !== 'todos' ? Number(filtroMesCards) : 11, 1)
      : filtroMesCards !== 'todos'
        ? new Date(hoje.getFullYear(), Number(filtroMesCards), 1)
        : hoje;
    const montar = (predicate: (o: any) => boolean, somar: (o: any) => number) => {
      const dados = [];
      for (let i = 5; i >= 0; i--) {
        const data = new Date(fim.getFullYear(), fim.getMonth() - i, 1);
        const mes = data.toLocaleDateString('pt-BR', { month: 'short' });
        const valor = orcamentos.filter(o => {
          const d = new Date(o.created_at || o.data_criacao);
          return predicate(o) && d.getMonth() === data.getMonth() && d.getFullYear() === data.getFullYear();
        }).reduce((acc, o) => acc + somar(o), 0);
        dados.push({ mes, value: valor });
      }
      return dados;
    };
    const valor = (o: any) => quoteCardValues(o, empresaAtual?.nome).value;
    return {
      aguardando: montar(o => o.status === 'pendente', valor),
      aprovados: montar(o => o.status === 'aprovado' || o.status === 'faturamento', valor),
      reprovados: montar(o => o.status === 'rejeitado', valor),
      totalAnual: montar(() => true, () => 1),
    };
  }, [orcamentos, filtroAnoCards, filtroMesCards, empresaAtual?.nome]);

  // Estados para copiar orçamento existente
  const [searchTermOrcamento, setSearchTermOrcamento] = useState("");
  const [selectedOrcamentoCopia, setSelectedOrcamentoCopia] = useState<any>(null);
  const [carregandoCopia, setCarregandoCopia] = useState(false);

  // Estados para filtros
  const [dataInicio, setDataInicio] = useState<Date | undefined>();
  const [dataFim, setDataFim] = useState<Date | undefined>();
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroNumero, setFiltroNumero] = useState("");
  const [filtroOrdemReferencia, setFiltroOrdemReferencia] = useState("");

  const recarregarDadosCallback = useCallback(() => {
    carregarOrdensServico();
    carregarOrcamentos();
  }, [empresaAtual?.id]);

  // Realtime subscription para atualizações automáticas
  useRealtimeSubscription({
    tables: ["orcamentos", "ordens_servico", "itens_orcamento", "fotos_orcamento"],
    empresaId: empresaAtual?.id,
    onDataChange: recarregarDadosCallback,
    enabled: !!empresaAtual?.id,
  });

  useEffect(() => {
    if (empresaAtual?.id) {
      carregarOrdensServico();
      carregarOrcamentos();
    }
  }, [empresaAtual?.id]);

  const carregarOrdensServico = async () => {
    if (!empresaAtual?.id) return;
    
    try {
      const { data, error } = await supabase
        .from('ordens_servico')
        .select(`
          *,
          recebimentos:recebimento_id (
            numero_ordem
          )
        `)
        .eq('empresa_id', empresaAtual.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Erro ao carregar ordens de serviço:', error);
        toast.error(t('orcamentos.errorLoadingOrders'));
        return;
      }

      console.log('Ordens de serviço carregadas:', data);
      setOrdensServico(data || []);
      setOrdensFiltered(data || []);
    } catch (error) {
      console.error('Erro ao carregar ordens de serviço:', error);
      toast.error(t('orcamentos.errorLoadingOrders'));
    }
  };

  const carregarOrcamentos = async () => {
    if (!empresaAtual?.id) return;
    
    try {
      const { data, error } = await supabase
        .from('orcamentos')
        .select(`
          *,
          itens_orcamento(*)
        `)
        .eq('empresa_id', empresaAtual.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Erro ao carregar orçamentos:', error);
        toast.error(t('orcamentos.errorLoadingQuotes'));
        return;
      }

      // Buscar ordens de serviço vinculadas a cada orçamento
      const { data: ordensVinculadas } = await supabase
        .from('ordens_servico')
        .select(`
          id,
          orcamento_id,
          numero_ordem,
          status,
          documento_entrega_url,
          data_documento_entrega,
          assinatura_entrega_path,
          data_assinatura_entrega,
          recebimentos:recebimento_id (
            numero_ordem
          )
        `)
        .eq('empresa_id', empresaAtual.id)
        .not('orcamento_id', 'is', null);

      // Mapear ordens vinculadas por orcamento_id
      const ordensPorOrcamento: Record<string, any[]> = {};
      ordensVinculadas?.forEach(ordem => {
        if (ordem.orcamento_id) {
          if (!ordensPorOrcamento[ordem.orcamento_id]) {
            ordensPorOrcamento[ordem.orcamento_id] = [];
          }
          ordensPorOrcamento[ordem.orcamento_id].push({
            id: ordem.id,
            numero_ordem: ordem.recebimentos?.numero_ordem || ordem.numero_ordem,
            status: ordem.status,
            data_documento_entrega: ordem.data_documento_entrega,
            assinatura_entrega_path: ordem.assinatura_entrega_path,
            data_assinatura_entrega: ordem.data_assinatura_entrega,
            entregue: !!(ordem as any).documento_entrega_url || !!(ordem as any).data_documento_entrega
          });
        }
      });

      // Adicionar ordens vinculadas aos orçamentos
      const orcamentosComOrdens = data?.map(orc => ({
        ...orc,
        ordens_vinculadas: ordensPorOrcamento[orc.id] || []
      })) || [];

      console.log('Orçamentos carregados:', orcamentosComOrdens);
      setOrcamentos(orcamentosComOrdens);
    } catch (error) {
      console.error('Erro ao carregar orçamentos:', error);
      toast.error(t('orcamentos.errorLoadingQuotes'));
    }
  };

  useEffect(() => {
    if (searchTerm) {
      const filtered = ordensServico.filter((ordem) =>
        ordem.cliente_nome?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        ordem.equipamento?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        ordem.recebimentos?.numero_ordem?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        ordem.numero_ordem?.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setOrdensFiltered(filtered);
    } else {
      setOrdensFiltered(ordensServico);
    }
  }, [searchTerm, ordensServico]);

  const handleCreateOrcamentoFromOrdemServico = () => {
    if (selectedOrdemServico) {
      const statusOrdem = (selectedOrdemServico.status || '').toLowerCase();
      const ordemFinalizada = ['finalizado', 'finalizada', 'concluido', 'concluída', 'concluida', 'entregue'].includes(statusOrdem);

      if (ordemFinalizada) {
        const numeroOrdem = selectedOrdemServico.recebimentos?.numero_ordem || selectedOrdemServico.numero_ordem;
        const confirmar = window.confirm(
          `⚠️ Atenção!\n\nA ordem ${numeroOrdem} já foi FINALIZADA.\n\nDeseja realmente criar um novo orçamento baseado nesta ordem?`
        );
        if (!confirmar) return;
      }

      navigate(`/orcamentos/novo?ordemServicoId=${selectedOrdemServico.id}`);
      setIsSheetOpen(false);
    } else {
      toast.error(t('orcamentos.selectOrderFirst'));
    }
  };

  const handleCreateNewOrcamento = () => {
    navigate('/orcamentos/novo');
    setIsSheetOpen(false);
  };

  // Filtrar orçamentos para cópia
  const orcamentosParaCopia = useMemo(() => {
    if (!searchTermOrcamento) return orcamentos.slice(0, 20);
    const termo = searchTermOrcamento.toLowerCase();
    return orcamentos.filter(o =>
      o.numero?.toLowerCase().includes(termo) ||
      o.cliente_nome?.toLowerCase().includes(termo) ||
      o.equipamento?.toLowerCase().includes(termo)
    ).slice(0, 20);
  }, [searchTermOrcamento, orcamentos]);

  const handleCopiarDeOrcamento = async () => {
    if (!selectedOrcamentoCopia || !empresaAtual?.id) {
      toast.error(companyUiText("Selecione um orçamento para copiar"));
      return;
    }

    setCarregandoCopia(true);
    try {
      // Fetch items
      const { data: itensData } = await supabase
        .from('itens_orcamento')
        .select('*')
        .eq('orcamento_id', selectedOrcamentoCopia.id);

      // Fetch photos
      const { data: fotosData } = await supabase
        .from('fotos_orcamento')
        .select('*')
        .eq('orcamento_id', selectedOrcamentoCopia.id);

      navigate('/orcamentos/novo', {
        state: {
          copiaOrcamento: {
            itens: itensData || [],
            fotos: fotosData || [],
            equipamento: selectedOrcamentoCopia.equipamento || '',
          }
        }
      });
      setIsSheetOpen(false);
      setSelectedOrcamentoCopia(null);
      setSearchTermOrcamento('');
    } catch (error) {
      console.error('Erro ao copiar orçamento:', error);
      toast.error(companyUiText("Erro ao copiar dados do orçamento"));
    } finally {
      setCarregandoCopia(false);
    }
  };

  const [showAprovarModal, setShowAprovarModal] = useState(false);
  const [orcamentoParaAprovar, setOrcamentoParaAprovar] = useState<any>(null);
  const [showPrecificacaoModal, setShowPrecificacaoModal] = useState(false);
  const [orcamentoParaPrecificar, setOrcamentoParaPrecificar] = useState<any>(null);
  const [showVincularModal, setShowVincularModal] = useState(false);
  const [orcamentoParaVincular, setOrcamentoParaVincular] = useState<any>(null);
  const [showPagamentoModal, setShowPagamentoModal] = useState(false);
  const [orcamentoParaPagamento, setOrcamentoParaPagamento] = useState<any>(null);

  const abrirPagamento = (orcamento: any) => {
    setOrcamentoParaPagamento(orcamento);
    setShowPagamentoModal(true);
  };

  const [supplierQuote, setSupplierQuote] = useState<any>(null);
  const [emailQuote, setEmailQuote] = useState<any>(null);
  const [poQuote, setPoQuote] = useState<any>(null);
  const [entregaQuote, setEntregaQuote] = useState<any>(null);
  const [dataEntrega, setDataEntrega] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [salvandoEntrega, setSalvandoEntrega] = useState(false);

  const abrirEntrega = (quote: any) => {
    setEntregaQuote(quote);
    setDataEntrega(invoiceDeliveryDate(quote) || new Date().toISOString().slice(0, 10));
  };

  const confirmarEntregaQuote = async () => {
    if (!entregaQuote || !empresaAtual?.id || !dataEntrega) return;
    setSalvandoEntrega(true);
    try {
      const empresaId = empresaAtual.id;
      const dataEntregaISO = `${dataEntrega}T12:00:00`;
      const editingFinalized = entregaQuote.status === 'finalizado';

      const { error: oErr } = await supabase
        .from('orcamentos')
        .update({ status: 'finalizado', data_entrega: dataEntrega })
        .eq('id', entregaQuote.id)
        .eq('empresa_id', empresaId);
      if (oErr) throw oErr;

      // Editing changes only this invoice and its own linked orders, never other invoices in the P.O. group.
      const ordensVinculadas = entregaQuote.ordens_vinculadas || [];
      for (const ordem of ordensVinculadas) {
        const orderUpdate = editingFinalized
          ? { data_documento_entrega: dataEntregaISO }
          : {
              status: completionStatus(empresaAtual.nome, null, entregaQuote.id),
              data_finalizacao: dataEntregaISO,
              data_documento_entrega: dataEntregaISO,
            };
        const { error: ordemErr } = await supabase.from('ordens_servico').update(orderUpdate as any)
          .eq('id', ordem.id).eq('empresa_id', empresaId);
        if (ordemErr) throw ordemErr;
      }

      const prefixo = `Invoice ${String(entregaQuote.numero).replace('/', '-')} - `;
      const existingEntry = lancamentosInvoice.find(entry => String(entry.descricao || '').startsWith(prefixo));
      const financialDates = {
        data_emissao: dataEntregaISO,
        data_esperada: `${expectedPaymentDate(dataEntrega, entregaQuote.condicao_pagamento)}T12:00:00`,
      };

      if (existingEntry) {
        const { error } = await supabase.from('lancamentos_financeiros').update(financialDates)
          .eq('id', existingEntry.id).eq('empresa_id', empresaId);
        if (error) throw error;
      } else if (shouldCreateInvoiceFinancialEntry(entregaQuote.status, false)) {
        const { value, salesTax } = quoteCardValues(entregaQuote, empresaAtual.nome);
        const { data: contas } = await supabase
          .from('contas_bancarias').select('nome').eq('empresa_id', empresaId).eq('ativo', true).order('nome').limit(1);
        const { error: lErr } = await supabase.from('lancamentos_financeiros').insert({
          tipo: 'entrada',
          descricao: `${prefixo}${entregaQuote.cliente_nome}`,
          valor: Math.round((value + salesTax) * 100) / 100,
          conta_bancaria: contas?.[0]?.nome || 'A definir',
          fornecedor_cliente: entregaQuote.cliente_nome,
          ...financialDates,
          categoria_id: quoteServiceCategoryId(entregaQuote.observacoes),
          data_realizada: null,
          pago: false,
          forma_pagamento: 'a_vista',
          empresa_id: empresaId,
        });
        if (lErr) throw lErr;
      }

      toast.success(editingFinalized
        ? (language === 'en' ? 'Delivery date updated' : 'Data de entrega atualizada')
        : (language === 'en' ? 'Delivery registered and invoice finalized' : 'Entrega registrada e quote finalizada'));
      setEntregaQuote(null);
      await carregarOrcamentos();
    } catch (error: any) {
      console.error('Erro ao registrar entrega:', error);
      toast.error((language === 'en' ? 'Unable to save delivery date: ' : 'Erro ao salvar data de entrega: ') + (error?.message || ''));
    } finally {
      setSalvandoEntrega(false);
    }
  };

  // Lançamentos financeiros de invoices (quotes finalizadas)
  const [lancamentosInvoice, setLancamentosInvoice] = useState<any[]>([]);
  const carregarLancamentosInvoice = async () => {
    if (!empresaAtual?.id) return;
    const { data } = await supabase
      .from('lancamentos_financeiros')
      .select('id, descricao, data_esperada, data_realizada, pago')
      .eq('empresa_id', empresaAtual.id)
      .eq('tipo', 'entrada')
      .ilike('descricao', 'Invoice %');
    setLancamentosInvoice(data || []);
  };
  useEffect(() => { carregarLancamentosInvoice(); }, [empresaAtual?.id, orcamentos]);

  const lancamentoDaQuote = (quote: any) => {
    const prefixo = `Invoice ${String(quote.numero).replace('/', '-')} - `;
    return lancamentosInvoice.find(l => String(l.descricao || '').startsWith(prefixo));
  };

  // Invoices a receber: aprovados/finalizados cujo lançamento ainda não foi marcado como recebido
  const aReceberSummary = orcamentos
    .filter(o => o.status === 'finalizado' && !lancamentoDaQuote(o)?.pago)
    .reduce((acc, o) => {
      const v = quoteCardValues(o, empresaAtual?.nome);
      return { total: acc.total + v.value + v.salesTax, count: acc.count + 1 };
    }, { total: 0, count: 0 });

  const [recebimentoQuote, setRecebimentoQuote] = useState<any>(null);
  const [dataRecebimento, setDataRecebimento] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [salvandoRecebimento, setSalvandoRecebimento] = useState(false);

  const abrirRecebimento = (quote: any) => {
    setDataRecebimento(new Date().toISOString().slice(0, 10));
    setRecebimentoQuote(quote);
  };

  const confirmarRecebimento = async () => {
    if (!recebimentoQuote || !empresaAtual?.id || !dataRecebimento) return;
    setSalvandoRecebimento(true);
    try {
      const dataISO = `${dataRecebimento}T12:00:00`;
      const lanc = lancamentoDaQuote(recebimentoQuote);
      if (lanc) {
        const { error } = await supabase
          .from('lancamentos_financeiros')
          .update({ pago: true, data_realizada: dataISO })
          .eq('id', lanc.id)
          .eq('empresa_id', empresaAtual.id);
        if (error) throw error;
      } else {
        // Quote finalizada sem lançamento: cria já como recebido na data escolhida
        const { value, salesTax } = quoteCardValues(recebimentoQuote, empresaAtual.nome);
        const { data: contas } = await supabase
          .from('contas_bancarias').select('nome').eq('empresa_id', empresaAtual.id).eq('ativo', true).order('nome').limit(1);
        const { error } = await supabase.from('lancamentos_financeiros').insert({
          tipo: 'entrada',
          descricao: `Invoice ${String(recebimentoQuote.numero).replace('/', '-')} - ${recebimentoQuote.cliente_nome}`,
          valor: Math.round((value + salesTax) * 100) / 100,
          conta_bancaria: contas?.[0]?.nome || 'A definir',
          fornecedor_cliente: recebimentoQuote.cliente_nome,
          data_emissao: dataISO,
          data_esperada: dataISO,
          data_realizada: dataISO,
          pago: true,
          forma_pagamento: 'a_vista',
          empresa_id: empresaAtual.id,
        });
        if (error) throw error;
      }
      toast.success(language === 'en' ? 'Payment marked as received' : 'Pagamento marcado como recebido');
      setRecebimentoQuote(null);
      carregarLancamentosInvoice();
    } catch (error: any) {
      console.error('Erro ao marcar recebimento:', error);
      toast.error('Erro: ' + (error?.message || ''));
    } finally {
      setSalvandoRecebimento(false);
    }
  };


  const handleVincularOrdens = (orcamento: any) => {
    setOrcamentoParaVincular(orcamento);
    setShowVincularModal(true);
  };

  const handleAprovarOrcamento = (orcamento: any) => {
    setOrcamentoParaAprovar(orcamento);
    setShowAprovarModal(true);
  };

  const confirmarAprovacao = async () => {
    try {
      await carregarOrcamentos();
      setShowAprovarModal(false);
      setOrcamentoParaAprovar(null);
    } catch (error) {
      console.error('Erro ao recarregar orçamentos:', error);
    }
  };

  const handleReprovarOrcamento = async (id: string) => {
    try {
      const { error } = await supabase
        .from('orcamentos')
        .update({ status: 'rejeitado' })
        .eq('id', id);

      if (error) {
        console.error('Erro ao reprovar orçamento:', error);
        toast.error(companyUiText("Erro ao reprovar orçamento"));
        return;
      }

      await carregarOrcamentos();
      toast(t('orcamentos.quoteRejected'), {
        description: t('orcamentos.quoteRejectedDesc'),
      });
    } catch (error) {
      console.error('Erro ao reprovar orçamento:', error);
      toast.error(t('orcamentos.errorRejectingQuote'));
    }
  };

  const confirmarExclusaoQuote = async () => {
    if (!quoteParaExcluir || !empresaAtual?.id || excluindoQuote) return;
    const empresaId = empresaAtual.id;
    setExcluindoQuote(true);
    try {
      const id = await deleteQuote(supabase, quoteParaExcluir, empresaId);
      setOrcamentos(current => withoutDeletedQuote(current, id, empresaId));
      setQuoteParaExcluir(null);
      toast.success(language === 'en' ? 'Quote deleted' : language === 'es' ? 'Presupuesto eliminado' : 'Orçamento apagado');
      await carregarOrcamentos();
    } catch (error: any) {
      toast.error(error?.message || (language === 'en' ? 'Could not delete quote' : 'Não foi possível apagar o orçamento'));
    } finally {
      setExcluindoQuote(false);
    }
  };

  const editarOrcamento = (orcamento: any) => {
    console.log('🔧 Editando orçamento - Dados enviados:', {
      id: orcamento.id,
      numero: orcamento.numero,
      cliente_id: orcamento.cliente_id,
      cliente_nome: orcamento.cliente_nome,
      status: orcamento.status,
      objetoCompleto: orcamento
    });
    // Passar também via URL como fallback caso o location.state seja perdido
    // (refresh, restauração de sessão, navegação intermediária, etc).
    navigate(`/orcamentos/novo?editId=${orcamento.id}`, { state: { orcamento } });
  };

  const abrirPrecificacao = (orcamento: any) => {
    setOrcamentoParaPrecificar(orcamento);
    setShowPrecificacaoModal(true);
  };

  // Estado para controlar loading de cópia
  const [copiando, setCopiando] = useState(false);

  // Função para copiar orçamento
  const copiarOrcamento = async (orcamento: any) => {
    if (!empresaAtual?.id) {
      toast.error(t('orcamentos.copyQuoteError'));
      return;
    }

    setCopiando(true);
    toast(t('orcamentos.copyingQuote'));

    try {
      // 1. Gerar novo número sequencial (mesma lógica do NovoOrcamento)
      const anoAtual = new Date().getFullYear().toString().slice(-2);
      
      const { data: orcamentosExistentes } = await supabase
        .from('orcamentos')
        .select('numero')
        .eq('empresa_id', empresaAtual.id);

      let maiorNumero = 0;
      orcamentosExistentes?.forEach(o => {
        const match = o.numero?.match(/^(\d+)\/(\d{2})$/);
        if (match && match[2] === anoAtual) {
          const num = parseInt(match[1], 10);
          if (num > maiorNumero) maiorNumero = num;
        }
      });

      const proximoNumero = String(maiorNumero + 1).padStart(4, '0');
      const novoNumeroOrcamento = `${proximoNumero}/${anoAtual}`;

      // 2. Criar cópia do orçamento (sem ordem_referencia e ordem_servico_id)
      const { data: novoOrcamento, error: errorOrcamento } = await supabase
        .from('orcamentos')
        .insert({
          numero: novoNumeroOrcamento,
          empresa_id: empresaAtual.id,
          cliente_id: orcamento.cliente_id,
          cliente_nome: orcamento.cliente_nome,
          equipamento: orcamento.equipamento,
          tax_exempt: Boolean(orcamento.tax_exempt),
          urgency_fee_enabled: Boolean(orcamento.urgency_fee_enabled),
          urgency_fee_percentual: Number(orcamento.urgency_fee_percentual) || 0,
          valor: orcamento.valor,
          desconto_percentual: orcamento.desconto_percentual,
          condicao_pagamento: orcamento.condicao_pagamento,
          prazo_entrega: orcamento.prazo_entrega,
          prazo_pagamento: orcamento.prazo_pagamento,
          garantia: orcamento.garantia,
          validade_proposta: orcamento.validade_proposta,
          frete: orcamento.frete,
          assunto_proposta: orcamento.assunto_proposta,
          descricao: orcamento.descricao,
          observacoes: orcamento.observacoes,
          observacoes_nota: orcamento.observacoes_nota,
          numero_nota_entrada: orcamento.numero_nota_entrada,
          // Campos de precificação
          impostos_percentual: orcamento.impostos_percentual,
          comissao_percentual: orcamento.comissao_percentual,
          margem_contribuicao: orcamento.margem_contribuicao,
          custos_variaveis: orcamento.custos_variaveis,
          percentuais_customizados: orcamento.percentuais_customizados,
          preco_desejado: orcamento.preco_desejado,
          total_custos_variaveis: orcamento.total_custos_variaveis,
          percentual_margem: orcamento.percentual_margem,
          impostos_valor: orcamento.impostos_valor,
          comissao_valor: orcamento.comissao_valor,
          // Status inicial
          status: 'pendente',
          data_criacao: new Date().toISOString().split('T')[0],
          // NÃO copiar estes campos:
          // ordem_referencia, ordem_servico_id, data_aprovacao, 
          // data_aprovacao_gestor, aprovado_por_gestor, numero_nf, 
          // pdf_nota_fiscal, forma_pagamento, data_negociacao, 
          // status_negociacao, data_vencimento
        })
        .select()
        .single();

      if (errorOrcamento || !novoOrcamento) {
        console.error('Erro ao copiar orçamento:', errorOrcamento);
        toast.error(t('orcamentos.copyQuoteError'));
        setCopiando(false);
        return;
      }

      // 3. Copiar itens do orçamento
      const { data: itensOriginais } = await supabase
        .from('itens_orcamento')
        .select('*')
        .eq('orcamento_id', orcamento.id);

      if (itensOriginais && itensOriginais.length > 0) {
        const novosItens = itensOriginais.map(item => ({
          orcamento_id: novoOrcamento.id,
          empresa_id: empresaAtual.id,
          tipo: item.tipo,
          descricao: item.descricao,
          codigo: item.codigo,
          quantidade: item.quantidade,
          valor_unitario: item.valor_unitario,
          valor_total: item.valor_total,
          detalhes: item.detalhes,
        }));

        await supabase.from('itens_orcamento').insert(novosItens);
      }

      // 4. Copiar fotos do orçamento
      const { data: fotosOriginais } = await supabase
        .from('fotos_orcamento')
        .select('*')
        .eq('orcamento_id', orcamento.id);

      if (fotosOriginais && fotosOriginais.length > 0) {
        const novasFotos = fotosOriginais.map(foto => ({
          orcamento_id: novoOrcamento.id,
          empresa_id: empresaAtual.id,
          arquivo_url: foto.arquivo_url,
          nome_arquivo: foto.nome_arquivo,
          legenda: foto.legenda,
          apresentar_orcamento: foto.apresentar_orcamento,
          tipo: foto.tipo,
        }));

        await supabase.from('fotos_orcamento').insert(novasFotos);
      }

      // 5. Recarregar lista e navegar para edição
      await carregarOrcamentos();
      toast.success(t('orcamentos.copyQuoteSuccess'));
      
      // Navegar para edição do novo orçamento
      navigate('/orcamentos/novo', { state: { orcamento: novoOrcamento } });

    } catch (error) {
      console.error('Erro ao copiar orçamento:', error);
      toast.error(t('orcamentos.copyQuoteError'));
    } finally {
      setCopiando(false);
    }
  };

  // Função para aplicar filtros
  const [filtroAReceber, setFiltroAReceber] = useState(false);
  const aplicarFiltros = (orcamentosLista: any[]) => {
    return orcamentosLista.filter((orc) => {
      if (filtroAReceber && !(orc.status === 'finalizado' && !lancamentoDaQuote(orc)?.pago)) {
        return false;
      }
      // Filtro por cliente
      if (filtroCliente && !orc.cliente_nome?.toLowerCase().includes(filtroCliente.toLowerCase())) {
        return false;
      }
      
      // Filtro por número
      if (filtroNumero && !orc.numero?.toLowerCase().includes(filtroNumero.toLowerCase())) {
        return false;
      }

      // Filtro por ordem referenciada
      if (filtroOrdemReferencia) {
        const termo = filtroOrdemReferencia.toLowerCase();
        const temOrdemVinculada = orc.ordens_vinculadas?.some(
          (o: any) => o.numero_ordem?.toLowerCase().includes(termo)
        );
        const temOrdemReferencia = orc.ordem_referencia?.toLowerCase().includes(termo);
        if (!temOrdemVinculada && !temOrdemReferencia) {
          return false;
        }
      }
      
      // Filtro por data
      if (dataInicio || dataFim) {
        const dataOrcamento = new Date(orc.data_criacao);
        
        if (dataInicio && dataOrcamento < dataInicio) {
          return false;
        }
        
        if (dataFim) {
          const dataFimAjustada = new Date(dataFim);
          dataFimAjustada.setHours(23, 59, 59, 999);
          if (dataOrcamento > dataFimAjustada) {
            return false;
          }
        }
      }
      
      return true;
    });
  };

  const gerarPDFOrcamento = async (orcamentoParam: any, language: Language = 'pt-BR', imprimir = false) => {
    let orcamento = orcamentoParam;
    let print: ReturnType<typeof preparePDFPrint> | undefined;
    try {
      if (imprimir) print = preparePDFPrint();
      // Sempre usar os dados mais recentes (ex.: tipo de documento alterado após aprovação)
      if (orcamentoParam?.id) {
        const { data: fresh } = await supabase
          .from('orcamentos')
          .select('*')
          .eq('id', orcamentoParam.id)
          .eq('empresa_id', empresaAtual?.id || '')
          .maybeSingle();
        if (fresh) orcamento = { ...orcamentoParam, ...fresh };
      }
      const tipoIdentificacao = empresaAtual?.tipo_identificacao || 'cnpj';
      const labelIdentificacao = tipoIdentificacao === 'ein' ? 'EIN' : tipoIdentificacao === 'ssn' ? 'SSN' : 'CNPJ';
      
      const EMPRESA_INFO = {
        nome: empresaAtual?.razao_social || empresaAtual?.nome || "N/A",
        cnpj: empresaAtual?.cnpj || "",
        telefone: empresaAtual?.telefone || "",
        email: empresaAtual?.email || "",
        labelIdentificacao
      };

      // Get translations based on language
      const pdfT = translations[language].pdf;
      const locale = language === 'en' ? 'en-US' : 'pt-BR';
      const currency = language === 'en' ? 'USD' : 'BRL';
      
      const formatCurrency = (value: number) => {
        return value.toLocaleString(locale, { style: 'currency', currency });
      };
      
      const formatDate = (date: Date) => {
        return date.toLocaleDateString(locale);
      };

      // Buscar dados do orçamento
      const { data: itensData } = await supabase
        .from('itens_orcamento')
        .select('*')
        .eq('orcamento_id', orcamento.id);

      // Buscar fotos
      let fotosData: any[] = [];
      if (orcamento.ordem_servico_id) {
        const { data: osData } = await supabase
          .from('ordens_servico')
          .select('recebimento_id')
          .eq('id', orcamento.ordem_servico_id)
          .maybeSingle();
        
        if (osData?.recebimento_id) {
          const { data: fotos } = await supabase
            .from('fotos_equipamentos')
            .select('*')
            .eq('recebimento_id', osData.recebimento_id)
            .eq('apresentar_orcamento', true);
          fotosData = fotos || [];
        }
      } else {
        const { data: fotos } = await supabase
          .from('fotos_orcamento')
          .select('*')
          .eq('orcamento_id', orcamento.id)
          .eq('apresentar_orcamento', true);
        fotosData = fotos || [];
      }

      // Buscar dados técnicos do equipamento
      let dadosTecnicos: any = null;
      let laudoTecnicoOrdem = '';
      let findingsOrdem = '';

      if (orcamento.ordem_servico_id) {
        const { data: osData } = await supabase
          .from('ordens_servico')
          .select(`
            *,
            recebimentos!ordens_servico_recebimento_id_fkey (
              pressao_trabalho, temperatura_trabalho, fluido_trabalho,
              camisa, haste_comprimento, curso, conexao_a, conexao_b,
              local_instalacao, potencia, ambiente_trabalho, categoria_equipamento
            )
          `)
          .eq('id', orcamento.ordem_servico_id)
          .maybeSingle();

        if (osData) {
          const rec = osData.recebimentos;
          laudoTecnicoOrdem = (language === 'pt-BR'
            ? (osData as any).laudo_tecnico || (osData as any).laudo_tecnico_en
            : (osData as any).laudo_tecnico_en || (osData as any).laudo_tecnico) || '';
          findingsOrdem = (osData as any).descricao_problema || (osData as any).tipo_problema || '';
          dadosTecnicos = {
            pressaoTrabalho: rec?.pressao_trabalho || osData.pressao_trabalho || '',
            temperaturaTrabalho: rec?.temperatura_trabalho || osData.temperatura_trabalho || '',
            fluidoTrabalho: rec?.fluido_trabalho || osData.fluido_trabalho || '',
            camisa: rec?.camisa || osData.camisa || '',
            hasteComprimento: rec?.haste_comprimento || osData.haste_comprimento || '',
            curso: rec?.curso || osData.curso || '',
            conexaoA: rec?.conexao_a || osData.conexao_a || '',
            conexaoB: rec?.conexao_b || osData.conexao_b || '',
            localInstalacao: rec?.local_instalacao || osData.local_instalacao || '',
            potencia: rec?.potencia || osData.potencia || '',
            ambienteTrabalho: rec?.ambiente_trabalho || osData.ambiente_trabalho || '',
            categoriaEquipamento: rec?.categoria_equipamento || osData.categoria_equipamento || ''
          };
        }
      } else if (orcamento.ordem_referencia) {
        const { data: osData } = await supabase
          .from('ordens_servico')
          .select(`
            *,
            recebimentos!ordens_servico_recebimento_id_fkey (
              pressao_trabalho, temperatura_trabalho, fluido_trabalho,
              camisa, haste_comprimento, curso, conexao_a, conexao_b,
              local_instalacao, potencia, ambiente_trabalho, categoria_equipamento
            )
          `)
          .eq('numero_ordem', orcamento.ordem_referencia)
          .maybeSingle();

        if (osData) {
          const rec = osData.recebimentos;
          laudoTecnicoOrdem = (language === 'pt-BR'
            ? (osData as any).laudo_tecnico || (osData as any).laudo_tecnico_en
            : (osData as any).laudo_tecnico_en || (osData as any).laudo_tecnico) || '';
          findingsOrdem = (osData as any).descricao_problema || (osData as any).tipo_problema || '';
          dadosTecnicos = {
            pressaoTrabalho: rec?.pressao_trabalho || osData.pressao_trabalho || '',
            temperaturaTrabalho: rec?.temperatura_trabalho || osData.temperatura_trabalho || '',
            fluidoTrabalho: rec?.fluido_trabalho || osData.fluido_trabalho || '',
            camisa: rec?.camisa || osData.camisa || '',
            hasteComprimento: rec?.haste_comprimento || osData.haste_comprimento || '',
            curso: rec?.curso || osData.curso || '',
            conexaoA: rec?.conexao_a || osData.conexao_a || '',
            conexaoB: rec?.conexao_b || osData.conexao_b || '',
            localInstalacao: rec?.local_instalacao || osData.local_instalacao || '',
            potencia: rec?.potencia || osData.potencia || '',
            ambienteTrabalho: rec?.ambiente_trabalho || osData.ambiente_trabalho || '',
            categoriaEquipamento: rec?.categoria_equipamento || osData.categoria_equipamento || ''
          };
        }
      }

      // Separar itens por tipo
      const pecas = itensData?.filter(i => i.tipo === 'peca') || [];
      const servicos = itensData?.filter(i => i.tipo === 'servico') || [];
      const usinagem = itensData?.filter(i => i.tipo === 'usinagem') || [];

      // === Novo layout moderno (modelo MEC HYDRO) ===
      {
        let docCliente = '';
        const q = orcamento.cliente_id
          ? supabase.from('clientes').select('cnpj_cpf').eq('empresa_id', empresaAtual?.id || '').eq('id', orcamento.cliente_id).maybeSingle()
          : orcamento.cliente_nome
            ? supabase.from('clientes').select('cnpj_cpf').eq('empresa_id', empresaAtual?.id || '').eq('nome', orcamento.cliente_nome).maybeSingle()
            : null;
        if (q) {
          const { data } = await q;
          docCliente = data?.cnpj_cpf || '';
        }
        await gerarOrcamentoModernoPDF({
          orcamento,
          itens: itensData || [],
          fotos: fotosData,
          dadosTecnicos,
          laudo: laudoTecnicoOrdem,
          findings: findingsOrdem,
          clienteDoc: docCliente,
          empresa: empresaAtual,
          language,
          capturar: print ? print.show : undefined,
        });
        toast.success(pdfT.pdfSuccess);
        return;
      }

      const doc = new jsPDF();

      applyMinimalPdfStyle(doc);
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;
      let yPosition = 10;
      let currentPage = 1;

      // Função para adicionar detalhes decorativos (triângulo vermelho)
      const adicionarDetalheDecorativo = () => {
        doc.setFillColor(220, 38, 38);
        doc.triangle(pageWidth - 20, 8, pageWidth - 5, 8, pageWidth - 5, 23, 'F');
      };

      // Função para adicionar rodapé
      const adicionarRodape = (numeroPagina: number) => {
        const rodapeY = pageHeight - 15;
        
        // Triângulos decorativos no canto inferior direito
        doc.setFillColor(220, 38, 38);
        doc.triangle(pageWidth - 30, pageHeight - 5, pageWidth - 15, pageHeight - 5, pageWidth - 15, pageHeight - 20, 'F');
        doc.setFillColor(0, 0, 0);
        doc.triangle(pageWidth - 15, pageHeight - 5, pageWidth - 5, pageHeight - 5, pageWidth - 5, pageHeight - 15, 'F');
        
        // Número da página
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 100, 100);
        doc.text(`${pdfT.page} ${numeroPagina}`, pageWidth / 2, rodapeY, { align: "center" });
        doc.text(`${pdfT.generatedOn}: ${formatDate(new Date())}`, 20, rodapeY);
        doc.setTextColor(0, 0, 0);
      };

      // Função para criar tabelas formatadas
      const criarTabela = (
        headers: string[],
        rows: any[][],
        startY: number,
        columnWidths: number[]
      ): number => {
        let y = startY;
        const minRowHeight = 8;
        const headerHeight = 10;
        const cellPadding = 2;
        const lineHeight = 4;

        // Verificar se precisa de nova página para o cabeçalho
        if (y + headerHeight > pageHeight - 30) {
          doc.addPage();
          currentPage++;
          adicionarRodape(currentPage - 1);
          y = 20;
        }

        // Desenhar cabeçalho
        doc.setFillColor(128, 128, 128);
        doc.rect(20, y, pageWidth - 40, headerHeight, 'F');
        
        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(255, 255, 255);
        
        let xPos = 20;
        headers.forEach((header, index) => {
          doc.text(header, xPos + cellPadding, y + 7);
          xPos += columnWidths[index];
        });
        
        y += headerHeight;
        doc.setTextColor(0, 0, 0);
        doc.setFont("helvetica", "normal");

        // Desenhar linhas
        rows.forEach((row, rowIndex) => {
          // Calcular altura necessária para esta linha
          let maxLines = 1;
          row.forEach((cell, cellIndex) => {
            const text = String(cell);
            const maxWidth = columnWidths[cellIndex] - cellPadding * 2;
            const textLines = doc.splitTextToSize(text, maxWidth);
            maxLines = Math.max(maxLines, textLines.length);
          });
          
          const rowHeight = Math.max(minRowHeight, maxLines * lineHeight + cellPadding * 2);
          
          // Verificar se precisa de nova página
          if (y + rowHeight > pageHeight - 30) {
            adicionarRodape(currentPage);
            doc.addPage();
            currentPage++;
            y = 20;
            
            // Redesenhar cabeçalho na nova página
            doc.setFillColor(128, 128, 128);
            doc.rect(20, y, pageWidth - 40, headerHeight, 'F');
            doc.setFont("helvetica", "bold");
            doc.setTextColor(255, 255, 255);
            xPos = 20;
            headers.forEach((header, index) => {
              doc.text(header, xPos + cellPadding, y + 7);
              xPos += columnWidths[index];
            });
            y += headerHeight;
            doc.setTextColor(0, 0, 0);
            doc.setFont("helvetica", "normal");
          }

          // Alternar cor de fundo (zebrado)
          if (rowIndex % 2 === 0) {
            doc.setFillColor(245, 245, 245);
            doc.rect(20, y, pageWidth - 40, rowHeight, 'F');
          }

          // Desenhar células com quebra de linha
          xPos = 20;
          row.forEach((cell, cellIndex) => {
            const align = cellIndex >= row.length - 2 ? 'right' : 'left';
            const text = String(cell);
            const maxWidth = columnWidths[cellIndex] - cellPadding * 2;
            const textLines = doc.splitTextToSize(text, maxWidth);
            
            textLines.forEach((line: string, lineIndex: number) => {
              const textY = y + 5 + (lineIndex * lineHeight);
              if (align === 'right') {
                doc.text(line, xPos + columnWidths[cellIndex] - cellPadding, textY, { align: 'right' });
              } else {
                doc.text(line, xPos + cellPadding, textY);
              }
            });
            
            xPos += columnWidths[cellIndex];
          });

          // Bordas
          doc.setDrawColor(200, 200, 200);
          doc.setLineWidth(0.1);
          doc.rect(20, y, pageWidth - 40, rowHeight);
          
          y += rowHeight;
        });

        return y;
      };

      // Função para desenhar célula com quebra automática de linha
      const desenharCelulaComQuebraLinha = (
        texto: string,
        x: number,
        y: number,
        largura: number,
        alturaMinima: number = 8
      ): number => {
        const maxWidth = largura - 4; // padding de 2 em cada lado
        const lineHeight = 4;
        const cellPadding = 2;
        
        // Quebrar texto em linhas
        const textLines = doc.splitTextToSize(texto, maxWidth);
        const alturaCalculada = Math.max(alturaMinima, textLines.length * lineHeight + cellPadding * 2);
        
        // Desenhar célula
        doc.setDrawColor(200, 200, 200);
        doc.rect(x, y, largura, alturaCalculada);
        
        // Desenhar texto linha por linha
        textLines.forEach((line: string, index: number) => {
          const textY = y + 5 + (index * lineHeight);
          doc.text(line, x + cellPadding, textY);
        });
        
        return alturaCalculada;
      };

      // === CABEÇALHO ===
      // Logo dinâmico
      await addLogoToPDF(doc, empresaAtual?.logo_url, pageWidth - 50, 8, 35, 20);

      // Informações da empresa (lado esquerdo)
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(EMPRESA_INFO.nome, 20, 15);
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.text(`${EMPRESA_INFO.labelIdentificacao}: ${EMPRESA_INFO.cnpj}`, 20, 20);
      doc.text(`Tel: ${EMPRESA_INFO.telefone} | Email: ${EMPRESA_INFO.email}`, 20, 24);

      // Linha vermelha decorativa
      doc.setDrawColor(220, 38, 38);
      doc.setLineWidth(1);
      doc.line(20, 28, pageWidth - 20, 28);

      // Triângulo decorativo
      adicionarDetalheDecorativo();

      // === TÍTULO ===
      yPosition = 40;
      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      const isInvoiceDoc = String(orcamento.observacoes || '').includes('Documento: invoice');
      doc.text(isInvoiceDoc ? (pdfT.invoice || 'INVOICE') : pdfT.commercialProposal, pageWidth / 2, yPosition, { align: "center" });
      
      // Adicionar indicação de revisão no título (se houver)
      if (orcamento.numero_revisao) {
        yPosition += 8;
        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text(`(${pdfT.revision} ${orcamento.numero_revisao})`, pageWidth / 2, yPosition, { align: "center" });
      }
      
      doc.setTextColor(0, 0, 0);

      // === INFORMAÇÕES DO CLIENTE ===
      yPosition = 55;
      
      // Buscar CNPJ do cliente usando cliente_id
      let cnpjCliente = '';
      if (orcamento.cliente_id) {
        const { data: clienteData } = await supabase
          .from('clientes')
          .select('cnpj_cpf')
          .eq('id', orcamento.cliente_id)
          .maybeSingle();
        
        if (clienteData) {
          cnpjCliente = clienteData.cnpj_cpf || '';
        }
      } else if (orcamento.cliente_nome) {
        // Fallback: buscar por nome (para orçamentos antigos)
        const { data: clienteData } = await supabase
          .from('clientes')
          .select('cnpj_cpf')
          .eq('nome', orcamento.cliente_nome)
          .maybeSingle();
        
        if (clienteData) {
          cnpjCliente = clienteData.cnpj_cpf || '';
        }
      }
      
      // Título centralizado "Informações do Cliente"
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 10);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      doc.text(pdfT.clientInfo, pageWidth / 2, yPosition + 7, { align: "center" });
      yPosition += 10;
      
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      
      // Primeira linha: Nº Orçamento + Data
      const colWidth = (pageWidth - 40) / 2;
      
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, colWidth, 8);
      doc.rect(20 + colWidth, yPosition, colWidth, 8);
      
      // Adicionar indicação de revisão no número do orçamento
      const numeroExibicao = orcamento.numero_revisao 
        ? `${orcamento.numero} REV${orcamento.numero_revisao}`
        : orcamento.numero || pdfT.na;
      
      doc.text(`${pdfT.quoteNumber}: ${numeroExibicao}`, 22, yPosition + 5.5);
      doc.text(`${pdfT.date}: ${formatDate(new Date())}`, 22 + colWidth, yPosition + 5.5);
      yPosition += 8;
      
      // Segunda linha: Nome do Cliente com quebra automática
      const alturaCliente = desenharCelulaComQuebraLinha(
        `${pdfT.clientName}: ${orcamento.cliente_nome || pdfT.na}`,
        20,
        yPosition,
        pageWidth - 40
      );
      yPosition += alturaCliente;
      
      // Terceira linha: CNPJ (altura fixa, geralmente curto)
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 8);
      doc.text(`${pdfT.taxId}: ${cnpjCliente || pdfT.na}`, 22, yPosition + 5.5);
      yPosition += 8;

      // Quarta linha: NF de Entrada e Ordem Referência (duas colunas) - sempre exibir
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, colWidth, 8);
      doc.rect(20 + colWidth, yPosition, colWidth, 8);
      
      doc.text(`${pdfT.entryInvoice}: ${orcamento.numero_nota_entrada || pdfT.na}`, 22, yPosition + 5.5);
      doc.text(`${pdfT.referenceOrder}: ${orcamento.ordem_referencia || pdfT.na}`, 22 + colWidth, yPosition + 5.5);
      
      yPosition += 8;

      // === CONDIÇÕES COMERCIAIS ===
      setPdfGridMode(doc, true);
      yPosition += 10;
      
      // Verificar se precisa de nova página
      if (yPosition + 40 > pageHeight - 30) {
        adicionarRodape(currentPage);
        doc.addPage();
        currentPage++;
        yPosition = 20;
      }
      
      // Título centralizado "Condições Comerciais"
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 10);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      doc.text(pdfT.commercialConditions, pageWidth / 2, yPosition + 7, { align: "center" });
      yPosition += 10;
      
      const valorTotal = formatCurrency(Number(orcamento.valor || 0));
      const prazo = orcamento.condicao_pagamento || (orcamento.prazo_pagamento ? `${orcamento.prazo_pagamento} DDL` : (language === 'en' ? 'To be arranged' : 'A combinar'));
      const validade = orcamento.validade_proposta 
        ? `${orcamento.validade_proposta} ${pdfT.days}`
        : `30 ${pdfT.days}`;
      
      const assunto = orcamento.assunto_proposta || orcamento.equipamento || (language === 'en' ? 'REFORM/MAINTENANCE' : 'REFORMA/MANUTENÇÃO');
      const prazoEntrega = orcamento.prazo_entrega || `5 ${pdfT.businessDays}`;
          const garantia = orcamento.garantia === 'sem' 
            ? pdfT.noWarranty
            : orcamento.garantia === '24'
            ? `24 ${pdfT.months}`
            : orcamento.garantia === '12'
            ? `12 ${pdfT.months}`
            : orcamento.garantia === '6'
            ? `6 ${pdfT.months}`
            : `12 ${pdfT.months}`;
      const frete = orcamento.frete || 'CIF';
      
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      
      // Primeira linha: Assunto com quebra automática de linha
      const alturaAssunto = desenharCelulaComQuebraLinha(
        `${pdfT.subject}: ${assunto}`,
        20,
        yPosition,
        pageWidth - 40,
        8
      );
      yPosition += alturaAssunto;
      
      // Segunda linha: Total Value + Payment Terms + Proposal Validity
      const col3Width = (pageWidth - 40) / 3;
      const alturaLinha2 = Math.max(
        desenharCelulaComQuebraLinha(`${pdfT.totalValue}: ${valorTotal}`, 20, yPosition, col3Width, 8),
        desenharCelulaComQuebraLinha(`${pdfT.paymentTerms}: ${prazo}`, 20 + col3Width, yPosition, col3Width, 8),
        desenharCelulaComQuebraLinha(`${pdfT.proposalValidity}: ${validade}`, 20 + col3Width * 2, yPosition, col3Width, 8)
      );
      yPosition += alturaLinha2;
      
      // Terceira linha: Sale Tax + Total with Tax + Delivery Time (apenas para MEC HYDRO)
      const isMecHydroOrc = empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO');
      let alturaLinha3: number;
      if (isMecHydroOrc) {
        const valorNumerico = Number(orcamento.valor || 0);
        const saleTaxRate = 0.085;
        const saleTaxValue = valorNumerico * saleTaxRate;
        const totalWithTax = valorNumerico + saleTaxValue;
        const saleTaxFormatado = formatCurrency(saleTaxValue);
        const totalWithTaxFormatado = formatCurrency(totalWithTax);
        
        alturaLinha3 = Math.max(
          desenharCelulaComQuebraLinha(`${pdfT.saleTax} (8.5%): ${saleTaxFormatado}`, 20, yPosition, col3Width, 8),
          desenharCelulaComQuebraLinha(`${pdfT.totalWithTax}: ${totalWithTaxFormatado}`, 20 + col3Width, yPosition, col3Width, 8),
          desenharCelulaComQuebraLinha(`${pdfT.deliveryTime}: ${prazoEntrega}`, 20 + col3Width * 2, yPosition, col3Width, 8)
        );
      } else {
        alturaLinha3 = Math.max(
          desenharCelulaComQuebraLinha(`${pdfT.deliveryTime}: ${prazoEntrega}`, 20, yPosition, col3Width, 8),
          desenharCelulaComQuebraLinha('', 20 + col3Width, yPosition, col3Width, 8),
          desenharCelulaComQuebraLinha('', 20 + col3Width * 2, yPosition, col3Width, 8)
        );
      }
      yPosition += alturaLinha3;
      
      // Quarta linha: Garantia + Frete
      const alturaLinha4 = Math.max(
        desenharCelulaComQuebraLinha(`${pdfT.warranty}: ${garantia}`, 20, yPosition, col3Width, 8),
        desenharCelulaComQuebraLinha(`${pdfT.freight}: ${frete}`, 20 + col3Width, yPosition, col3Width, 8),
        desenharCelulaComQuebraLinha('', 20 + col3Width * 2, yPosition, col3Width, 8)
      );
      yPosition += alturaLinha4;
      setPdfGridMode(doc, false);

      // === LAUDO TÉCNICO ===
      const textoObservacoes = (laudoTecnicoOrdem && laudoTecnicoOrdem.trim())
        ? laudoTecnicoOrdem.trim()
        : (orcamento.descricao || '').trim();
      if (textoObservacoes) {
        yPosition += 10;
        
        // Verificar se precisa de nova página
        if (yPosition + 40 > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        // Título do laudo técnico no idioma do orçamento
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text(language === 'pt-BR' ? 'LAUDO TÉCNICO' : language === 'es' ? 'INFORME TÉCNICO' : 'TECHNICAL REPORT', 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 5;
        
        // Caixa com as observações
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        
        const maxWidth = pageWidth - 44; // 20 margem esquerda + 20 margem direita + 4 padding
        const observacoesText = textoObservacoes;
        const observacoesLines = doc.splitTextToSize(observacoesText, maxWidth);
        
        const lineHeight = 5;
        const boxPadding = 5;
        const boxHeight = (observacoesLines.length * lineHeight) + (boxPadding * 2);
        
        // Verificar se a caixa completa cabe na página
        if (yPosition + boxHeight > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        // Desenhar caixa
        doc.setDrawColor(200, 200, 200);
        doc.setFillColor(250, 250, 250);
        doc.rect(20, yPosition, pageWidth - 40, boxHeight, 'FD');
        
        // Adicionar texto das observações
        let textY = yPosition + boxPadding + 4;
        observacoesLines.forEach((line: string) => {
          doc.text(line, 22, textY);
          textY += lineHeight;
        });
        
        yPosition += boxHeight + 2;
      }

      // === DADOS TÉCNICOS DO EQUIPAMENTO ===
      if (dadosTecnicos) {
        const temDadosTecnicos = Object.values(dadosTecnicos).some(v => v && String(v).trim() !== '');
        
        if (temDadosTecnicos) {
          yPosition += 5;
          
          // Verificar se precisa de nova página
          if (yPosition + 50 > pageHeight - 30) {
            adicionarRodape(currentPage);
            doc.addPage();
            currentPage++;
            yPosition = 20;
          }
          
          // Título centralizado com fundo cinza
          doc.setFillColor(220, 220, 220);
          doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
          doc.setFontSize(12);
          doc.setFont("helvetica", "bold");
          doc.setTextColor(0, 0, 0);
          doc.text(language === 'en' ? 'Technical Equipment Data' : 'Dados Técnicos do Equipamento', 
                   pageWidth / 2, yPosition + 7, { align: "center" });
          yPosition += 12;
          
          // Coletar campos preenchidos
          const camposTecnicos: { label: string; valor: string }[] = [];
          if (dadosTecnicos.pressaoTrabalho) camposTecnicos.push({ label: language === 'en' ? 'Working Pressure' : 'Pressão de Trabalho', valor: dadosTecnicos.pressaoTrabalho });
          if (dadosTecnicos.camisa) camposTecnicos.push({ label: language === 'en' ? 'Bore (Ø)' : 'Camisa (Ø)', valor: dadosTecnicos.camisa });
          if (dadosTecnicos.hasteComprimento) camposTecnicos.push({ label: language === 'en' ? 'Rod (Ø x Length)' : 'Haste (Ø x Comp.)', valor: dadosTecnicos.hasteComprimento });
          if (dadosTecnicos.curso) camposTecnicos.push({ label: language === 'en' ? 'Stroke' : 'Curso', valor: dadosTecnicos.curso });
          if (dadosTecnicos.categoriaEquipamento) camposTecnicos.push({ label: language === 'en' ? 'Category' : 'Categoria', valor: dadosTecnicos.categoriaEquipamento });
          if (dadosTecnicos.conexaoA) camposTecnicos.push({ label: language === 'en' ? 'Connection A' : 'Conexão A', valor: dadosTecnicos.conexaoA });
          if (dadosTecnicos.conexaoB) camposTecnicos.push({ label: language === 'en' ? 'Connection B' : 'Conexão B', valor: dadosTecnicos.conexaoB });
          if (dadosTecnicos.temperaturaTrabalho) camposTecnicos.push({ label: language === 'en' ? 'Working Temperature' : 'Temp. Trabalho', valor: dadosTecnicos.temperaturaTrabalho });
          if (dadosTecnicos.fluidoTrabalho) camposTecnicos.push({ label: language === 'en' ? 'Working Fluid' : 'Fluido Trabalho', valor: dadosTecnicos.fluidoTrabalho });
          if (dadosTecnicos.localInstalacao) camposTecnicos.push({ label: language === 'en' ? 'Installation Location' : 'Local Instalação', valor: dadosTecnicos.localInstalacao });
          if (dadosTecnicos.potencia) camposTecnicos.push({ label: language === 'en' ? 'Power' : 'Potência', valor: dadosTecnicos.potencia });
          if (dadosTecnicos.ambienteTrabalho) camposTecnicos.push({ label: language === 'en' ? 'Work Environment' : 'Ambiente Trabalho', valor: dadosTecnicos.ambienteTrabalho });

          // Traduzir os VALORES dos dados técnicos (ex.: "outros" -> "others", "comum" -> "common")
          if (language !== 'pt-BR') {
            camposTecnicos.forEach(campo => {
              campo.valor = translateTerm(campo.valor, language);
            });
          }

          // Renderizar em grid de 3 colunas
          const col3Width = (pageWidth - 40) / 3;
          doc.setFontSize(9);
          
          for (let i = 0; i < camposTecnicos.length; i += 3) {
            // Verificar se precisa de nova página
            if (yPosition + 10 > pageHeight - 30) {
              adicionarRodape(currentPage);
              doc.addPage();
              currentPage++;
              yPosition = 20;
            }
            
            doc.setDrawColor(200, 200, 200);
            
            // Primeira coluna
            if (camposTecnicos[i]) {
              doc.rect(20, yPosition, col3Width, 8);
              doc.setFont("helvetica", "bold");
              doc.text(`${camposTecnicos[i].label}:`, 22, yPosition + 5.5);
              const labelWidth = doc.getTextWidth(`${camposTecnicos[i].label}: `);
              doc.setFont("helvetica", "normal");
              doc.text(camposTecnicos[i].valor, 22 + labelWidth, yPosition + 5.5);
            }
            
            // Segunda coluna
            if (camposTecnicos[i + 1]) {
              doc.rect(20 + col3Width, yPosition, col3Width, 8);
              doc.setFont("helvetica", "bold");
              doc.text(`${camposTecnicos[i + 1].label}:`, 22 + col3Width, yPosition + 5.5);
              const labelWidth = doc.getTextWidth(`${camposTecnicos[i + 1].label}: `);
              doc.setFont("helvetica", "normal");
              doc.text(camposTecnicos[i + 1].valor, 22 + col3Width + labelWidth, yPosition + 5.5);
            }
            
            // Terceira coluna
            if (camposTecnicos[i + 2]) {
              doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
              doc.setFont("helvetica", "bold");
              doc.text(`${camposTecnicos[i + 2].label}:`, 22 + col3Width * 2, yPosition + 5.5);
              const labelWidth = doc.getTextWidth(`${camposTecnicos[i + 2].label}: `);
              doc.setFont("helvetica", "normal");
              doc.text(camposTecnicos[i + 2].valor, 22 + col3Width * 2 + labelWidth, yPosition + 5.5);
            }
            
            yPosition += 8;
          }
          
          yPosition += 5;
        }
      }

      // === PEÇAS NECESSÁRIAS ===
      if (pecas.length > 0) {
        yPosition += 10;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text(pdfT.requiredParts, 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 5;

        const pecasRows = pecas.map(item => {
          const valorUnit = Number(item.valor_unitario || 0);
          const valorTot = Number(item.valor_total || 0);
          return [
            item.codigo || '-',
            item.descricao || '-',
            Number(item.quantidade || 0).toFixed(0),
            valorUnit > 0 ? formatCurrency(valorUnit) : '',
            valorTot > 0 ? formatCurrency(valorTot) : ''
          ];
        });

        yPosition = criarTabela(
          [pdfT.code, pdfT.description, pdfT.qty, pdfT.unitPrice, pdfT.total],
          pecasRows,
          yPosition,
          [20, 60, 15, 25, 25]
        );

        // Total de Peças em box
        const totalPecas = pecas.reduce((acc, item) => acc + Number(item.valor_total || 0), 0);
        if (yPosition + 10 > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(pdfT.partsTotal, boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalPecasTexto = totalPecas > 0 ? formatCurrency(totalPecas) : '';
        doc.text(totalPecasTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
        
        yPosition += 10;
      }

      // === SERVIÇOS A EXECUTAR ===
      if (servicos.length > 0) {
        yPosition += 10;
        
        // Verificar se precisa de nova página
        if (yPosition + 30 > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text(pdfT.servicesToPerform, 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 5;

        const servicosRows = servicos.map(item => {
          const valorUnit = Number(item.valor_unitario || 0);
          const valorTot = Number(item.valor_total || 0);
          return [
            item.codigo || '-',
            item.descricao || '-',
            Number(item.quantidade || 0).toFixed(0),
            valorUnit > 0 ? formatCurrency(valorUnit) : '',
            valorTot > 0 ? formatCurrency(valorTot) : ''
          ];
        });

        yPosition = criarTabela(
          [pdfT.code, pdfT.description, pdfT.qty, pdfT.unitPrice, pdfT.total],
          servicosRows,
          yPosition,
          [20, 60, 15, 25, 25]
        );

        // Total de Serviços em box
        const totalServicos = servicos.reduce((acc, item) => acc + Number(item.valor_total || 0), 0);
        if (yPosition + 10 > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(pdfT.servicesTotal, boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalServicosTexto = totalServicos > 0 ? formatCurrency(totalServicos) : '';
        doc.text(totalServicosTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
        
        yPosition += 10;
      }

      // === USINAGEM NECESSÁRIA ===
      if (usinagem.length > 0) {
        yPosition += 10;
        
        // Verificar se precisa de nova página
        if (yPosition + 30 > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text(pdfT.requiredMachining, 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 5;

        const usinagemRows = usinagem.map(item => {
          const valorUnit = Number(item.valor_unitario || 0);
          const valorTot = Number(item.valor_total || 0);
          return [
            item.codigo || '-',
            item.descricao || '-',
            Number(item.quantidade || 0).toFixed(0),
            valorUnit > 0 ? formatCurrency(valorUnit) : '',
            valorTot > 0 ? formatCurrency(valorTot) : ''
          ];
        });

        yPosition = criarTabela(
          [pdfT.code, pdfT.description, pdfT.qty, pdfT.unitPrice, pdfT.total],
          usinagemRows,
          yPosition,
          [20, 60, 15, 25, 25]
        );

        // Total de Usinagem em box
        const totalUsinagem = usinagem.reduce((acc, item) => acc + Number(item.valor_total || 0), 0);
        if (yPosition + 10 > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }
        
        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(pdfT.machiningTotal, boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalUsinagemTexto = totalUsinagem > 0 ? formatCurrency(totalUsinagem) : '';
        doc.text(totalUsinagemTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
        
        yPosition += 10;
      }

      // === FOTOS (se houver) ===
      if (fotosData.length > 0) {
        // Adicionar espaçamento antes das fotos
        yPosition += 10;
        
        const alturaLinhaFotoCalc = 75; // altura da foto + legenda
        const espacoMinimoFotos = 20 + alturaLinhaFotoCalc; // título + uma linha de fotos
        
        // Verificar se há espaço suficiente na página atual
        if (yPosition + espacoMinimoFotos > pageHeight - 30) {
          adicionarRodape(currentPage);
          doc.addPage();
          currentPage++;
          yPosition = 20;
        }

        doc.setFontSize(16);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text(pdfT.equipmentPhotos, pageWidth / 2, yPosition, { align: "center" });
        doc.setTextColor(0, 0, 0);
        yPosition += 15;

        // Função para processar imagem com compressão para PDF
        const processarImagem = (img: HTMLImageElement): string => {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) return img.src;
          
          // Comprimir imagem: máximo 800x600 pixels
          const maxWidth = 800;
          const maxHeight = 600;
          let width = img.naturalWidth;
          let height = img.naturalHeight;
          
          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          
          canvas.width = width;
          canvas.height = height;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'medium';
          ctx.drawImage(img, 0, 0, width, height);
          
          // Qualidade 0.6 para menor tamanho de arquivo
          return canvas.toDataURL('image/jpeg', 0.6);
        };

        const maxFotoWidth = 80;
        const maxFotoHeight = 55;
        const espacoHorizontal = 10;
        const espacoVertical = 20; // Espaço para legendas
        const alturaLinhaFoto = maxFotoHeight + espacoVertical;

        // Grade 2x2
        for (let i = 0; i < fotosData.length; i += 4) {
          if (i > 0) {
            adicionarRodape(currentPage);
            doc.addPage();
            currentPage++;
            yPosition = 30;
          }

          const fotosPagina = fotosData.slice(i, i + 4);
          for (let j = 0; j < fotosPagina.length; j++) {
            const col = j % 2;
            const row = Math.floor(j / 2);
            const xPos = 20 + col * (maxFotoWidth + espacoHorizontal);
            const yPos = yPosition + row * alturaLinhaFoto;

            try {
              await new Promise<void>((resolve) => {
                const img = new Image();
                img.crossOrigin = "anonymous";
                img.onload = () => {
                  // Processar imagem via canvas para corrigir orientação
                  const imagemProcessada = processarImagem(img);
                  
                  const imgAspectRatio = img.naturalWidth / img.naturalHeight;
                  const maxAspectRatio = maxFotoWidth / maxFotoHeight;
                  
                  let finalWidth = maxFotoWidth;
                  let finalHeight = maxFotoHeight;
                  
                  if (imgAspectRatio > maxAspectRatio) {
                    finalHeight = maxFotoWidth / imgAspectRatio;
                  } else {
                    finalWidth = maxFotoHeight * imgAspectRatio;
                  }
                  
                  const xOffset = (maxFotoWidth - finalWidth) / 2;
                  const yOffset = (maxFotoHeight - finalHeight) / 2;
                  
                  doc.addImage(imagemProcessada, 'JPEG', xPos + xOffset, yPos + yOffset, finalWidth, finalHeight);
                  
                  // Adicionar legenda abaixo da foto se existir
                  if (fotosPagina[j].legenda) {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(8);
                    doc.setTextColor(80, 80, 80);
                    
                    const legendaY = yPos + maxFotoHeight + 5;
                    const legendaTexto = fotosPagina[j].legenda.length > 60 
                      ? fotosPagina[j].legenda.substring(0, 57) + '...' 
                      : fotosPagina[j].legenda;
                    doc.text(legendaTexto, xPos + (maxFotoWidth / 2), legendaY, { 
                      align: 'center',
                      maxWidth: maxFotoWidth - 4
                    });
                    
                    doc.setTextColor(0, 0, 0);
                  }
                  
                  resolve();
                };
                img.onerror = () => resolve();
                img.src = fotosPagina[j].arquivo_url;
              });
            } catch (error) {
              console.error('Erro ao carregar imagem:', error);
            }
          }
        }
      }

      // Rodapé da última página
      adicionarRodape(currentPage);

      // Salvar PDF com indicação de revisão no nome
      const nomeArquivo = orcamento.numero_revisao
        ? `${language?.startsWith?.('pt') ? 'Orcamento' : 'Quote'} ${numeroOrcamentoParaArquivo(orcamento.numero)} REV${orcamento.numero_revisao}.pdf`
        : `${language?.startsWith?.('pt') ? 'Orcamento' : 'Quote'} ${numeroOrcamentoParaArquivo(orcamento.numero)}.pdf`;
      
      doc.save(nomeArquivo);
      toast.success(pdfT.pdfSuccess);
    } catch (error) {
      print?.close();
      console.error('Erro ao gerar PDF:', error);
      toast.error(t('pdf.pdfError'));
    }
  };


  const getStatusColor = (status: string) => {
    switch (status) {
      case "pendente":
        return "bg-warning-light text-warning border-warning/20";
      case "aprovado":
        return "bg-success-light text-success border-success/20";
      case "rejeitado":
        return "bg-destructive-light text-destructive border-destructive/20";
      default:
        return "bg-secondary-light text-secondary border-secondary/20";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "pendente":
        return t('orcamentos.pending');
      case "aprovado":
        return t('orcamentos.approved');
      case "rejeitado":
        return t('orcamentos.rejected');
      default:
        return status;
    }
  };

  return (
    <AppLayout>
      <div className="container mx-auto py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t('orcamentos.title')}</h1>
            <p className="text-muted-foreground">
              {t('orcamentos.subtitle')}
            </p>
          </div>
          
          <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                {t('orcamentos.new')}
              </Button>
            </SheetTrigger>
            <SheetContent className="sm:max-w-2xl">
              <SheetHeader>
                <SheetTitle>{t('orcamentos.createNewQuote')}</SheetTitle>
              </SheetHeader>
              
              <div className="py-6 space-y-6">
                <Card className="cursor-pointer hover:shadow-md transition-smooth border-2 hover:border-primary/20" onClick={handleCreateNewOrcamento}>
                  <CardHeader className="pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <Plus className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{t('orcamentos.blankQuote')}</CardTitle>
                        <CardDescription>
                          {t('orcamentos.createFromScratch')}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                </Card>

                <Card className="cursor-pointer hover:shadow-md transition-smooth border-2 hover:border-primary/20" onClick={() => { setIsSheetOpen(false); navigate('/orcamentos/precificacao'); }}>
                  <CardHeader className="pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <Calculator className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO') ? 'Pricing' : companyUiText("Precificação")}</CardTitle>
                        <CardDescription>
                          {empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO') ? 'Price estimate without creating a quote' : companyUiText("Estimativa de preço sem criar orçamento")}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                </Card>

                <Card className="border-2">
                  <CardHeader className="pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-accent/10 rounded-lg">
                        <Copy className="h-5 w-5 text-accent" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{t('orcamentos.basedOnOrder')}</CardTitle>
                        <CardDescription>
                          {t('orcamentos.createBasedOnOrder')}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="search-ordem">{t('orcamentos.searchOrder')}</Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="search-ordem"
                          placeholder={t('orcamentos.searchOrderPlaceholder')}
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t('orcamentos.selectOrderLabel')}</Label>
                      <Select onValueChange={(value) => setSelectedOrdemServico(ordensFiltered.find(o => o.id === value))}>
                        <SelectTrigger>
                          <SelectValue placeholder={t('orcamentos.selectOrderPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {ordensFiltered.length > 0 ? (
                            ordensFiltered.map((ordem) => {
                              const statusLower = (ordem.status || '').toLowerCase();
                              const isFinalizada = ['finalizado', 'finalizada', 'concluido', 'concluída', 'concluida', 'entregue'].includes(statusLower);
                              return (
                                <SelectItem key={ordem.id} value={ordem.id}>
                                  <div className="flex flex-col">
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium">{ordem.recebimentos?.numero_ordem || ordem.numero_ordem}</span>
                                      {isFinalizada && (
                                        <Badge variant="outline" className="text-[10px] py-0 h-4 border-amber-500 text-amber-600 bg-amber-50 dark:bg-amber-950/30">
                                          
                                          <CompanyText text={"Finalizada"} />
                                        </Badge>
                                      )}
                                    </div>
                                    <span className="text-sm text-muted-foreground">
                                      {ordem.cliente_nome} - {ordem.equipamento}
                                    </span>
                                  </div>
                                </SelectItem>
                              );
                            })
                          ) : (
                            <SelectItem value="no-ordens" disabled>
                              <div className="text-center text-muted-foreground">
                                <FileText className="h-4 w-4 mx-auto mb-1 opacity-50" />
                                <p>{t('orcamentos.noOrdersFound')}</p>
                              </div>
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedOrdemServico && (
                      (() => {
                        const statusLower = (selectedOrdemServico.status || '').toLowerCase();
                        const isFinalizada = ['finalizado', 'finalizada', 'concluido', 'concluída', 'concluida', 'entregue'].includes(statusLower);
                        return (
                          <>
                            <div className="p-3 bg-accent/5 rounded-lg border">
                              <div className="space-y-1">
                                <div className="font-medium text-sm">{selectedOrdemServico.recebimentos?.numero_ordem || selectedOrdemServico.numero_ordem}</div>
                                <div className="text-sm text-muted-foreground">{selectedOrdemServico.cliente_nome}</div>
                                <div className="text-xs text-muted-foreground">{selectedOrdemServico.equipamento}</div>
                                <Badge
                                  variant="outline"
                                  className={`text-xs mt-2 ${isFinalizada ? 'border-amber-500 text-amber-600 bg-amber-50 dark:bg-amber-950/30' : ''}`}
                                >
                                  {selectedOrdemServico.status}
                                </Badge>
                              </div>
                            </div>
                            {isFinalizada && (
                              <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 text-sm flex items-start gap-2">
                                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                                <div>
                                  <strong><CompanyText text={"Esta ordem já foi finalizada."} /></strong>  <CompanyText text={"Você ainda pode criar um novo orçamento baseado nela — uma confirmação será exibida ao continuar."} />
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()
                    )}

                    <Button 
                      onClick={handleCreateOrcamentoFromOrdemServico}
                      disabled={!selectedOrdemServico}
                      className="w-full"
                    >
                      {t('orcamentos.createFromOrderButton')}
                    </Button>
                  </CardContent>
                </Card>

                <Card className="border-2">
                  <CardHeader className="pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-secondary/50 rounded-lg">
                        <Copy className="h-5 w-5 text-secondary-foreground" />
                      </div>
                      <div>
                        <CardTitle className="text-lg"><CompanyText text={"Copiar de Orçamento Existente"} /></CardTitle>
                        <CardDescription>
                          
                          <CompanyText text={"Copiar peças, serviços, usinagem e fotos de um orçamento existente"} />
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="search-orcamento-copia"><CompanyText text={"Buscar orçamento"} /></Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="search-orcamento-copia"
                          placeholder={companyUiText("Buscar por número, cliente ou equipamento...")}
                          value={searchTermOrcamento}
                          onChange={(e) => setSearchTermOrcamento(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label><CompanyText text={"Selecionar orçamento"} /></Label>
                      <Select onValueChange={(value) => setSelectedOrcamentoCopia(orcamentos.find(o => o.id === value))}>
                        <SelectTrigger>
                          <SelectValue placeholder={companyUiText("Selecione um orçamento...")} />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {orcamentosParaCopia.length > 0 ? (
                            orcamentosParaCopia.map((orc) => (
                              <SelectItem key={orc.id} value={orc.id}>
                                <div className="flex flex-col">
                                  <span className="font-medium">{orc.numero}</span>
                                  <span className="text-sm text-muted-foreground">
                                    {orc.cliente_nome} - {orc.equipamento}
                                  </span>
                                </div>
                              </SelectItem>
                            ))
                          ) : (
                            <SelectItem value="no-orc" disabled>
                              <div className="text-center text-muted-foreground">
                                <FileText className="h-4 w-4 mx-auto mb-1 opacity-50" />
                                <p><CompanyText text={"Nenhum orçamento encontrado"} /></p>
                              </div>
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedOrcamentoCopia && (
                      <div className="p-3 bg-secondary/10 rounded-lg border">
                        <div className="space-y-1">
                          <div className="font-medium text-sm">{selectedOrcamentoCopia.numero}</div>
                          <div className="text-sm text-muted-foreground">{selectedOrcamentoCopia.cliente_nome}</div>
                          <div className="text-xs text-muted-foreground">{selectedOrcamentoCopia.equipamento}</div>
                          <Badge variant="outline" className="text-xs mt-2">
                            {selectedOrcamentoCopia.status}
                          </Badge>
                        </div>
                      </div>
                    )}

                    <Button 
                      onClick={handleCopiarDeOrcamento}
                      disabled={!selectedOrcamentoCopia || carregandoCopia}
                      className="w-full"
                    >
                      {carregandoCopia ? companyUiText("Carregando...") : companyUiText("Criar orçamento com dados copiados")}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {/* Filtros de período dos cards */}
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <Select value={filtroAnoCards} onValueChange={setFiltroAnoCards}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder={companyUiText("Ano")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos"><CompanyText text={"Todos os anos"} /></SelectItem>
              {anosDisponiveisCards.map(ano => (
                <SelectItem key={ano} value={String(ano)}>{ano}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filtroMesCards} onValueChange={setFiltroMesCards}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder={companyUiText("Mês")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos"><CompanyText text={"Todos os meses"} /></SelectItem>
              {['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'].map((mes, i) => (
                <SelectItem key={i} value={String(i)}>{mes}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Cards de Métricas */}
        <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-4", isUSCompany ? "lg:grid-cols-6" : "lg:grid-cols-4")}>
          {/* Sales Tax total across existing quotes */}
          {isUSCompany && (
          <div
            role="button"
            onClick={() => navigate('/orcamentos/sales-tax')}
            title="Open monthly sales tax report"
            className="group rounded-2xl border border-border/50
                       bg-card/40 p-5 shadow-lg
                       transition-all duration-300 ease-in-out
                       hover:border-border hover:bg-card/60
                       hover:-translate-y-1 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">Sales Tax</h3>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold tracking-tighter text-primary">
                {salesTaxSummary.total.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {salesTaxSummary.count} {t('orcamentos.quotes')}
              </p>
            </div>
          </div>
          )}

          {/* Invoices a receber */}
          <div
            role="button"
            onClick={() => setFiltroAReceber(v => !v)}
            title={language === 'en' ? 'Click to show only unpaid invoices' : companyUiText("Clique para ver só invoices a receber")}
            className={cn("group rounded-2xl border p-5 shadow-lg", filtroAReceber ? "border-primary bg-primary/10" : "border-border/50 bg-card/40", "transition-all duration-300 hover:-translate-y-1 cursor-pointer")}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">{language === 'en' ? 'To Be Received' : companyUiText("A Receber")}</h3>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold tracking-tighter text-primary">
                {aReceberSummary.total.toLocaleString(isUSCompany ? 'en-US' : 'pt-BR', { style: 'currency', currency: isUSCompany ? 'USD' : 'BRL' })}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {aReceberSummary.count} {language === 'en' ? 'unpaid invoices' : companyUiText("invoices não recebidos")}
              </p>
            </div>
          </div>

          {/* Valor Total Aguardando Aprovação */}
          <div
            className="group rounded-2xl border border-border/50
                       bg-card/40 p-5 shadow-lg
                       transition-all duration-300 ease-in-out
                       hover:border-border hover:bg-card/60
                       hover:-translate-y-1 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">{t('orcamentos.awaitingApproval')}</h3>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div className="flex flex-col">
                <p className="text-2xl font-bold tracking-tighter text-success">
                  {aguardandoTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {aguardandoCount} {t('orcamentos.quotes')}
                </p>
              </div>
              <div className="h-12 w-28">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartDataCards.aguardando}
                    margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient id="gradient-aguardando" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{
                        stroke: 'hsl(var(--border))',
                        strokeWidth: 1,
                        strokeDasharray: '3 3',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                      fillOpacity={1}
                      fill="url(#gradient-aguardando)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Valor Total Aprovados */}
          <div
            className="group rounded-2xl border border-border/50
                       bg-card/40 p-5 shadow-lg
                       transition-all duration-300 ease-in-out
                       hover:border-border hover:bg-card/60
                       hover:-translate-y-1 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">{t('orcamentos.approved')}</h3>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div className="flex flex-col">
                <p className="text-2xl font-bold tracking-tighter text-success">
                  {aprovadosTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {aprovadosCount} {t('orcamentos.quotes')}
                </p>
              </div>
              <div className="h-12 w-28">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartDataCards.aprovados}
                    margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient id="gradient-aprovados" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{
                        stroke: 'hsl(var(--border))',
                        strokeWidth: 1,
                        strokeDasharray: '3 3',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                      fillOpacity={1}
                      fill="url(#gradient-aprovados)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Valor Total Finalizados (empresa americana) */}
          {isUSCompany && (
          <div
            className="group rounded-2xl border border-border/50
                       bg-card/40 p-5 shadow-lg
                       transition-all duration-300 ease-in-out
                       hover:border-border hover:bg-card/60
                       hover:-translate-y-1 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">{t('orcamentos.finalized')}</h3>
              <FileCheck className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div className="flex flex-col">
                <p className="text-2xl font-bold tracking-tighter text-success">
                  {finalizadosTotal.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
                </p>
                 <p className="text-xs text-muted-foreground mt-1">
                  {finalizadosCount} {t('orcamentos.quotes')}
                </p>
              </div>
              <div className="h-12 w-28">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={finalizadosChartData}
                    margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient id="gradient-finalizados" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{
                        stroke: 'hsl(var(--border))',
                        strokeWidth: 1,
                        strokeDasharray: '3 3',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                      fillOpacity={1}
                      fill="url(#gradient-finalizados)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          )}

          {/* Contagem Total Anual */}
          <div
            className="group rounded-2xl border border-border/50
                       bg-card/40 p-5 shadow-lg
                       transition-all duration-300 ease-in-out
                       hover:border-border hover:bg-card/60
                       hover:-translate-y-1 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">{t('orcamentos.totalYear')}</h3>
              <FileCheck className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div className="flex flex-col">
                <p className="text-2xl font-bold tracking-tighter text-success">
                  {totalAnualCount}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t('orcamentos.quotesInYear')} {new Date().getFullYear()}
                </p>
              </div>
              <div className="h-12 w-28">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartDataCards.totalAnual}
                    margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient id="gradient-total" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--warning))" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="hsl(var(--warning))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      content={<CustomTooltipCount />}
                      cursor={{
                        stroke: 'hsl(var(--border))',
                        strokeWidth: 1,
                        strokeDasharray: '3 3',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="hsl(var(--warning))"
                      strokeWidth={2}
                      dot={false}
                      fillOpacity={1}
                      fill="url(#gradient-total)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Card de Filtros */}
        <Card className="mb-4">
          <CardContent className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Filtro por Data Início */}
              <div className="space-y-2">
                <Label htmlFor="data-inicio">{t('common.startDate')}</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      id="data-inicio"
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !dataInicio && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dataInicio ? format(dataInicio, "PPP", { locale: ptBR }) : t('orcamentos.select')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={dataInicio}
                      onSelect={setDataInicio}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {/* Filtro por Data Fim */}
              <div className="space-y-2">
                <Label htmlFor="data-fim">{t('common.endDate')}</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      id="data-fim"
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !dataFim && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dataFim ? format(dataFim, "PPP", { locale: ptBR }) : t('orcamentos.select')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={dataFim}
                      onSelect={setDataFim}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {/* Filtro por Cliente */}
              <div className="space-y-2">
                <Label htmlFor="filtro-cliente">{t('common.client')}</Label>
                <Input
                  id="filtro-cliente"
                  placeholder={t('orcamentos.clientName')}
                  value={filtroCliente}
                  onChange={(e) => setFiltroCliente(e.target.value)}
                />
              </div>

              {/* Filtro por Número */}
              <div className="space-y-2">
                <Label htmlFor="filtro-numero">{t('orcamentos.quoteNumber')}</Label>
                <Input
                  id="filtro-numero"
                  placeholder={t('orcamentos.exampleNumber')}
                  value={filtroNumero}
                  onChange={(e) => setFiltroNumero(e.target.value)}
                />
              </div>

              {/* Filtro por Ordem Referenciada */}
              <div className="space-y-2">
                <Label htmlFor="filtro-ordem-ref"><CompanyText text={"OS Vinculada"} /></Label>
                <Input
                  id="filtro-ordem-ref"
                  placeholder="Ex: MH-029-26"
                  value={filtroOrdemReferencia}
                  onChange={(e) => setFiltroOrdemReferencia(e.target.value)}
                />
              </div>
            </div>

            {/* Botão para Limpar Filtros */}
            {(dataInicio || dataFim || filtroCliente || filtroNumero || filtroOrdemReferencia) && (
              <div className="mt-4 flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDataInicio(undefined);
                    setDataFim(undefined);
                    setFiltroCliente("");
                    setFiltroNumero("");
                    setFiltroOrdemReferencia("");
                  }}
                >
                  <X className="h-4 w-4 mr-2" />
                  {t('common.clearFilters')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {filtroAReceber && (
          <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-4 py-2 text-sm">
            <span>{language === 'en' ? 'Showing only unpaid invoices (Finalized tab)' : companyUiText("Mostrando só invoices a receber (aba Finalizado)")}</span>
            <Button size="sm" variant="ghost" onClick={() => setFiltroAReceber(false)}>{language === 'en' ? 'Clear' : companyUiText("Limpar")}</Button>
          </div>
        )}
        <Tabs defaultValue="pendente" className="space-y-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="pendente">{t('orcamentos.awaitingApproval')}</TabsTrigger>
            <TabsTrigger value="aprovado">{t('orcamentos.approved')}</TabsTrigger>
            <TabsTrigger value="finalizado">{t('orcamentos.finalized')}</TabsTrigger>
            <TabsTrigger value="rejeitado">{t('orcamentos.rejected')}</TabsTrigger>
          </TabsList>

          <TabsContent value="pendente" className="space-y-4">
            {aplicarFiltros(orcamentos.filter(o => o.status === 'pendente')).length > 0 ? (
              aplicarFiltros(orcamentos.filter(o => o.status === 'pendente')).map((item) => (
                <Card key={item.id} className="hover:shadow-md transition-smooth">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-foreground">
                            {isUSCompany ? (<button type="button" onClick={() => editarOrcamento(item)} className="hover:underline hover:text-primary text-left" title="Edit">{t('orcamentos.quote')} #{item.numero}</button>) : <>{t('orcamentos.quote')} #{item.numero}</>}
                          </h3>
                          <Badge className={getStatusColor(item.status)}>
                            {getStatusText(item.status)}
                          </Badge>
                          {isUSCompany && <EmailSentBadge quote={item} language={language} />}
                          {isUSCompany && <DeliverySignatureBadges orders={item.ordens_vinculadas} quote={item} language={language} />}
                          {item.ordens_vinculadas && item.ordens_vinculadas.length > 0 && (
                            item.ordens_vinculadas.map((ordem: any) => (
                              <Badge key={ordem.id} variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                                OS: {ordem.numero_ordem}
                              </Badge>
                            ))
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p><span className="font-medium">{t('orcamentos.client')}:</span> {item.cliente_nome}</p>
                          <p><span className="font-medium">{t('pdf.subject')}:</span> {item.assunto_proposta || item.equipamento}</p>
                          {(() => {
                            const { value, urgencyFee: urg, salesTax } = quoteCardValues(item, empresaAtual?.nome);
                            const money = (amount: number) => amount.toLocaleString(isUSCompany ? 'en-US' : 'pt-BR', { style: 'currency', currency: isUSCompany ? 'USD' : 'BRL' });
                            return (
                              <>
                                <p><span className="font-medium">{t('orcamentos.value')}:</span> {money(value)}{urg > 0 && <span className="text-xs text-muted-foreground ml-1">(+{Number(item.urgency_fee_percentual)}<CompanyText text={"% urg.)"} /></span>}</p>
                                {isUSCompany && <p><span className="font-medium">Sales Tax:</span> {money(salesTax)}</p>}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleVincularOrdens(item)}
                          title={t('orcamentos.linkOrders')}
                        >
                          <Link2 className="h-4 w-4" />
                        </Button>
                        <DeleteQuoteButton language={language} onClick={() => setQuoteParaExcluir(item)} />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copiarOrcamento(item)}
                          title={t('orcamentos.copyQuote')}
                          disabled={copiando}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => abrirPrecificacao(item)}
                          title={language === 'en' ? 'Pricing' : language === 'es' ? 'Precificación' : companyUiText("Precificação")}
                        >
                          <DollarSign className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => editarOrcamento(item)}
                          title={language === 'en' ? 'Edit' : language === 'es' ? companyUiText("Editar") : companyUiText("Editar")}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setSupplierQuote(item)} title={language === 'en' ? 'Send parts to suppliers' : companyUiText("Enviar peças aos fornecedores")} aria-label={language === 'en' ? 'Send parts to suppliers' : companyUiText("Enviar peças aos fornecedores")}><Truck className="h-4 w-4 mr-1" />{language === 'en' ? 'Parts' : companyUiText("Peças")}</Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEmailQuote(item)}
                          title={companyUiText("Enviar por e-mail")}
                        >
                          <Mail className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => gerarPDFOrcamento(item, language)}
                          title={t('novoOrcamento.exportPdf')}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => gerarPDFOrcamento(item, language, true)} title={language === 'en' ? 'Print' : companyUiText("Imprimir")} aria-label={language === 'en' ? 'Print' : companyUiText("Imprimir")}><Printer className="h-4 w-4" /></Button>
                        <Button
                          size="sm"
                          onClick={() => handleReprovarOrcamento(item.id)}
                          className="bg-red-600 hover:bg-red-700 text-white"
                          title={language === 'en' ? 'Reject quote' : language === 'es' ? 'Rechazar presupuesto' : companyUiText("Reprovar orçamento")}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleAprovarOrcamento(item)}
                          className="bg-green-600 hover:bg-green-700 text-white"
                          title={language === 'en' ? 'Approve' : language === 'es' ? 'Aprobar' : companyUiText("Aprovar")}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    {t('orcamentos.noQuotesAwaitingApproval')}
                  </h3>
                  <p className="text-muted-foreground">
                    {t('orcamentos.noQuotesPending')}
                  </p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="aprovado" className="space-y-4">
            {aplicarFiltros(orcamentos.filter(o => o.status === 'aprovado' || o.status === 'faturamento')).length > 0 ? (
              aplicarFiltros(orcamentos.filter(o => o.status === 'aprovado' || o.status === 'faturamento')).map((item) => (
                <Card key={item.id} className="hover:shadow-md transition-smooth">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-foreground">
                            {isUSCompany ? (<button type="button" onClick={() => editarOrcamento(item)} className="hover:underline hover:text-primary text-left" title="Edit">{t('orcamentos.quote')} #{item.numero}</button>) : <>{t('orcamentos.quote')} #{item.numero}</>}
                          </h3>
                          <Badge className={getStatusColor(item.status)}>
                            {getStatusText(item.status)}
                          </Badge>
                          {isUSCompany && <EmailSentBadge quote={item} language={language} />}
                          {isUSCompany && <DeliverySignatureBadges orders={item.ordens_vinculadas} quote={item} language={language} />}
                          {item.ordens_vinculadas && item.ordens_vinculadas.length > 0 && (
                            item.ordens_vinculadas.map((ordem: any) => (
                              <Badge key={ordem.id} variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                                OS: {ordem.numero_ordem}
                              </Badge>
                            ))
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p><span className="font-medium">{t('orcamentos.client')}:</span> {item.cliente_nome}</p>
                          <p><span className="font-medium">{t('pdf.subject')}:</span> {item.assunto_proposta || item.equipamento}</p>
                          {(() => {
                            const { value, urgencyFee: urg, salesTax } = quoteCardValues(item, empresaAtual?.nome);
                            const money = (amount: number) => amount.toLocaleString(isUSCompany ? 'en-US' : 'pt-BR', { style: 'currency', currency: isUSCompany ? 'USD' : 'BRL' });
                            return (
                              <>
                                <p><span className="font-medium">{t('orcamentos.value')}:</span> {money(value)}{urg > 0 && <span className="text-xs text-muted-foreground ml-1">(+{Number(item.urgency_fee_percentual)}<CompanyText text={"% urg.)"} /></span>}</p>
                                {isUSCompany && <p><span className="font-medium">Sales Tax:</span> {money(salesTax)}</p>}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleVincularOrdens(item)}
                          title={t('orcamentos.linkOrders')}
                        >
                          <Link2 className="h-4 w-4" />
                        </Button>
                        <DeleteQuoteButton language={language} onClick={() => setQuoteParaExcluir(item)} />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copiarOrcamento(item)}
                          title={t('orcamentos.copyQuote')}
                          disabled={copiando}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => abrirPrecificacao(item)}
                          title={language === 'en' ? 'Pricing' : language === 'es' ? 'Precificación' : companyUiText("Precificação")}
                        >
                          <DollarSign className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => editarOrcamento(item)}
                          title={language === 'en' ? 'Edit' : language === 'es' ? companyUiText("Editar") : companyUiText("Editar")}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        {isUSCompany && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => abrirEntrega(item)}
                            title={language === 'en' ? 'Register delivery and finalize' : companyUiText("Registrar entrega e faturar")}
                          >
                            <Truck className="h-4 w-4" />
                          </Button>
                        )}
                        <Button variant="outline" size="sm" onClick={() => setSupplierQuote(item)} title={language === 'en' ? 'Send parts to suppliers' : companyUiText("Enviar peças aos fornecedores")} aria-label={language === 'en' ? 'Send parts to suppliers' : companyUiText("Enviar peças aos fornecedores")}><Truck className="h-4 w-4 mr-1" />{language === 'en' ? 'Parts' : companyUiText("Peças")}</Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEmailQuote(item)}
                          title={companyUiText("Enviar por e-mail")}
                        >
                          <Mail className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => gerarPDFOrcamento(item, language)}
                          title={t('novoOrcamento.exportPdf')}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => gerarPDFOrcamento(item, language, true)} title={language === 'en' ? 'Print' : companyUiText("Imprimir")} aria-label={language === 'en' ? 'Print' : companyUiText("Imprimir")}><Printer className="h-4 w-4" /></Button>
                        <Button variant="outline" size="sm" onClick={() => setPoQuote(item)} title={language === 'en' ? 'Edit P.O.' : companyUiText("Editar P.O.")} aria-label={language === 'en' ? 'Edit P.O.' : companyUiText("Editar P.O.")}><FileText className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    {t('orcamentos.noQuotesApproved')}
                  </h3>
                  <p className="text-muted-foreground">
                    {t('orcamentos.noQuotesApprovedNow')}
                  </p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="finalizado" className="space-y-4">
            {aplicarFiltros(orcamentos.filter(o => o.status === 'finalizado')).length > 0 ? (
              aplicarFiltros(orcamentos.filter(o => o.status === 'finalizado')).map((item) => (
                <Card key={item.id} className="hover:shadow-md transition-smooth">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-foreground">
                            {isUSCompany ? (<button type="button" onClick={() => editarOrcamento(item)} className="hover:underline hover:text-primary text-left" title="Edit">{t('orcamentos.quote')} #{item.numero}</button>) : <>{t('orcamentos.quote')} #{item.numero}</>}
                          </h3>
                          {(item.ordens_vinculadas?.length ?? 0) > 0 &&
                            !item.ordens_vinculadas.some((o: any) => o.entregue) &&
                            !lancamentoDaQuote(item) && (
                            <Badge variant="outline" className="bg-success/10 text-success border-success/40">
                              {t('orcamentos.waitingDelivery')}
                            </Badge>
                          )}
                          {isUSCompany && <EmailSentBadge quote={item} language={language} />}
                          {isUSCompany && <DeliverySignatureBadges orders={item.ordens_vinculadas} quote={item} language={language} />}
                          {item.ordens_vinculadas && item.ordens_vinculadas.length > 0 && (
                            item.ordens_vinculadas.map((ordem: any) => (
                              <Badge key={ordem.id} variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                                OS: {ordem.numero_ordem}
                              </Badge>
                            ))
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p><span className="font-medium">{t('orcamentos.client')}:</span> {item.cliente_nome}</p>
                          <p><span className="font-medium">{t('pdf.subject')}:</span> {item.assunto_proposta || item.equipamento}</p>
                          {(() => {
                            const { value, urgencyFee: urg, salesTax } = quoteCardValues(item, empresaAtual?.nome);
                            const money = (amount: number) => amount.toLocaleString(isUSCompany ? 'en-US' : 'pt-BR', { style: 'currency', currency: isUSCompany ? 'USD' : 'BRL' });
                            return (
                              <>
                                <p><span className="font-medium">{t('orcamentos.value')}:</span> {money(value)}{urg > 0 && <span className="text-xs text-muted-foreground ml-1">(+{Number(item.urgency_fee_percentual)}<CompanyText text={"% urg.)"} /></span>}</p>
                                {isUSCompany && <p><span className="font-medium">Sales Tax:</span> {money(salesTax)}</p>}
                              </>
                            );
                          })()}
                          {extrairNumeroPedido(item.descricao) && (
                            <p><span className="font-medium"><CompanyText text={"Nº Pedido:"} /></span> {extrairNumeroPedido(item.descricao)}</p>
                          )}
                          {item.numero_nf && (
                            <p><span className="font-medium">{t('orcamentos.invoiceNumber')}:</span> {item.numero_nf}</p>
                          )}
                          {item.forma_pagamento && (
                            <p><span className="font-medium">{t('orcamentos.paymentMethod')}:</span> {item.forma_pagamento}</p>
                          )}
                          {item.data_aprovacao && (
                            <p><span className="font-medium">{t('orcamentos.approvalDate')}:</span> {new Date(item.data_aprovacao).toLocaleDateString(language === 'en' ? 'en-US' : 'pt-BR')}</p>
                          )}
                          {isUSCompany && (
                            <p><span className="font-medium">{language === 'en' ? 'Delivery date' : companyUiText("Data de entrega")}:</span> {invoiceDeliveryDate(item)
                              ? new Date(`${invoiceDeliveryDate(item)}T12:00:00`).toLocaleDateString(language === 'en' ? 'en-US' : 'pt-BR')
                              : (language === 'en' ? 'Not set' : companyUiText("Não informada"))}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const lanc = lancamentoDaQuote(item);
                          if (lanc?.pago) {
                            return <Badge variant="outline" className="border-primary text-primary">{language === 'en' ? 'Paid' : companyUiText("Recebido")}</Badge>;
                          }
                          const atrasado = lanc ? new Date(lanc.data_esperada) < new Date(new Date().toDateString()) : false;
                          return (
                            <>
                              {lanc && (
                                <Badge variant={atrasado ? 'destructive' : 'secondary'}>
                                  {atrasado ? (language === 'en' ? 'Overdue' : companyUiText("Atrasado")) : (language === 'en' ? 'On time' : companyUiText("No prazo"))}
                                </Badge>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => abrirRecebimento(item)}
                                title={language === 'en' ? 'Mark payment as received' : companyUiText("Marcar pagamento como recebido")}
                              >
                                <span className="text-base leading-none">💰</span>
                              </Button>
                            </>
                          );
                        })()}
                        {isUSCompany && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleVincularOrdens(item)}
                            title={t('orcamentos.linkOrders')}
                            aria-label={t('orcamentos.linkOrders')}
                          >
                            <Link2 className="h-4 w-4" />
                          </Button>
                        )}
                        {isUSCompany && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => abrirEntrega(item)}
                            title={language === 'en' ? 'Edit delivery date' : companyUiText("Editar data de entrega")}
                            aria-label={language === 'en' ? 'Edit delivery date' : companyUiText("Editar data de entrega")}
                          >
                            <Truck className="h-4 w-4" />
                          </Button>
                        )}
                        <DeleteQuoteButton language={language} onClick={() => setQuoteParaExcluir(item)} />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copiarOrcamento(item)}
                          title={t('orcamentos.copyQuote')}
                          disabled={copiando}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => abrirPrecificacao(item)}
                          title={language === 'en' ? 'Pricing' : language === 'es' ? 'Precificación' : companyUiText("Precificação")}
                        >
                          <DollarSign className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setSupplierQuote(item)} title={language === 'en' ? 'Send parts to suppliers' : companyUiText("Enviar peças aos fornecedores")} aria-label={language === 'en' ? 'Send parts to suppliers' : companyUiText("Enviar peças aos fornecedores")}><Truck className="h-4 w-4 mr-1" />{language === 'en' ? 'Parts' : companyUiText("Peças")}</Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEmailQuote(item)}
                          title={companyUiText("Enviar por e-mail")}
                        >
                          <Mail className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => gerarPDFOrcamento(item, language)}
                          title={t('novoOrcamento.exportPdf')}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => gerarPDFOrcamento(item, language, true)} title={language === 'en' ? 'Print' : companyUiText("Imprimir")} aria-label={language === 'en' ? 'Print' : companyUiText("Imprimir")}><Printer className="h-4 w-4" /></Button>
                        <Button variant="outline" size="sm" onClick={() => setPoQuote(item)} title={language === 'en' ? 'Edit P.O.' : companyUiText("Editar P.O.")} aria-label={language === 'en' ? 'Edit P.O.' : companyUiText("Editar P.O.")}><FileText className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    {t('orcamentos.noQuotesFinalized')}
                  </h3>
                  <p className="text-muted-foreground">
                    {t('orcamentos.noQuotesFinalizedNow')}
                  </p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="rejeitado" className="space-y-4">
            {aplicarFiltros(orcamentos.filter(o => o.status === 'rejeitado')).length > 0 ? (
              aplicarFiltros(orcamentos.filter(o => o.status === 'rejeitado')).map((item) => (
                <Card key={item.id} className="hover:shadow-md transition-smooth">
                  <CardContent className="p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-foreground">
                            {isUSCompany ? (<button type="button" onClick={() => editarOrcamento(item)} className="hover:underline hover:text-primary text-left" title="Edit">{t('orcamentos.quote')} #{item.numero}</button>) : <>{t('orcamentos.quote')} #{item.numero}</>}
                          </h3>
                          <Badge className={getStatusColor(item.status)}>
                            {getStatusText(item.status)}
                          </Badge>
                          {item.ordens_vinculadas && item.ordens_vinculadas.length > 0 && (
                            item.ordens_vinculadas.map((ordem: any) => (
                              <Badge key={ordem.id} variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                                OS: {ordem.numero_ordem}
                              </Badge>
                            ))
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p><span className="font-medium">{t('orcamentos.client')}:</span> {item.cliente_nome}</p>
                          <p><span className="font-medium">{t('pdf.subject')}:</span> {item.assunto_proposta || item.equipamento}</p>
                          {(() => {
                            const { value, urgencyFee: urg, salesTax } = quoteCardValues(item, empresaAtual?.nome);
                            const money = (amount: number) => amount.toLocaleString(isUSCompany ? 'en-US' : 'pt-BR', { style: 'currency', currency: isUSCompany ? 'USD' : 'BRL' });
                            return (
                              <>
                                <p><span className="font-medium">{t('orcamentos.value')}:</span> {money(value)}{urg > 0 && <span className="text-xs text-muted-foreground ml-1">(+{Number(item.urgency_fee_percentual)}<CompanyText text={"% urg.)"} /></span>}</p>
                                {isUSCompany && <p><span className="font-medium">Sales Tax:</span> {money(salesTax)}</p>}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        <DeleteQuoteButton language={language} onClick={() => setQuoteParaExcluir(item)} />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copiarOrcamento(item)}
                          title={t('orcamentos.copyQuote')}
                          disabled={copiando}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => abrirPrecificacao(item)}
                          title={language === 'en' ? 'Pricing' : language === 'es' ? 'Precificación' : companyUiText("Precificação")}
                        >
                          <DollarSign className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => editarOrcamento(item)}
                          title={language === 'en' ? 'Edit' : language === 'es' ? companyUiText("Editar") : companyUiText("Editar")}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => gerarPDFOrcamento(item, language)}
                          title={t('novoOrcamento.exportPdf')}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => gerarPDFOrcamento(item, language, true)} title={language === 'en' ? 'Print' : companyUiText("Imprimir")} aria-label={language === 'en' ? 'Print' : companyUiText("Imprimir")}><Printer className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    {t('orcamentos.noQuotesRejected')}
                  </h3>
                  <p className="text-muted-foreground">
                    {t('orcamentos.noQuotesRejectedNow')}
                  </p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
      
      <Dialog open={!!quoteParaExcluir} onOpenChange={(open) => { if (!open && !excluindoQuote) setQuoteParaExcluir(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{language === 'en' ? 'Delete quote?' : language === 'es' ? '¿Eliminar presupuesto?' : companyUiText("Apagar orçamento?")}</DialogTitle>
            <DialogDescription>
              {language === 'en'
                ? 'This permanently deletes the quote and removes it from counts and totals. Linked service orders are preserved. Quotes with financial records cannot be deleted.'
                : language === 'es'
                  ? 'El presupuesto se eliminará permanentemente de los conteos y totales. Las órdenes vinculadas se conservan. No se pueden eliminar presupuestos con registros financieros.'
                  : companyUiText("O orçamento será apagado permanentemente e sairá das contagens e dos valores. As ordens de serviço vinculadas serão preservadas. Orçamentos com registros financeiros não podem ser apagados.")}
            </DialogDescription>
          </DialogHeader>
          <p className="break-words text-sm text-muted-foreground">#{quoteParaExcluir?.numero} — {quoteParaExcluir?.cliente_nome}</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={excluindoQuote} onClick={() => setQuoteParaExcluir(null)}>
              {language === 'en' ? 'Cancel' : language === 'es' ? companyUiText("Cancelar") : companyUiText("Cancelar")}
            </Button>
            <Button variant="destructive" disabled={excluindoQuote} onClick={confirmarExclusaoQuote}>
              <Trash2 className="mr-2 h-4 w-4" />
              {excluindoQuote ? (language === 'en' ? 'Deleting...' : language === 'es' ? 'Eliminando...' : companyUiText("Apagando...")) : (language === 'en' ? 'Delete quote' : language === 'es' ? 'Eliminar presupuesto' : companyUiText("Apagar orçamento"))}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AprovarOrcamentoModal
        open={showAprovarModal}
        onOpenChange={setShowAprovarModal}
        orcamento={orcamentoParaAprovar}
        onConfirm={confirmarAprovacao}
      />

      <PrecificacaoModal
        open={showPrecificacaoModal}
        onClose={() => setShowPrecificacaoModal(false)}
        orcamento={orcamentoParaPrecificar}
        onSave={carregarOrcamentos}
      />

      <VincularOrdensModal
        open={showVincularModal}
        onOpenChange={setShowVincularModal}
        orcamento={orcamentoParaVincular}
        onSuccess={carregarOrcamentos}
      />

      <EditarPOModal open={!!poQuote} onOpenChange={(o) => { if (!o) setPoQuote(null); }} orcamento={poQuote} empresaId={empresaAtual?.id} language={language} onSaved={carregarOrcamentos} />

      {supplierQuote && <EnviarPecasFornecedoresModal key={supplierQuote.id} quote={supplierQuote} language={language} onClose={() => setSupplierQuote(null)} />}

      <EnviarDocumentoEmailModal
        open={!!emailQuote}
        onOpenChange={(o) => { if (!o) setEmailQuote(null); }}
        orcamento={emailQuote}
        language={language}
        onSent={({ ids, tipo, sentAt }) => {
          const column = tipo === 'invoice' ? 'email_invoice_enviado_em' : 'email_quote_enviado_em';
          setOrcamentos(current => current.map(quote => ids.includes(quote.id) ? { ...quote, [column]: sentAt } : quote));
        }}
      />

      <PagamentoStripeModal
        open={showPagamentoModal}
        onOpenChange={setShowPagamentoModal}
        orcamento={orcamentoParaPagamento}
      />

      {/* Modal de Entrega / Faturamento (empresa americana) */}
      <Dialog open={!!entregaQuote} onOpenChange={(open) => { if (!open) setEntregaQuote(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-primary" />
              {entregaQuote?.status === 'finalizado'
                ? (language === 'en' ? 'Edit delivery date' : companyUiText("Editar data de entrega"))
                : (language === 'en' ? 'Register delivery' : companyUiText("Registrar entrega"))}
            </DialogTitle>
            <DialogDescription>
              {entregaQuote?.status === 'finalizado'
                ? (language === 'en' ? 'Update the delivery date for this invoice only. No new financial entry will be created.' : companyUiText("Atualize a data de entrega somente desta invoice. Nenhum novo lançamento financeiro será criado."))
                : (language === 'en' ? 'Choose the delivery date. The quote will be finalized and its financial entry will use this date.' : companyUiText("Informe a data de entrega. A quote será finalizada e um lançamento financeiro será criado com essa data."))}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {entregaQuote && (
              <p className="text-sm text-muted-foreground">
                Quote <span className="font-medium text-foreground">#{entregaQuote.numero}</span> — {entregaQuote.cliente_nome}
              </p>
            )}
            <div className="space-y-2">
              <Label>{language === 'en' ? 'Delivery date' : companyUiText("Data de entrega")}</Label>
              <Input
                type="date"
                value={dataEntrega}
                onChange={(e) => setDataEntrega(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEntregaQuote(null)} disabled={salvandoEntrega}>
                {language === 'en' ? 'Cancel' : companyUiText("Cancelar")}
              </Button>
              <Button onClick={confirmarEntregaQuote} disabled={salvandoEntrega || !dataEntrega}>
                {salvandoEntrega
                  ? (language === 'en' ? 'Saving…' : companyUiText("Salvando…"))
                  : entregaQuote?.status === 'finalizado'
                    ? (language === 'en' ? 'Save date' : companyUiText("Salvar data"))
                    : (language === 'en' ? 'Confirm delivery' : companyUiText("Confirmar entrega"))}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Recebimento (quotes finalizadas) */}
      <Dialog open={!!recebimentoQuote} onOpenChange={(open) => { if (!open) setRecebimentoQuote(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="text-lg leading-none">💰</span>
              {language === 'en' ? 'Mark as received' : companyUiText("Marcar como recebido")}
            </DialogTitle>
            <DialogDescription>
              {language === 'en'
                ? 'Choose the payment date. The financial entry will be marked as received on that date.'
                : companyUiText("Escolha a data do pagamento. O lançamento financeiro será marcado como recebido nessa data.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {recebimentoQuote && (
              <p className="text-sm text-muted-foreground">
                Quote <span className="font-medium text-foreground">#{recebimentoQuote.numero}</span> — {recebimentoQuote.cliente_nome}
              </p>
            )}
            <div className="space-y-2">
              <Label>{language === 'en' ? 'Payment date' : companyUiText("Data do recebimento")}</Label>
              <Input
                type="date"
                value={dataRecebimento}
                onChange={(e) => setDataRecebimento(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRecebimentoQuote(null)} disabled={salvandoRecebimento}>
                {language === 'en' ? 'Cancel' : companyUiText("Cancelar")}
              </Button>
              <Button onClick={confirmarRecebimento} disabled={salvandoRecebimento || !dataRecebimento}>
                {salvandoRecebimento
                  ? (language === 'en' ? 'Saving...' : companyUiText("Salvando..."))
                  : (language === 'en' ? 'Confirm received' : companyUiText("Confirmar recebimento"))}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}