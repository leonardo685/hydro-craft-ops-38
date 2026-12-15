import { CompanyText, companyUiText } from "@/components/CompanyText";
import { FollowUpDialog } from "@/components/followup/FollowUpDialog";
import { MessageSquareText } from "lucide-react";
import { supportsFollowUp } from "@/lib/company-features";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, QrCode, Search, Filter, CalendarIcon, Play, FileText, ChevronDown, Settings, FileCheck, Printer, Link2, Send } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { EquipmentLabel } from "@/components/EquipmentLabel";
import { EnviarQRCodeClienteModal } from "@/components/EnviarQRCodeClienteModal";
import { ChaveAcessoModal } from "@/components/ChaveAcessoModal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ItensNFeModal } from "@/components/ItensNFeModal";
import { CriarOrdemModal } from "@/components/CriarOrdemModal";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { PreviewDanfeModal } from "@/components/PreviewDanfeModal";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useRecebimentos } from "@/hooks/use-recebimentos";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import type { DadosNFe, ItemNFe } from "@/lib/nfe-utils";
import { useRealtimeSubscription } from "@/hooks/use-realtime-subscription";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useEmpresaId } from "@/hooks/use-empresa-id";
import { VincularNFeModal } from "@/components/VincularNFeModal";
import { hasFiscalBilling } from "@/lib/company-features";

// Removed localStorage function since we're now using Supabase data

export default function Recebimentos() {
  const navigate = useNavigate();
  const { recebimentos, notasFiscais, loading, recarregar } = useRecebimentos();
  const { toast } = useToast();
  const { t } = useLanguage();
  const { empresaId } = useEmpresaId();
  const { empresaAtual } = useEmpresa();
  const fiscalBilling = hasFiscalBilling(empresaAtual?.nome);
  const [selectedEquipment, setSelectedEquipment] = useState<any>(null);
  const [qrEnvio, setQrEnvio] = useState<{ numeroOrdem: string; cliente: string } | null>(null);
  const [modalChaveAcesso, setModalChaveAcesso] = useState(false);
  const [notaFiscalSelecionada, setNotaFiscalSelecionada] = useState<any>(null);
  const [modalCriarOrdem, setModalCriarOrdem] = useState<any>(null);
  const [avisoNovaNotaFiscal, setAvisoNovaNotaFiscal] = useState(false);
  const [ordensFinalizadas, setOrdensFinalizadas] = useState<any[]>([]);
  const [previewDanfe, setPreviewDanfe] = useState<DadosNFe | null>(null);
  const [followUp, setFollowUp] = useState<{ recebimentoId: number; numeroOrdem: string; cliente: string } | null>(null);
  const [vincularNFeModal, setVincularNFeModal] = useState<{ recebimentoId: number; numeroOrdem: string } | null>(null);
  // Estados para filtros
  const [dataInicio, setDataInicio] = useState<Date>();
  const [dataFim, setDataFim] = useState<Date>();
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroNotaEntrada, setFiltroNotaEntrada] = useState("");
  const [filtroNotaFiscal, setFiltroNotaFiscal] = useState("");
  const [aplicandoFiltros, setAplicandoFiltros] = useState(false);
  const [filtrosExpanded, setFiltrosExpanded] = useState(false);

  // Limpar localStorage antigo na inicialização
  useEffect(() => {
    localStorage.removeItem('recebimentos');
    localStorage.removeItem('notasFiscais');
  }, []);

  // Carregar ordens finalizadas (diretas e com recebimento) - filtrar por empresa_id
  useEffect(() => {
    const loadOrdensFinalizadas = async () => {
      if (!empresaId) return;
      
      const { data, error } = await supabase
        .from('ordens_servico')
        .select('*, recebimentos!ordens_servico_recebimento_id_fkey(*)')
        .eq('empresa_id', empresaId)
        .in('status', ['finalizada', 'faturado'])
        .order('updated_at', { ascending: false });
      
      if (error) {
        console.error('Erro ao carregar ordens finalizadas:', error);
      } else {
        setOrdensFinalizadas(data || []);
      }
    };
    
    loadOrdensFinalizadas();
  }, [empresaId]);
  
  // Filtrar recebimentos em andamento (sem nota de retorno)
  // Quando filtroNotaFiscal está ativo, mostra resultados independente do status
  const recebimentosFiltrados = useMemo(() => {
    return recebimentos.filter(item => {
      // Se está buscando por nota fiscal específica, ignora filtro de status para encontrar a nota
      const buscandoNotaFiscal = filtroNotaFiscal && filtroNotaFiscal.trim().length > 0;
      
      if (!buscandoNotaFiscal) {
        // Apenas equipamentos que ainda estão na empresa E não têm nota de retorno
        if (!item.na_empresa || (fiscalBilling && item.pdf_nota_retorno)) return false;
        if (!fiscalBilling && ordensFinalizadas.some(ordem => ordem.recebimento_id === item.id)) return false;
      }
      
      const dataItem = new Date(item.data_entrada);
      
      // Aplicar filtros de data apenas se estiverem definidos
      if (dataInicio && dataItem < dataInicio) return false;
      if (dataFim && dataItem > dataFim) return false;
      
      const nomeCliente = item.clientes?.nome || item.cliente_nome || '';
      const matchCliente = !filtroCliente || nomeCliente.toLowerCase().includes(filtroCliente.toLowerCase());
      const matchNota = !filtroNotaEntrada || item.numero_ordem.includes(filtroNotaEntrada);
      const matchNotaFiscal = !filtroNotaFiscal || (item.nota_fiscal && item.nota_fiscal.toLowerCase().includes(filtroNotaFiscal.toLowerCase()));
      
      return matchCliente && matchNota && matchNotaFiscal;
    });
  }, [recebimentos, dataInicio, dataFim, filtroCliente, filtroNotaEntrada, filtroNotaFiscal, fiscalBilling, ordensFinalizadas]);

  // Combinar recebimentos finalizados com ordens diretas
  const todosFinalizados = useMemo(() => {
    // IDs de recebimentos que já estão vinculados a ordens finalizadas
    const recebimentosIdsFinalizados = new Set(
      ordensFinalizadas
        .filter(ordem => ordem.recebimento_id)
        .map(ordem => ordem.recebimento_id)
    );

    // Recebimentos com nota de retorno
    const recebimentosComNota = recebimentos.filter(item => {
      if (!item.pdf_nota_retorno) return false;
      
      const dataItem = new Date(item.data_entrada);
      if (dataInicio && dataItem < dataInicio) return false;
      if (dataFim && dataItem > dataFim) return false;
      
      const nomeCliente = item.clientes?.nome || item.cliente_nome || '';
      const matchCliente = !filtroCliente || nomeCliente.toLowerCase().includes(filtroCliente.toLowerCase());
      const matchNota = !filtroNotaEntrada || item.numero_ordem.includes(filtroNotaEntrada);
      const matchNotaFiscal = !filtroNotaFiscal || (item.nota_fiscal && item.nota_fiscal.toLowerCase().includes(filtroNotaFiscal.toLowerCase()));
      
      return matchCliente && matchNota && matchNotaFiscal;
    });

    // Recebimentos cujas ordens estão finalizadas (sem nota de retorno ainda)
    const recebimentosOrdemFinalizada = recebimentos.filter(item => {
      // Já tem nota de retorno? Já está no recebimentosComNota
      if (item.pdf_nota_retorno) return false;
      // Não está na lista de finalizados? Pular
      if (!recebimentosIdsFinalizados.has(item.id)) return false;
      
      const dataItem = new Date(item.data_entrada);
      if (dataInicio && dataItem < dataInicio) return false;
      if (dataFim && dataItem > dataFim) return false;
      
      const nomeCliente = item.clientes?.nome || item.cliente_nome || '';
      const matchCliente = !filtroCliente || nomeCliente.toLowerCase().includes(filtroCliente.toLowerCase());
      const matchNota = !filtroNotaEntrada || item.numero_ordem.includes(filtroNotaEntrada);
      const matchNotaFiscal = !filtroNotaFiscal || (item.nota_fiscal && item.nota_fiscal.toLowerCase().includes(filtroNotaFiscal.toLowerCase()));
      
      return matchCliente && matchNota && matchNotaFiscal;
    });
    
    // Ordens diretas finalizadas (SEM recebimento_id - transformadas no mesmo formato)
    const ordensTransformadas = ordensFinalizadas
      .filter(ordem => {
        // Só incluir ordens diretas (sem recebimento_id)
        if (ordem.recebimento_id) return false;
        
        const dataItem = new Date(ordem.data_entrada);
        if (dataInicio && dataItem < dataInicio) return false;
        if (dataFim && dataItem > dataFim) return false;
        
        const matchCliente = !filtroCliente || ordem.cliente_nome.toLowerCase().includes(filtroCliente.toLowerCase());
        const matchNota = !filtroNotaEntrada || ordem.numero_ordem.includes(filtroNotaEntrada);
        
        return matchCliente && matchNota;
      })
      .map(ordem => ({
        ...ordem,
        is_ordem_direta: true,
        clientes: null
      }));
    
    return [...recebimentosComNota, ...recebimentosOrdemFinalizada, ...ordensTransformadas];
  }, [recebimentos, ordensFinalizadas, dataInicio, dataFim, filtroCliente, filtroNotaEntrada, filtroNotaFiscal]);

  // Função para aplicar filtros e recarregar dados
  const handleBuscar = async () => {
    setAplicandoFiltros(true);
    await recarregar();
    setAplicandoFiltros(false);
  };

  // Função para limpar filtros
  const handleLimparFiltros = async () => {
    setDataInicio(undefined);
    setDataFim(undefined);
    setFiltroCliente("");
    setFiltroNotaEntrada("");
    setFiltroNotaFiscal("");
    setAplicandoFiltros(true);
    await recarregar();
    setAplicandoFiltros(false);
  };

  // Função auxiliar para normalizar número da nota (remove prefixo NF-)
  const normalizarNumeroNota = (numero: string) => {
    return numero?.replace(/^NF-/i, '').trim() || '';
  };

  // Agrupar recebimentos por nota fiscal E incluir notas importadas da tabela notas_fiscais
  const notasFiscaisAgrupadas = useMemo(() => {
    const grupos = new Map<string, any>();
    
    // 1. Primeiro adicionar notas importadas da tabela notas_fiscais
    notasFiscais.forEach(nota => {
      const numeroNota = nota.numero;
      const numeroNotaNormalizado = normalizarNumeroNota(numeroNota);
      
      // Aplicar filtros
      if (filtroNotaFiscal && filtroNotaFiscal.trim().length > 0) {
        const filtroNormalizado = normalizarNumeroNota(filtroNotaFiscal);
        if (!numeroNotaNormalizado.toLowerCase().includes(filtroNormalizado.toLowerCase())) {
          return;
        }
      }
      
      if (filtroCliente && filtroCliente.trim().length > 0) {
        const nomeCliente = nota.nome_emitente || nota.cliente_nome || '';
        if (!nomeCliente.toLowerCase().includes(filtroCliente.toLowerCase())) {
          return;
        }
      }
      
      if (dataInicio) {
        const dataItem = new Date(nota.data_emissao);
        if (dataItem < dataInicio) return;
      }
      
      if (dataFim) {
        const dataItem = new Date(nota.data_emissao);
        if (dataItem > dataFim) return;
      }
      
      // Filtro por N° da Ordem: verificar se algum recebimento vinculado a esta nota tem o numero_ordem
      if (filtroNotaEntrada && filtroNotaEntrada.trim().length > 0) {
        const recebimentosDaNota = recebimentos.filter(r => {
          const notaRecNorm = normalizarNumeroNota(r.nota_fiscal);
          return notaRecNorm === numeroNotaNormalizado;
        });
        const matchOrdem = recebimentosDaNota.some(r => 
          r.numero_ordem.toLowerCase().includes(filtroNotaEntrada.toLowerCase())
        );
        if (!matchOrdem) return;
      }
      
      // Usar número normalizado como chave para evitar duplicatas
      if (!grupos.has(numeroNotaNormalizado)) {
        grupos.set(numeroNotaNormalizado, {
          id: nota.id,
          numero_nota: numeroNota,
          numero: numeroNota,
          serie: nota.serie || '1',
          cliente_nome: nota.nome_emitente || nota.cliente_nome || '',
          cliente: nota.nome_emitente || nota.cliente_nome || '',
          cliente_cnpj: nota.cnpj_emitente || nota.cliente_cnpj || '',
          nome_emitente: nota.nome_emitente || '',
          data_entrada: nota.data_emissao,
          data_emissao: nota.data_emissao,
          dataEmissao: nota.data_emissao,
          recebimentos: nota.recebimentos || [],
          quantidade_itens: nota.itens?.length || 0,
          status: nota.status || 'processada',
          fonte: 'notas_fiscais',
          itens: nota.itens,
          chave_acesso: nota.chave_acesso,
          chaveAcesso: nota.chave_acesso,
          cnpjEmitente: nota.cnpj_emitente
        });
      }
    });
    
    // 2. Adicionar/mesclar recebimentos agrupados por nota_fiscal
    recebimentos
      .filter(r => r.nota_fiscal && r.nota_fiscal.trim() !== '')
      .filter(r => {
        const numeroNotaNormalizado = normalizarNumeroNota(r.nota_fiscal);
        
        // Filtro por nota fiscal
        if (filtroNotaFiscal && filtroNotaFiscal.trim().length > 0) {
          const filtroNormalizado = normalizarNumeroNota(filtroNotaFiscal);
          if (!numeroNotaNormalizado.toLowerCase().includes(filtroNormalizado.toLowerCase())) {
            return false;
          }
        }
        
        // Filtro por cliente
        if (filtroCliente && filtroCliente.trim().length > 0) {
          const nomeCliente = r.clientes?.nome || r.cliente_nome || '';
          if (!nomeCliente.toLowerCase().includes(filtroCliente.toLowerCase())) {
            return false;
          }
        }
        
        // Filtro por data início
        if (dataInicio) {
          const dataItem = new Date(r.data_entrada);
          if (dataItem < dataInicio) return false;
        }
        
        // Filtro por data fim
        if (dataFim) {
          const dataItem = new Date(r.data_entrada);
          if (dataItem > dataFim) return false;
        }
        
        // Filtro por N° da Ordem
        if (filtroNotaEntrada && filtroNotaEntrada.trim().length > 0) {
          if (!r.numero_ordem.toLowerCase().includes(filtroNotaEntrada.toLowerCase())) {
            return false;
          }
        }
        
        return true;
      })
      .forEach(recebimento => {
        const numeroNotaNormalizado = normalizarNumeroNota(recebimento.nota_fiscal);
        
        // Verificar se já existe grupo com esse número normalizado
        if (!grupos.has(numeroNotaNormalizado)) {
          grupos.set(numeroNotaNormalizado, {
            numero_nota: recebimento.nota_fiscal,
            cliente_nome: recebimento.clientes?.nome || recebimento.cliente_nome || '',
            data_entrada: recebimento.data_entrada,
            recebimentos: [],
            quantidade_itens: 0,
            status: 'Processada',
            fonte: 'recebimentos'
          });
        }
        
        const grupo = grupos.get(numeroNotaNormalizado);
        grupo.recebimentos.push(recebimento);
        // Se a fonte é recebimentos, a quantidade de itens é a quantidade de recebimentos
        if (grupo.fonte === 'recebimentos') {
          grupo.quantidade_itens = grupo.recebimentos.length;
        }
      });
    
    return Array.from(grupos.values());
  }, [recebimentos, notasFiscais, filtroNotaFiscal, filtroNotaEntrada, filtroCliente, dataInicio, dataFim]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t('recebimentos.title')}</h2>
            <p className="text-muted-foreground">
              {t('recebimentos.subtitle')}
            </p>
          </div>
          <div className="flex gap-3">
            {fiscalBilling && <Button 
              onClick={() => setModalChaveAcesso(true)}
              variant="outline"
              className="border-primary text-primary hover:bg-primary hover:text-primary-foreground transition-smooth shadow-medium"
            >
              <FileText className="h-4 w-4 mr-2" />
              {t('recebimentos.newInvoice')}
            </Button>}
            <Button 
              onClick={() => navigate("/recebimentos/novo")}
              className="bg-gradient-primary hover:bg-primary-hover transition-smooth shadow-medium"
            >
              <Plus className="h-4 w-4 mr-2" />
              {t('recebimentos.new')}
            </Button>
          </div>
        </div>

        {/* Filtros */}
        <Collapsible open={filtrosExpanded} onOpenChange={setFiltrosExpanded}>
          <div className="bg-card rounded-lg shadow-soft border border-border p-4">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="w-full flex items-center justify-between gap-2 mb-4 hover:bg-muted">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">{t('common.filters')}</span>
                </div>
                <ChevronDown className={cn("h-4 w-4 transition-transform", filtrosExpanded && "rotate-180")} />
              </Button>
            </CollapsibleTrigger>
            
            <CollapsibleContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">{t('common.startDate')}</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !dataInicio && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dataInicio ? format(dataInicio, "dd/MM/yyyy") : t('common.selectDate')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dataInicio}
                    onSelect={setDataInicio}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">{t('common.endDate')}</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !dataFim && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dataFim ? format(dataFim, "dd/MM/yyyy") : t('common.selectDate')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dataFim}
                    onSelect={setDataFim}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">{t('common.client')}</label>
              <Input
                placeholder={companyUiText("Nome do cliente")}
                value={filtroCliente}
                onChange={(e) => setFiltroCliente(e.target.value)}
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground"><CompanyText text={"Nº da Ordem"} /></label>
              <Input
                placeholder="Ex: 0065/25"
                value={filtroNotaEntrada}
                onChange={(e) => setFiltroNotaEntrada(e.target.value)}
                className="w-full"
              />
            </div>
          </div>
          
          {fiscalBilling && <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground"><CompanyText text={"Nota Fiscal"} /></label>
              <Input
                placeholder="Ex: NF-001234"
                value={filtroNotaFiscal}
                onChange={(e) => setFiltroNotaFiscal(e.target.value)}
                className="w-full"
              />
            </div>
          </div>
          
          }
          {/* Botões de ação dos filtros */}
          <div className="flex gap-2 mt-4">
            <Button 
              onClick={handleBuscar}
              disabled={aplicandoFiltros}
              className="bg-gradient-primary hover:bg-primary-hover transition-smooth shadow-medium"
            >
              <Search className="h-4 w-4 mr-2" />
              {aplicandoFiltros ? t('common.loading') : t('common.search')}
            </Button>
            <Button 
              onClick={handleLimparFiltros}
              variant="outline"
              className="border-muted-foreground text-muted-foreground hover:bg-muted hover:text-foreground transition-smooth"
            >
              {t('common.clearFilters')}
            </Button>
          </div>
            </CollapsibleContent>
          </div>
        </Collapsible>

        <Tabs key={empresaId} defaultValue="ordens" className="w-full">
          <TabsList className={cn("grid w-full", fiscalBilling ? "grid-cols-3" : "grid-cols-2")}>
            <TabsTrigger value="ordens">{t('recebimentos.orders')}</TabsTrigger>
            <TabsTrigger value="finalizadas">{t('recebimentos.finished')}</TabsTrigger>
            {fiscalBilling && <TabsTrigger value="notas-fiscais">{t('recebimentos.invoices')}</TabsTrigger>}
          </TabsList>
          
          <TabsContent value="ordens" className="mt-6">
            <div className="bg-card rounded-lg shadow-soft border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[150px]">{t('recebimentos.orderNumber')}</TableHead>
                    <TableHead>{t('common.client')}</TableHead>
                    <TableHead className="w-[150px]">{t('recebimentos.entryDate')}</TableHead>
                    <TableHead className="w-[120px]">{t('common.status')}</TableHead>
                    <TableHead className="w-[140px]">{t('common.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recebimentosFiltrados.map((item, index) => {
                    const getStatusBadge = (status: string) => {
                      const statusMap: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
                        'recebido': { label: 'Recebida', variant: 'secondary' },
                        'em_analise': { label: 'Em Análise', variant: 'default' },
                        'aprovado': { label: 'Aprovada', variant: 'outline' },
                        'aguardando_retorno': { label: 'Aguardando Retorno', variant: 'outline' },
                        'retornado': { label: 'Retornada', variant: 'destructive' }
                      };
                      
                      const statusInfo = statusMap[status] || { label: status, variant: 'secondary' as const };
                      return <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>;
                    };

                    return (
                      <TableRow key={index} className="hover:bg-muted/50">
                        <TableCell className="font-medium">
                          <button
                            onClick={() => navigate(`/recebimentos/${item.id}`)}
                            className="text-primary hover:text-primary-hover underline font-medium"
                          >
                            {item.numero_ordem}
                          </button>
                        </TableCell>
                        <TableCell className="text-red-500 font-medium">
                          {item.clientes?.nome || item.cliente_nome || 'Cliente não encontrado'}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(item.data_entrada).toLocaleDateString('pt-BR')}
                        </TableCell>
                        <TableCell>
                          {getStatusBadge(item.status || 'recebido')}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {!item.temOrdemServico && (
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => navigate(`/analise/novo/${item.id}`)}
                                className="h-8"
                              >
                                <Play className="h-4 w-4" />
                              </Button>
                            )}
                            {supportsFollowUp(empresaAtual?.nome) && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setFollowUp({ recebimentoId: item.id, numeroOrdem: item.numero_ordem, cliente: item.clientes?.nome || item.cliente_nome || '' })}
                                className="h-8"
                                title="Follow Up"
                              >
                                <MessageSquareText className="h-4 w-4 mr-1" />Follow Up
                              </Button>
                            )}
                            {fiscalBilling && !item.chave_acesso_nfe && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setVincularNFeModal({ recebimentoId: item.id, numeroOrdem: item.numero_ordem })}
                                className="h-8"
                                title={companyUiText("Vincular Nota Fiscal")}
                              >
                                <Link2 className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedEquipment({
                                numeroOrdem: item.numero_ordem,
                                cliente: item.clientes?.nome || item.cliente_nome || 'Cliente não encontrado',
                                dataEntrada: new Date(item.data_entrada).toLocaleDateString('pt-BR')
                              })}
                              className="h-8"
                            >
                              <QrCode className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
          
          <TabsContent value="finalizadas" className="mt-6">
            <div className="bg-card rounded-lg shadow-soft border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[150px]"><CompanyText text={"Nº da Ordem"} /></TableHead>
                    <TableHead><CompanyText text={"Cliente"} /></TableHead>
                    <TableHead className="w-[150px]"><CompanyText text={"Data de Entrada"} /></TableHead>
                    {fiscalBilling && <TableHead className="w-[150px]"><CompanyText text={"Data NF Retorno"} /></TableHead>}
                    <TableHead className="w-[140px]"><CompanyText text={"Ações"} /></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                {todosFinalizados.map((item, index) => {
                    return (
                      <TableRow key={index} className="hover:bg-muted/50">
                        <TableCell className="font-medium">
                          <button
                            onClick={() => navigate(`/recebimentos/${item.id}`)}
                            className="text-primary hover:text-primary-hover underline font-medium"
                          >
                            {item.numero_ordem}
                          </button>
                        </TableCell>
                        <TableCell className="text-red-500 font-medium">
                          {item.clientes?.nome || item.cliente_nome || 'Cliente não encontrado'}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(item.data_entrada).toLocaleDateString('pt-BR')}
                        </TableCell>
                        {fiscalBilling && <TableCell>
                          {item.data_nota_retorno ? (
                            <span className="text-muted-foreground">
                              {new Date(item.data_nota_retorno).toLocaleDateString('pt-BR')}
                            </span>
                          ) : (
                            <Badge variant="outline"><CompanyText text={"Pendente"} /></Badge>
                          )}
                        </TableCell>}
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                <Settings className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem 
                                onClick={() => setSelectedEquipment({
                                  numeroOrdem: item.numero_ordem,
                                  cliente: item.clientes?.nome || item.cliente_nome || 'Cliente não encontrado',
                                  dataEntrada: new Date(item.data_entrada).toLocaleDateString('pt-BR')
                                })}
                              >
                                <QrCode className="h-4 w-4 mr-2" />
                                QR Code
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => setQrEnvio({
                                  numeroOrdem: item.numero_ordem,
                                  cliente: item.clientes?.nome || item.cliente_nome || '',
                                })}
                              >
                                <Send className="h-4 w-4 mr-2" />
                                
                                <CompanyText text={"Enviar QR ao cliente"} />
                              </DropdownMenuItem>
                              

                              
                              {fiscalBilling && item.pdf_nota_retorno && (
                                <DropdownMenuItem onClick={async () => {
                                  try {
                                    // Extrair o caminho do arquivo da URL
                                    const urlParts = item.pdf_nota_retorno.split('/');
                                    const bucket = urlParts[urlParts.indexOf('object') + 2];
                                    const filePath = urlParts.slice(urlParts.indexOf('object') + 3).join('/');
                                    
                                    // Fazer download do arquivo
                                    const { data, error } = await supabase.storage
                                      .from(bucket)
                                      .download(filePath);
                                    
                                    if (error) throw error;
                                    
                                    // Criar URL temporária e fazer download
                                    const url = URL.createObjectURL(data);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `nota_retorno_${item.numero_ordem}.pdf`;
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    URL.revokeObjectURL(url);
                                  } catch (error) {
                                    console.error('Erro ao baixar nota de retorno:', error);
                                    toast({
                                      title: companyUiText("Erro"),
                                      description: companyUiText("Não foi possível baixar a nota de retorno"),
                                      variant: 'destructive'
                                    });
                                  }
                                }}>
                                  <FileText className="h-4 w-4 mr-2" />
                                  
                                  <CompanyText text={"NF Retorno"} />
                                </DropdownMenuItem>
                              )}
                              
                              {fiscalBilling && item.pdf_nota_fiscal && (
                                <DropdownMenuItem onClick={async () => {
                                  try {
                                    // Extrair o caminho do arquivo da URL
                                    const urlParts = item.pdf_nota_fiscal.split('/');
                                    const bucket = urlParts[urlParts.indexOf('object') + 2];
                                    const filePath = urlParts.slice(urlParts.indexOf('object') + 3).join('/');
                                    
                                    // Fazer download do arquivo
                                    const { data, error } = await supabase.storage
                                      .from(bucket)
                                      .download(filePath);
                                    
                                    if (error) throw error;
                                    
                                    // Criar URL temporária e fazer download
                                    const url = URL.createObjectURL(data);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `nota_fiscal_${item.numero_ordem}.pdf`;
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    URL.revokeObjectURL(url);
                                  } catch (error) {
                                    console.error('Erro ao baixar nota fiscal:', error);
                                    toast({
                                      title: companyUiText("Erro"),
                                      description: companyUiText("Não foi possível baixar a nota fiscal"),
                                      variant: 'destructive'
                                    });
                                  }
                                }}>
                                  <FileCheck className="h-4 w-4 mr-2" />
                                  
                                  <CompanyText text={"NF Faturamento"} />
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
          
          {fiscalBilling && <TabsContent value="notas-fiscais" className="mt-6">
            <div className="bg-card rounded-lg shadow-soft border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[150px]"><CompanyText text={"Nº Nota Fiscal"} /></TableHead>
                    <TableHead><CompanyText text={"Cliente"} /></TableHead>
                    <TableHead className="w-[150px]"><CompanyText text={"Data de Entrada"} /></TableHead>
                    <TableHead className="w-[100px]"><CompanyText text={"Itens"} /></TableHead>
                    <TableHead className="w-[140px]">Status</TableHead>
                    <TableHead className="w-[140px]"><CompanyText text={"Ações"} /></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {notasFiscaisAgrupadas.map((nota, index) => (
                    <TableRow key={index} className="hover:bg-muted/50">
                      <TableCell className="font-medium">
                        <span className="text-primary font-medium">
                          {nota.numero_nota}
                        </span>
                      </TableCell>
                      <TableCell className="text-red-500 font-medium">
                        {nota.cliente_nome}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(nota.data_entrada).toLocaleDateString('pt-BR')}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20">
                          {nota.quantidade_itens}
                        </span>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          // Se é nota importada da tabela notas_fiscais
                          if (nota.fonte === 'notas_fiscais') {
                            const hasRecebimentos = nota.recebimentos && nota.recebimentos.length > 0;
                            if (!hasRecebimentos) {
                              return (
                                <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ring-1 ring-inset bg-purple-50 text-purple-700 ring-purple-600/20">
                                  
                                  <CompanyText text={"Aguardando Ordem"} />
                                </span>
                              );
                            }
                          }
                          
                          // Calcular status baseado no campo na_empresa dos recebimentos
                          // Um recebimento é "na empresa" se na_empresa=true E não tem pdf_nota_retorno
                          const recebimentosDaNota = recebimentos.filter(r => r.nota_fiscal === nota.numero_nota);
                          const totalRecebimentos = recebimentosDaNota.length;
                          const naEmpresa = recebimentosDaNota.filter(r => r.na_empresa && !r.pdf_nota_retorno).length;
                          const comOrdem = recebimentosDaNota.filter(r => r.temOrdemServico).length;
                          
                          // Para notas importadas, usar quantidade de itens da NFe
                          // Para recebimentos agrupados, usar quantidade de recebimentos
                          const totalItens = nota.fonte === 'notas_fiscais' 
                            ? nota.quantidade_itens 
                            : totalRecebimentos;
                          
                          let statusText = 'Processada';
                          let statusColor = 'bg-blue-50 text-blue-700 ring-blue-600/20';

                          // Prioridade 1: Nenhum item tem ordem
                          if (comOrdem === 0 && totalItens > 0) {
                            statusText = 'Sem Ordem';
                            statusColor = 'bg-red-50 text-red-700 ring-red-600/20';
                          }
                          // Prioridade 2: Alguns itens têm ordem, mas não todos
                          else if (comOrdem > 0 && comOrdem < totalItens) {
                            statusText = 'Parcial';
                            statusColor = 'bg-amber-50 text-amber-700 ring-amber-600/20';
                          }
                          // Prioridade 3: Todos retornados (só se todos têm ordem)
                          else if (comOrdem >= totalItens && naEmpresa === 0 && totalRecebimentos > 0) {
                            statusText = 'Retornada';
                            statusColor = 'bg-green-50 text-green-700 ring-green-600/20';
                          }
                          // Prioridade 4: Parcialmente retornados (só se todos têm ordem)
                          else if (comOrdem >= totalItens && naEmpresa < totalRecebimentos) {
                            statusText = 'Parcialmente Retornada';
                            statusColor = 'bg-amber-50 text-amber-700 ring-amber-600/20';
                          }
                          
                          return (
                            <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ring-1 ring-inset ${statusColor}`}>
                              {statusText}
                            </span>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setModalCriarOrdem({ 
                              tipo: nota.fonte === 'notas_fiscais' ? 'nfe_importada' : 'agrupada', 
                              ...nota 
                            })}
                            className="h-8"
                            title={companyUiText("Criar nova ordem")}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setNotaFiscalSelecionada({ 
                              tipo: nota.fonte === 'notas_fiscais' ? 'nfe_importada' : 'agrupada', 
                              ...nota 
                            })}
                            className="h-8"
                            title={companyUiText("Visualizar itens")}
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                          {nota.fonte === 'notas_fiscais' && nota.chave_acesso && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                // Mapear itens de snake_case (banco) para camelCase (DadosNFe)
                                const itensFormatados: ItemNFe[] = (nota.itens || []).map((item: any) => ({
                                  codigo: item.codigo || '',
                                  descricao: item.descricao || '',
                                  ncm: item.ncm || '',
                                  quantidade: item.quantidade || 1,
                                  valorUnitario: item.valor_unitario || item.valorUnitario || 0,
                                  valorTotal: item.valor_total || item.valorTotal || 0,
                                  unidade: item.unidade || 'UN'
                                }));
                                
                                const dadosNFe: DadosNFe = {
                                  chaveAcesso: nota.chave_acesso || '',
                                  cnpjEmitente: nota.cnpjEmitente || nota.cliente_cnpj || '',
                                  nomeEmitente: nota.nome_emitente || nota.cliente_nome || '',
                                  dataEmissao: nota.data_emissao || nota.data_entrada || '',
                                  modelo: 'NFe',
                                  serie: nota.serie || '1',
                                  numero: nota.numero || nota.numero_nota || '',
                                  codigoNumerico: '',
                                  digitoVerificador: '',
                                  valida: true,
                                  valorTotal: itensFormatados.reduce((sum, item) => sum + (item.valorTotal || 0), 0),
                                  clienteNome: nota.cliente_nome || '',
                                  clienteCnpj: nota.cliente_cnpj || '',
                                  itens: itensFormatados
                                };
                                setPreviewDanfe(dadosNFe);
                              }}
                              className="h-8"
                              title={companyUiText("Visualizar DANFE")}
                            >
                              <Printer className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
          }
        </Tabs>

        {selectedEquipment && (
          <EquipmentLabel
            equipment={selectedEquipment}
            onClose={() => setSelectedEquipment(null)}
          />
        )}

        {qrEnvio && (
          <EnviarQRCodeClienteModal
            open={!!qrEnvio}
            onOpenChange={(open) => !open && setQrEnvio(null)}
            numeroOrdem={qrEnvio.numeroOrdem}
            clienteNome={qrEnvio.cliente}
          />
        )}

        <AlertDialog open={fiscalBilling && avisoNovaNotaFiscal} onOpenChange={setAvisoNovaNotaFiscal}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle><CompanyText text={"Funcionalidade em Desenvolvimento"} /></AlertDialogTitle>
              <AlertDialogDescription>
                
                <CompanyText text={"Esta funcionalidade está em desenvolvimento. Por favor, utilize o botão \"Novo Recebimento\" para cadastrar equipamentos."} />
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction onClick={() => setAvisoNovaNotaFiscal(false)}>
                
                <CompanyText text={"Entendi"} />
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <ChaveAcessoModal
          open={fiscalBilling && modalChaveAcesso}
          onClose={() => setModalChaveAcesso(false)}
        />

        {fiscalBilling && modalCriarOrdem && (
          <CriarOrdemModal
            open={!!modalCriarOrdem}
            onClose={() => setModalCriarOrdem(null)}
            notaFiscal={modalCriarOrdem}
          />
        )}

        {/* Modal de Visualização da Nota Fiscal */}
        <Dialog open={fiscalBilling && !!notaFiscalSelecionada} onOpenChange={() => setNotaFiscalSelecionada(null)}>
          <DialogContent className="sm:max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                {notaFiscalSelecionada?.tipo === 'agrupada' ? companyUiText("Itens do Recebimento") : companyUiText("Detalhes da Nota Fiscal")}
              </DialogTitle>
              <DialogDescription>
                {notaFiscalSelecionada?.tipo === 'agrupada' 
                  ? companyUiText("Equipamentos recebidos nesta nota fiscal")
                  : companyUiText("Informações completas da nota fiscal eletrônica")}
              </DialogDescription>
            </DialogHeader>
            
            {notaFiscalSelecionada && notaFiscalSelecionada.tipo === 'agrupada' ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 p-4 bg-muted rounded-lg">
                  <div>
                    <span className="text-sm text-muted-foreground"><CompanyText text={"Nº Nota Fiscal"} /></span>
                    <p className="font-medium">{notaFiscalSelecionada.numero_nota}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground"><CompanyText text={"Cliente"} /></span>
                    <p className="font-medium">{notaFiscalSelecionada.cliente_nome}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground"><CompanyText text={"Data de Entrada"} /></span>
                    <p className="font-medium">
                      {new Date(notaFiscalSelecionada.data_entrada).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground"><CompanyText text={"Quantidade de Itens"} /></span>
                    <p className="font-medium">{notaFiscalSelecionada.quantidade_itens}</p>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-3"><CompanyText text={"Equipamentos Recebidos"} /></h3>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead><CompanyText text={"Nº Ordem"} /></TableHead>
                        <TableHead><CompanyText text={"Tipo de Equipamento"} /></TableHead>
                        <TableHead><CompanyText text={"Nº Série"} /></TableHead>
                        <TableHead><CompanyText text={"Data de Entrada"} /></TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {notaFiscalSelecionada.recebimentos.map((recebimento: any) => (
                        <TableRow key={recebimento.id}>
                          <TableCell className="font-medium">{recebimento.numero_ordem}</TableCell>
                          <TableCell>{recebimento.tipo_equipamento}</TableCell>
                          <TableCell>{recebimento.numero_serie || '-'}</TableCell>
                          <TableCell>
                            {new Date(recebimento.data_entrada).toLocaleDateString('pt-BR')}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                              {recebimento.status}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : notaFiscalSelecionada && (
              <div className="space-y-6">
                {/* Informações Gerais */}
                <div className="bg-gradient-secondary p-4 rounded-lg">
                  <h3 className="font-semibold text-lg mb-3"><CompanyText text={"Informações Gerais"} /></h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground"><CompanyText text={"Número da Nota"} /></p>
                      <p className="font-semibold text-primary">NF-{notaFiscalSelecionada.numero}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground"><CompanyText text={"Série"} /></p>
                      <p className="font-semibold">{notaFiscalSelecionada.serie}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground"><CompanyText text={"Data de Emissão"} /></p>
                      <p className="font-semibold">
                        {new Date(notaFiscalSelecionada.dataEmissao).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Status</p>
                      <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                        {notaFiscalSelecionada.status}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Informações do Cliente */}
                <div className="bg-card p-4 rounded-lg border">
                  <h3 className="font-semibold text-lg mb-3"><CompanyText text={"Cliente"} /></h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground"><CompanyText text={"Nome/Razão Social"} /></p>
                      <p className="font-semibold text-red-500">{notaFiscalSelecionada.cliente}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">CNPJ</p>
                      <p className="font-mono">{notaFiscalSelecionada.cnpjEmitente || 'Não informado'}</p>
                    </div>
                  </div>
                </div>

                {/* Chave de Acesso */}
                {notaFiscalSelecionada.chaveAcesso && (
                  <div className="bg-muted/30 p-4 rounded-lg">
                    <h3 className="font-semibold text-lg mb-3"><CompanyText text={"Chave de Acesso"} /></h3>
                    <p className="font-mono text-sm break-all bg-background p-2 rounded border">
                      {notaFiscalSelecionada.chaveAcesso}
                    </p>
                  </div>
                )}

                {/* Itens da Nota Fiscal */}
                {notaFiscalSelecionada.itens && notaFiscalSelecionada.itens.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-semibold text-lg"><CompanyText text={"Itens da Nota Fiscal"} /></h3>
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[120px]"><CompanyText text={"Código"} /></TableHead>
                            <TableHead><CompanyText text={"Descrição"} /></TableHead>
                            <TableHead className="w-[100px]">NCM</TableHead>
                            <TableHead className="w-[80px]"><CompanyText text={"Qtd"} /></TableHead>
                            <TableHead className="w-[100px]"><CompanyText text={"Valor Unit."} /></TableHead>
                            <TableHead className="w-[100px]"><CompanyText text={"Valor Total"} /></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {notaFiscalSelecionada.itens.map((item: any, index: number) => (
                            <TableRow key={index}>
                              <TableCell className="font-mono text-sm">{item.codigo}</TableCell>
                              <TableCell className="max-w-md">
                                <div className="truncate" title={item.descricao}>
                                  {item.descricao}
                                </div>
                              </TableCell>
                              <TableCell className="font-mono text-sm">{item.ncm}</TableCell>
                              <TableCell className="text-right">
                                {item.quantidade?.toFixed(2)} {item.unidade}
                              </TableCell>
                              <TableCell className="text-right">
                                $ {(item.valor_unitario || item.valorUnitario || 0).toFixed(2)}
                              </TableCell>
                              <TableCell className="text-right font-medium">
                                $ {(item.valor_total || item.valorTotal || 0).toFixed(2)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Total da Nota */}
                    <div className="bg-gradient-primary/10 p-4 rounded-lg">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold"><CompanyText text={"Total Geral da Nota:"} /></span>
                        <span className="text-xl font-bold text-primary">
                          $ {notaFiscalSelecionada.itens
                            .reduce((total: number, item: any) => total + (item.valor_total || item.valorTotal || 0), 0)
                            .toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-4">
                  <Button 
                    variant="outline" 
                    onClick={() => setNotaFiscalSelecionada(null)}
                    className="flex-1"
                  >
                    
                    <CompanyText text={"Fechar"} />
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Modal de Preview DANFE */}
        <PreviewDanfeModal
          open={fiscalBilling && !!previewDanfe}
          onClose={() => setPreviewDanfe(null)}
          dados={previewDanfe}
        />

        {followUp && empresaAtual?.id && (
          <FollowUpDialog open onOpenChange={(o) => !o && setFollowUp(null)} empresaId={empresaAtual.id}
            recebimentoId={followUp.recebimentoId} numeroOrdem={followUp.numeroOrdem} clienteNome={followUp.cliente} />
        )}
        {/* Modal Vincular NFe */}
        {fiscalBilling && vincularNFeModal && (
          <VincularNFeModal
            open={true}
            onClose={() => setVincularNFeModal(null)}
            recebimentoId={vincularNFeModal.recebimentoId}
            numeroOrdem={vincularNFeModal.numeroOrdem}
            onSuccess={() => recarregar()}
          />
        )}
      </div>
    </AppLayout>
  );
}
