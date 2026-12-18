import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { preparePDFPrint } from '@/lib/print-pdf';
import { deleteQuote } from '@/lib/delete-quote';
import { DeleteQuoteButton } from '@/components/DeleteQuoteButton';
import { Printer } from 'lucide-react';
import { numeroOrcamentoParaArquivo } from "@/lib/quote-filename";
import { isStaleQuoteSave, wouldZeroExistingPrice } from "@/lib/quote-save-guard";
import { hasFiscalBilling, usesStructuredPaymentTerms, parsePaymentTerms, formatPaymentTerms, PAYMENT_TERM_TYPES, type PaymentTermType } from "@/lib/company-features";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Calculator, FileText, DollarSign, ArrowLeft, Wrench, Settings, Package, Plus, Trash2, Download, Save, Camera, Upload, X, Minus, Eye, EyeOff, Link2, Mail, Copy, Check } from "lucide-react";
import { useState, useEffect, useMemo, useRef } from "react";
import { useClientes } from "@/hooks/use-clientes";
import { useCategoriasFinanceiras } from "@/hooks/use-categorias-financeiras";
import { QuoteIncomeCategoryDialog } from "@/components/QuoteIncomeCategoryDialog";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { FotoEquipamento } from "@/hooks/use-recebimentos";
import jsPDF from "jspdf";
import { applyMinimalPdfStyle, setPdfGridMode } from "@/lib/pdf-minimal";
import { addLogoToPDF } from "@/lib/pdf-logo-utils";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { translations } from "@/i18n/translations";
import { translateTerm } from "@/i18n/dynamicTerms";
import { AprovarOrcamentoModal } from "@/components/AprovarOrcamentoModal";
import { VincularOrdensModal } from "@/components/VincularOrdensModal";
import { EnviarPecasFornecedoresModal } from "@/components/EnviarPecasFornecedoresModal";
import { EnviarDocumentoEmailModal } from "@/components/EnviarDocumentoEmailModal";
import { EmailSentBadge } from "@/components/EmailSentBadge";
import { PrecificacaoModal } from "@/components/PrecificacaoModal";
interface ItemOrcamento {
  id: string;
  tipo: 'peca' | 'servico' | 'usinagem';
  descricao: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  codigo?: string;
  detalhes?: {
    material?: string;
    medidas?: string;
  };
}
export default function NovoOrcamento() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const analiseId = searchParams.get('analiseId');
  const ordemServicoId = searchParams.get('ordemServicoId');
  const editId = searchParams.get('editId');
  const orcamentoParaEdicao = location.state?.orcamento;
  const copiaOrcamento = location.state?.copiaOrcamento;
  const { empresaAtual } = useEmpresa();
  const { t, language } = useLanguage();
  
  // Usar ref para persistir o orçamento e evitar perda de dados em re-renders
  const orcamentoRef = useRef(orcamentoParaEdicao);
  
  // Ref para controlar se o número já foi gerado (evitar race condition)
  const numeroGeradoRef = useRef(false);
  const loadedFreshEditIdRef = useRef<string | null>(null);
  const hydratedEditIdRef = useRef<string | null>(null);
  const loadedUpdatedAtRef = useRef<string | null>(orcamentoParaEdicao?.updated_at || null);
  const salvandoOrcamentoRef = useRef(false);
  const [salvandoOrcamento, setSalvandoOrcamento] = useState(false);

  // Trigger para re-executar carregarDados após fetch via editId
  const [editFetchTick, setEditFetchTick] = useState(0);
  const targetEditId = editId || orcamentoParaEdicao?.id || null;
  
  // Atualizar ref apenas quando receber novo orçamento
  useEffect(() => {
    if (orcamentoParaEdicao && loadedFreshEditIdRef.current !== orcamentoParaEdicao.id) {
      orcamentoRef.current = orcamentoParaEdicao;
      loadedUpdatedAtRef.current = orcamentoParaEdicao.updated_at || null;
      numeroGeradoRef.current = true; // Número já definido pelo orçamento existente
    }
  }, [orcamentoParaEdicao]);

  // Sempre buscar a versão mais recente do orçamento no banco ao editar (evita sobrescrever com state antigo)
  useEffect(() => {
    if (!targetEditId || !empresaAtual?.id) return;
    if (loadedFreshEditIdRef.current === targetEditId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('orcamentos')
        .select('*')
        .eq('id', targetEditId)
        .eq('empresa_id', empresaAtual.id)
        .maybeSingle();
      if (error) {
        console.error('Erro ao buscar orçamento para edição:', error);
        return;
      }
      if (!cancelled && data) {
        orcamentoRef.current = data;
        loadedFreshEditIdRef.current = targetEditId;
        hydratedEditIdRef.current = null;
        loadedUpdatedAtRef.current = data.updated_at || null;
        numeroGeradoRef.current = true;
        setEditFetchTick((n) => n + 1);
      }
    })();
    return () => { cancelled = true; };
  }, [targetEditId, empresaAtual?.id]);

  // ===== Ações rápidas no topo da página (mesmos botões dos cards do Comercial) =====
  const [showVincularModalTop, setShowVincularModalTop] = useState(false);
  const [showAprovarModalTop, setShowAprovarModalTop] = useState(false);
  const [showSupplierModalTop, setShowSupplierModalTop] = useState(false);
  const [showEmailModalTop, setShowEmailModalTop] = useState(false);
  const [showPrecificacaoModalTop, setShowPrecificacaoModalTop] = useState(false);
  const [copiandoTop, setCopiandoTop] = useState(false);
  const [showDeleteDialogTop, setShowDeleteDialogTop] = useState(false);
  const [excluindoTop, setExcluindoTop] = useState(false);
  const orcamentoAtual = orcamentoRef.current as any;
  // A precificação salva na mesma tela altera o registro; recarrega a versão salva para que
  // o próximo "Salvar" não seja tratado como alteração feita em outra tela.
  const sincronizacaoPrecificacaoRef = useRef<Promise<void> | null>(null);
  const sincronizarAposPrecificacao = () => {
    const id = orcamentoRef.current?.id;
    if (!id || !empresaAtual?.id) return;
    sincronizacaoPrecificacaoRef.current = (async () => {
      const { data } = await supabase.from('orcamentos').select('*').eq('id', id).eq('empresa_id', empresaAtual.id).maybeSingle();
      if (data && orcamentoRef.current?.id === id) {
        orcamentoRef.current = { ...orcamentoRef.current, ...data };
        loadedUpdatedAtRef.current = data.updated_at || loadedUpdatedAtRef.current;
      }
    })();
  };

  const copiarOrcamentoTop = async () => {
    const orcamento = orcamentoRef.current as any;
    if (!orcamento?.id || !empresaAtual?.id || copiandoTop) return;
    setCopiandoTop(true);
    toast({ title: t('orcamentos.copyingQuote') });
    try {
      const anoAtual = new Date().getFullYear().toString().slice(-2);
      const { data: orcamentosExistentes } = await supabase
        .from('orcamentos')
        .select('numero')
        .eq('empresa_id', empresaAtual.id);
      let maiorNumero = 0;
      orcamentosExistentes?.forEach((o: any) => {
        const match = o.numero?.match(/^(\d+)\/(\d{2})$/);
        if (match && match[2] === anoAtual) {
          const num = parseInt(match[1], 10);
          if (num > maiorNumero) maiorNumero = num;
        }
      });
      const novoNumeroOrcamento = `${String(maiorNumero + 1).padStart(4, '0')}/${anoAtual}`;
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
          status: 'pendente',
          data_criacao: new Date().toISOString().split('T')[0]
        })
        .select()
        .single();
      if (errorOrcamento || !novoOrcamento) throw errorOrcamento;

      const { data: itensOriginais } = await supabase
        .from('itens_orcamento')
        .select('*')
        .eq('orcamento_id', orcamento.id);
      if (itensOriginais && itensOriginais.length > 0) {
        const novosItens = itensOriginais.map((item: any) => ({
          orcamento_id: novoOrcamento.id,
          empresa_id: empresaAtual.id,
          tipo: item.tipo,
          descricao: item.descricao,
          codigo: item.codigo,
          quantidade: item.quantidade,
          valor_unitario: item.valor_unitario,
          valor_total: item.valor_total,
          detalhes: item.detalhes
        }));
        await supabase.from('itens_orcamento').insert(novosItens);
      }

      const { data: fotosOriginais } = await supabase
        .from('fotos_orcamento')
        .select('*')
        .eq('orcamento_id', orcamento.id);
      if (fotosOriginais && fotosOriginais.length > 0) {
        const novasFotos = fotosOriginais.map((foto: any) => ({
          orcamento_id: novoOrcamento.id,
          empresa_id: empresaAtual.id,
          arquivo_url: foto.arquivo_url,
          nome_arquivo: foto.nome_arquivo,
          legenda: foto.legenda,
          apresentar_orcamento: foto.apresentar_orcamento,
          tipo: foto.tipo
        }));
        await supabase.from('fotos_orcamento').insert(novasFotos);
      }

      toast({ title: t('orcamentos.copyQuoteSuccess') });
      navigate(`/orcamentos/novo?editId=${novoOrcamento.id}`, { replace: true });
    } catch (error) {
      console.error('Erro ao copiar orçamento:', error);
      toast({ title: t('orcamentos.copyQuoteError'), variant: "destructive" });
    } finally {
      setCopiandoTop(false);
    }
  };

  const reprovarOrcamentoTop = async () => {
    const orcamento = orcamentoRef.current as any;
    if (!orcamento?.id) return;
    try {
      const { error } = await supabase
        .from('orcamentos')
        .update({ status: 'rejeitado' })
        .eq('id', orcamento.id);
      if (error) {
        console.error('Erro ao reprovar orçamento:', error);
        toast({ title: t('orcamentos.errorRejectingQuote'), variant: "destructive" });
        return;
      }
      toast({
        title: t('orcamentos.quoteRejected'),
        description: t('orcamentos.quoteRejectedDesc')
      });
      navigate('/orcamentos');
    } catch (error) {
      console.error('Erro ao reprovar orçamento:', error);
      toast({ title: t('orcamentos.errorRejectingQuote'), variant: "destructive" });
    }
  };

  const excluirOrcamentoTop = async () => {
    const orcamento = orcamentoRef.current as any;
    if (!orcamento?.id || !empresaAtual?.id || excluindoTop) return;
    setExcluindoTop(true);
    try {
      await deleteQuote(supabase, orcamento, empresaAtual.id);
      setShowDeleteDialogTop(false);
      toast({ title: language === 'en' ? 'Quote deleted' : language === 'es' ? 'Presupuesto eliminado' : 'Orçamento apagado' });
      navigate('/orcamentos');
    } catch (error: any) {
      toast({
        title: language === 'en' ? 'Could not delete quote' : language === 'es' ? 'No se pudo eliminar el presupuesto' : 'Não foi possível apagar o orçamento',
        description: error?.message,
        variant: 'destructive',
      });
    } finally {
      setExcluindoTop(false);
    }
  };

  const aprovarOrcamentoTopConfirm = () => {
    setShowAprovarModalTop(false);
    navigate('/orcamentos');
  };
  
  const {
    clientes,
    criarCliente
  } = useClientes();

  const { categorias, loading: loadingCategorias, adicionarCategoria } = useCategoriasFinanceiras();

  // Filtrar categorias de receita operacional (entrada)
  // Preferimos subcategorias (filhas), mas permitimos categoria mãe quando ela não possui filhas.
  const receitasOperacionais = useMemo(() => {
    const categoriaNaoOperacional = categorias.find(cat =>
      cat.tipo === 'mae' &&
      cat.classificacao === 'entrada' &&
      (cat.nome.toLowerCase().includes('não operacion') || cat.nome.toLowerCase().includes('nao operacion'))
    );

    const categoriasMaeComFilhas = new Set(
      categorias
        .filter(cat => cat.tipo === 'filha' && cat.categoriaMaeId)
        .map(cat => cat.categoriaMaeId as string)
    );

    return categorias.filter(cat => {
      if (cat.classificacao !== 'entrada') return false;

      if (cat.tipo === 'filha') {
        return !categoriaNaoOperacional || cat.categoriaMaeId !== categoriaNaoOperacional.id;
      }

      if (categoriaNaoOperacional && cat.id === categoriaNaoOperacional.id) {
        return false;
      }

      return !categoriasMaeComFilhas.has(cat.id);
    });
  }, [categorias]);
  
  const [dadosOrcamento, setDadosOrcamento] = useState({
    id: '', // Add id for editing
    tipoOrdem: '',
    tipoDocumento: 'proposal' as 'proposal' | 'invoice',
    numeroOrdem: '', // Will be generated automatically
    urgencia: false,
    cliente: '',
    clienteId: '', // Store client ID separately
    tag: '',
    solicitante: '',
    dataAbertura: new Date().toISOString().split('T')[0],
    numeroNota: '',
    numeroSerie: '',
    observacoes: '',
    status: 'pendente'
  });

  // Estados para informações comerciais
  const [discountMode, setDiscountMode] = useState<'percent' | 'amount'>('percent');
  const [informacoesComerciais, setInformacoesComerciais] = useState({
    taxExempt: false,
    urgencyFeeEnabled: false,
    urgencyFeePercentual: 0,
    valorTotal: 0,
    desconto: 0,
    valorComDesconto: 0,
    condicaoPagamento: '',
    garantia: '12',
    validadeProposta: '30',
    prazoEntrega: '',
    pedidoCompraMisto: '',
    pedidoCompraProduto: '',
    pedidoCompraServico: '',
    assuntoProposta: '',
    frete: 'CIF',
    freteIncluso: false,
    mostrarPecas: true,
    mostrarServicos: true,
    mostrarUsinagem: true,
    mostrarValores: true,
    mostrarValoresPecas: false
  });
  const [itensAnalise, setItensAnalise] = useState<{
    pecas: ItemOrcamento[];
    servicos: ItemOrcamento[];
    usinagem: ItemOrcamento[];
  }>({
    pecas: [],
    servicos: [],
    usinagem: []
  });
  const [analiseData, setAnaliseData] = useState<any>(null);
  const [laudoTecnicoOrdem, setLaudoTecnicoOrdem] = useState<{ pt: string; en: string }>({ pt: '', en: '' });
  const [fotos, setFotos] = useState<Array<FotoEquipamento & { apresentar_orcamento?: boolean; legenda?: string }>>([]);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [dadosTecnicos, setDadosTecnicos] = useState<{
    pressaoTrabalho: string;
    temperaturaTrabalho: string;
    fluidoTrabalho: string;
    camisa: string;
    hasteComprimento: string;
    curso: string;
    conexaoA: string;
    conexaoB: string;
    localInstalacao: string;
    potencia: string;
    ambienteTrabalho: string;
    categoriaEquipamento: string;
  } | null>(null);
  
  // Estados para histórico de orçamentos
  const [historicoOrcamento, setHistoricoOrcamento] = useState<any[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  
  // Estados para cadastro de novo cliente
  const [modalNovoCliente, setModalNovoCliente] = useState(false);
  const [novoClienteData, setNovoClienteData] = useState({
    nome: '',
    cnpj_cpf: '',
    email: '',
    telefone: '',
    endereco: '',
    cidade: '',
    estado: '',
    cep: ''
  });

  // Função para gerar próximo número de orçamento
  const gerarProximoNumero = async () => {
    try {
      const anoAtual = new Date().getFullYear().toString().slice(-2);
      
      // Buscar orçamentos do ano atual FILTRANDO POR EMPRESA para evitar colisão multi-tenant
      let query = supabase
        .from('orcamentos')
        .select('numero')
        .ilike('numero', `%/${anoAtual}`);
      
      if (empresaAtual?.id) {
        query = query.eq('empresa_id', empresaAtual.id);
      }

      const { data, error } = await query;

      if (error) {
        console.error('Erro ao buscar orçamentos:', error);
        return `0001/${anoAtual}`;
      }

      if (data && data.length > 0) {
        // Encontrar o MAIOR número sequencial (não o mais recente)
        let maiorSequencial = 0;
        data.forEach(orc => {
          const partes = orc.numero.split('/');
          if (partes.length === 2 && partes[1] === anoAtual) {
            const seq = parseInt(partes[0]);
            if (seq > maiorSequencial) {
              maiorSequencial = seq;
            }
          }
        });
        
        const proximoSequencial = maiorSequencial + 1;
        return `${proximoSequencial.toString().padStart(4, '0')}/${anoAtual}`;
      }

      // Se não encontrou nenhum orçamento do ano atual, começar com 0001
      return `0001/${anoAtual}`;
    } catch (error) {
      console.error('Erro ao gerar próximo número:', error);
      const anoAtual = new Date().getFullYear().toString().slice(-2);
      return `0001/${anoAtual}`;
    }
  };

  // Função para gerar próximo número de ordem de referência no formato MH-000-00
  const gerarProximaOrdemReferencia = async () => {
    try {
      const anoAtual = new Date().getFullYear().toString().slice(-2);
      
      // Buscar a última ordem de referência do ano atual
      const { data, error } = await supabase
        .from('orcamentos')
        .select('ordem_referencia')
        .not('ordem_referencia', 'is', null)
        .ilike('ordem_referencia', `MH-%-${anoAtual}`)
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) {
        console.error('Erro ao buscar última ordem de referência:', error);
        return `MH-001-${anoAtual}`;
      }

      if (data && data.length > 0 && data[0].ordem_referencia) {
        // Extrair o número sequencial: MH-XXX-YY
        const partes = data[0].ordem_referencia.split('-');
        if (partes.length === 3 && partes[0] === 'MH' && partes[2] === anoAtual) {
          const sequencial = parseInt(partes[1]) + 1;
          return `MH-${sequencial.toString().padStart(3, '0')}-${anoAtual}`;
        }
      }

      // Se não encontrou nenhuma ordem do ano atual, começar com 001
      return `MH-001-${anoAtual}`;
    } catch (error) {
      console.error('Erro ao gerar próxima ordem de referência:', error);
      const anoAtual = new Date().getFullYear().toString().slice(-2);
      return `MH-001-${anoAtual}`;
    }
  };

  // Função para carregar histórico de revisões do orçamento
  const carregarHistoricoOrcamento = async (orcamentoId: string) => {
    if (!orcamentoId) return;
    
    setCarregandoHistorico(true);
    try {
      const { data, error } = await supabase
        .from('historico_orcamentos')
        .select('*')
        .eq('orcamento_id', orcamentoId)
        .order('numero_revisao', { ascending: false });
      
      if (error) throw error;
      setHistoricoOrcamento(data || []);
      
      // Se há histórico, mostrar a seção
      if (data && data.length > 0) {
        setMostrarHistorico(true);
      }
    } catch (error) {
      console.error('Erro ao carregar histórico do orçamento:', error);
    } finally {
      setCarregandoHistorico(false);
    }
  };

  // Carregar histórico quando for edição
  useEffect(() => {
    if (dadosOrcamento.id && orcamentoParaEdicao) {
      carregarHistoricoOrcamento(dadosOrcamento.id);
    }
  }, [dadosOrcamento.id]);

  useEffect(() => {
    const carregarDados = async () => {
      // Usar ref para evitar perda de dados em re-renders
      const orcamentoEdicao = orcamentoRef.current;
      
      // Aguardar clientes serem carregados antes de processar edição
      if (orcamentoEdicao && clientes.length === 0) {
        return; // Aguardar próximo render com clientes carregados
      }

      // Se é edição, carregar dados do orçamento
      if (orcamentoEdicao) {
        // Não sobrescrever edições em andamento quando a lista de clientes recarrega
        if (hydratedEditIdRef.current === orcamentoEdicao.id) {
          return;
        }
        hydratedEditIdRef.current = orcamentoEdicao.id;
        loadedUpdatedAtRef.current = orcamentoEdicao.updated_at || loadedUpdatedAtRef.current;
        console.log('📥 Orçamento recebido para edição:', {
          id: orcamentoEdicao.id,
          numero: orcamentoEdicao.numero,
          cliente_id: orcamentoEdicao.cliente_id,
          cliente_nome: orcamentoEdicao.cliente_nome,
          objetoCompleto: orcamentoEdicao
        });
        
        // VALIDAÇÃO CRÍTICA: Verificar se o ID existe
        if (!orcamentoEdicao.id) {
          console.error('❌ ERRO CRÍTICO: Orçamento sem ID!', orcamentoEdicao);
          toast({
            title: companyUiText("Erro ao carregar orçamento"),
            description: companyUiText("O orçamento não possui um ID válido. Não é possível editar."),
            variant: "destructive"
          });
          navigate('/orcamentos');
          return;
        }
        
        console.log('✅ ID validado, carregando orçamento:', orcamentoEdicao.id);
        
        // Buscar cliente com normalização de strings para maior robustez
        const normalizarString = (str: string) => {
          return str.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        };
        
        const clienteEncontrado = clientes.find(c => {
          const nomeCliente = normalizarString(c.nome || '');
          const nomeOrcamento = normalizarString(orcamentoEdicao.cliente_nome || '');
          return nomeCliente === nomeOrcamento;
        });
        
        console.log('🔍 Debug - Edição de Orçamento:', {
          orcamentoId: orcamentoEdicao.id,
          clienteNomeBanco: orcamentoEdicao.cliente_nome,
          clienteIdBanco: orcamentoEdicao.cliente_id,
          clienteEncontrado: clienteEncontrado?.nome,
          clienteIdEncontrado: clienteEncontrado?.id,
          clienteIdFinal: orcamentoEdicao.cliente_id || clienteEncontrado?.id || ''
        });
        
        setDadosOrcamento({
          id: orcamentoEdicao.id || '',
          tipoOrdem: orcamentoEdicao.observacoes?.split('|')[0]?.replace('Tipo:', '')?.trim() || 'reforma',
          tipoDocumento: (orcamentoEdicao.observacoes?.includes('Documento: invoice') ? 'invoice' : 'proposal') as 'proposal' | 'invoice',
          numeroOrdem: orcamentoEdicao.numero || '',
          urgencia: false,
          cliente: orcamentoEdicao.cliente_nome || '',
          clienteId: orcamentoEdicao.cliente_id || clienteEncontrado?.id || '',
          tag: orcamentoEdicao.equipamento || '',
          solicitante: orcamentoEdicao.observacoes?.split('|')[1]?.replace('Solicitante:', '')?.trim() || '',
          dataAbertura: orcamentoEdicao.data_criacao ? new Date(orcamentoEdicao.data_criacao).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          numeroNota: orcamentoEdicao.numero_nota_entrada || (() => {
            const parte = orcamentoEdicao.observacoes?.split('|')?.find((p: string) => p.trim().startsWith('Nota:'));
            return parte ? parte.replace('Nota:', '').trim() : '';
          })(),
          numeroSerie: orcamentoEdicao.ordem_referencia || (() => {
            const parte = orcamentoEdicao.observacoes?.split('|')?.find((p: string) => p.trim().startsWith('Ordem Ref:') || p.trim().startsWith('Série:'));
            return parte ? parte.replace('Ordem Ref:', '').replace('Série:', '').trim() : '';
          })(),
          observacoes: orcamentoEdicao.descricao || '',
          status: orcamentoEdicao.status || 'pendente'
        });
        
        console.log('✅ Dados do orçamento configurados:', {
          id: orcamentoEdicao.id,
          numeroOrdem: orcamentoEdicao.numero,
          clienteId: orcamentoEdicao.cliente_id || clienteEncontrado?.id,
          status: orcamentoEdicao.status
        });

        // Carregar informações comerciais
        setInformacoesComerciais(prev => ({
          ...prev,
          taxExempt: Boolean(orcamentoEdicao.tax_exempt),
          urgencyFeeEnabled: Boolean((orcamentoEdicao as any).urgency_fee_enabled),
          urgencyFeePercentual: Number((orcamentoEdicao as any).urgency_fee_percentual) || 0,
          valorTotal: Number(orcamentoEdicao.valor) || 0,
          desconto: Number(orcamentoEdicao.desconto_percentual) || 0,
          condicaoPagamento: orcamentoEdicao.condicao_pagamento || '',
          prazoEntrega: orcamentoEdicao.prazo_entrega || '',
          assuntoProposta: orcamentoEdicao.assunto_proposta || '',
          frete: orcamentoEdicao.frete || 'CIF',
          garantia: orcamentoEdicao.garantia || '12',
          validadeProposta: orcamentoEdicao.validade_proposta || '30',
          mostrarValoresPecas: Boolean(orcamentoEdicao.mostrar_valores_pecas)
        }));

        // Carregar itens do orçamento
        const { data: itensData, error: itensError } = await supabase
          .from('itens_orcamento')
          .select('*')
          .eq('orcamento_id', orcamentoEdicao.id);

        if (!itensError && itensData) {
          const pecas = itensData.filter(i => i.tipo === 'peca').map(i => ({
            id: `peca-${i.id}`,
            tipo: 'peca' as const,
            descricao: i.descricao,
            codigo: i.codigo || '',
            quantidade: Number(i.quantidade),
            valorUnitario: Number(i.valor_unitario),
            valorTotal: Number(i.valor_total),
            detalhes: i.detalhes as { material?: string; medidas?: string } | undefined
          }));

          const servicos = itensData.filter(i => i.tipo === 'servico').map(i => ({
            id: `servico-${i.id}`,
            tipo: 'servico' as const,
            descricao: i.descricao,
            codigo: i.codigo || '',
            quantidade: Number(i.quantidade),
            valorUnitario: Number(i.valor_unitario),
            valorTotal: Number(i.valor_total),
            detalhes: i.detalhes as { material?: string; medidas?: string } | undefined
          }));

          const usinagem = itensData.filter(i => i.tipo === 'usinagem').map(i => ({
            id: `usinagem-${i.id}`,
            tipo: 'usinagem' as const,
            descricao: i.descricao,
            codigo: i.codigo || '',
            quantidade: Number(i.quantidade),
            valorUnitario: Number(i.valor_unitario),
            valorTotal: Number(i.valor_total),
            detalhes: i.detalhes as { material?: string; medidas?: string } | undefined
          }));

          setItensAnalise({ pecas, servicos, usinagem });
        }

        // Carregar fotos e dados técnicos do orçamento
        if (orcamentoEdicao.ordem_servico_id) {
          // Buscar fotos e dados técnicos através da ordem de serviço
          const { data: osData } = await supabase
            .from('ordens_servico')
            .select(`
              *,
              recebimentos!ordens_servico_recebimento_id_fkey (
                pressao_trabalho,
                temperatura_trabalho,
                fluido_trabalho,
                camisa,
                haste_comprimento,
                curso,
                conexao_a,
                conexao_b,
                local_instalacao,
                potencia,
                ambiente_trabalho,
                categoria_equipamento
              )
            `)
            .eq('id', orcamentoEdicao.ordem_servico_id)
            .single();

          if (osData) {
            // Carregar dados técnicos - priorizar recebimento, fallback para ordem de serviço
            const rec = osData.recebimentos;
            setLaudoTecnicoOrdem({
              pt: (osData as any).laudo_tecnico || '',
              en: (osData as any).laudo_tecnico_en || ''
            });
            const dadosTecnicosCarregados = {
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
            
            const temDadosTecnicos = Object.values(dadosTecnicosCarregados).some(v => v && v.trim() !== '');
            if (temDadosTecnicos) {
              setDadosTecnicos(dadosTecnicosCarregados);
            }

            // Carregar fotos
            if (osData.recebimento_id) {
              const { data: fotosData } = await supabase
                .from('fotos_equipamentos')
                .select('*')
                .eq('recebimento_id', osData.recebimento_id);

              if (fotosData) {
                setFotos(fotosData.map(f => ({
                  id: f.id,
                  arquivo_url: f.arquivo_url,
                  nome_arquivo: f.nome_arquivo,
                  apresentar_orcamento: f.apresentar_orcamento || false,
                  recebimento_id: f.recebimento_id,
                  legenda: f.legenda || null
                })));
              }
            }
          }
        } else if (orcamentoEdicao.ordem_referencia) {
          // Fallback: buscar ordem de serviço pelo número de referência
          const { data: osData } = await supabase
            .from('ordens_servico')
            .select(`
              *,
              recebimentos!ordens_servico_recebimento_id_fkey (
                pressao_trabalho,
                temperatura_trabalho,
                fluido_trabalho,
                camisa,
                haste_comprimento,
                curso,
                conexao_a,
                conexao_b,
                local_instalacao,
                potencia,
                ambiente_trabalho,
                categoria_equipamento
              )
            `)
            .eq('numero_ordem', orcamentoEdicao.ordem_referencia)
            .maybeSingle();

          if (osData) {
            // Carregar dados técnicos - priorizar recebimento, fallback para ordem de serviço
            const rec = osData.recebimentos;
            setLaudoTecnicoOrdem({
              pt: (osData as any).laudo_tecnico || '',
              en: (osData as any).laudo_tecnico_en || ''
            });
            const dadosTecnicosCarregados = {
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
            
            const temDadosTecnicos = Object.values(dadosTecnicosCarregados).some(v => v && v.trim() !== '');
            if (temDadosTecnicos) {
              setDadosTecnicos(dadosTecnicosCarregados);
            }

            // Carregar fotos do recebimento se existir
            if (osData.recebimento_id) {
              const { data: fotosReceb } = await supabase
                .from('fotos_equipamentos')
                .select('*')
                .eq('recebimento_id', osData.recebimento_id);

              if (fotosReceb && fotosReceb.length > 0) {
                setFotos(fotosReceb.map(f => ({
                  id: f.id,
                  arquivo_url: f.arquivo_url,
                  nome_arquivo: f.nome_arquivo,
                  apresentar_orcamento: f.apresentar_orcamento || false,
                  recebimento_id: f.recebimento_id,
                  legenda: f.legenda || null
                })));
              }
            }
          }

          // Também buscar fotos do próprio orçamento (podem existir adicionais)
          const { data: fotosOrcamento } = await supabase
            .from('fotos_orcamento')
            .select('*')
            .eq('orcamento_id', orcamentoEdicao.id);

          if (fotosOrcamento && fotosOrcamento.length > 0) {
            setFotos(prev => {
              const existingIds = new Set(prev.map(f => f.id));
              const novasFotos = fotosOrcamento
                .filter((f: any) => !existingIds.has(f.id))
                .map((f: any) => ({
                  id: f.id,
                  arquivo_url: f.arquivo_url,
                  nome_arquivo: f.nome_arquivo,
                  apresentar_orcamento: f.apresentar_orcamento || false,
                  recebimento_id: null,
                  legenda: f.legenda || null
                }));
              return [...prev, ...novasFotos];
            });
          }
        } else {
          // Sem ordem vinculada - só buscar fotos do orçamento
          const { data: fotosData } = await supabase
            .from('fotos_orcamento')
            .select('*')
            .eq('orcamento_id', orcamentoEdicao.id);

          if (fotosData) {
            setFotos(fotosData.map((f: any) => ({
              id: f.id,
              arquivo_url: f.arquivo_url,
              nome_arquivo: f.nome_arquivo,
              apresentar_orcamento: f.apresentar_orcamento || false,
              recebimento_id: null,
              legenda: f.legenda || null
            })));
          }
        }

        return; // Skip other loading logic for editing
      }

      // Gerar apenas número do orçamento se for novo e ainda não foi gerado
      if (!numeroGeradoRef.current) {
        const proximoNumero = await gerarProximoNumero();
        numeroGeradoRef.current = true; // Marcar como gerado para evitar re-geração
        setDadosOrcamento(prev => ({
          ...prev,
          numeroOrdem: proximoNumero,
          numeroSerie: '' // Deixar vazio - será gerado apenas se baseado em ordem de serviço
        }));
      }

      // Handle copiaOrcamento - copiar itens e fotos de orçamento existente
      if (copiaOrcamento) {
        const { itens, fotos: fotosCopia, equipamento } = copiaOrcamento;

        // Populate equipamento if available
        if (equipamento) {
          setDadosOrcamento(prev => ({ ...prev, tag: equipamento }));
        }

        // Parse items into pecas, servicos, usinagem
        if (itens && Array.isArray(itens) && itens.length > 0) {
          const pecas = itens.filter((i: any) => i.tipo === 'peca').map((i: any, idx: number) => ({
            id: `peca-copia-${idx}`,
            tipo: 'peca' as const,
            descricao: i.descricao || '',
            codigo: i.codigo || '',
            quantidade: Number(i.quantidade) || 1,
            valorUnitario: Number(i.valor_unitario) || 0,
            valorTotal: Number(i.valor_total) || 0,
            detalhes: i.detalhes as { material?: string; medidas?: string } | undefined,
          }));
          const servicos = itens.filter((i: any) => i.tipo === 'servico').map((i: any, idx: number) => ({
            id: `servico-copia-${idx}`,
            tipo: 'servico' as const,
            descricao: i.descricao || '',
            codigo: i.codigo || '',
            quantidade: Number(i.quantidade) || 1,
            valorUnitario: Number(i.valor_unitario) || 0,
            valorTotal: Number(i.valor_total) || 0,
            detalhes: i.detalhes as { material?: string; medidas?: string } | undefined,
          }));
          const usinagem = itens.filter((i: any) => i.tipo === 'usinagem').map((i: any, idx: number) => ({
            id: `usinagem-copia-${idx}`,
            tipo: 'usinagem' as const,
            descricao: i.descricao || '',
            codigo: i.codigo || '',
            quantidade: Number(i.quantidade) || 1,
            valorUnitario: Number(i.valor_unitario) || 0,
            valorTotal: Number(i.valor_total) || 0,
            detalhes: i.detalhes as { material?: string; medidas?: string } | undefined,
          }));
          setItensAnalise({ pecas, servicos, usinagem });
        }

        // Load photos (reuse URLs)
        if (fotosCopia && Array.isArray(fotosCopia) && fotosCopia.length > 0) {
          setFotos(fotosCopia.map((f: any) => ({
            id: f.id,
            arquivo_url: f.arquivo_url,
            nome_arquivo: f.nome_arquivo,
            apresentar_orcamento: f.apresentar_orcamento || false,
            recebimento_id: null,
            legenda: f.legenda || null,
          })));
        }

        return; // Don't proceed to ordemServicoId logic
      }

      if (ordemServicoId) {
        try {
          // Buscar dados da ordem de serviço no Supabase
          const { data: ordemServico, error } = await supabase
            .from('ordens_servico')
            .select(`
              *,
              recebimentos!ordens_servico_recebimento_id_fkey (
                numero_ordem,
                nota_fiscal,
                numero_serie,
                cliente_nome,
                cliente_cnpj,
                cliente_id,
                descricao_nfe,
                pressao_trabalho,
                temperatura_trabalho,
                fluido_trabalho,
                camisa,
                haste_comprimento,
                curso,
                conexao_a,
                conexao_b,
                local_instalacao,
                potencia,
                ambiente_trabalho,
                categoria_equipamento,
                fotos_equipamentos (
                  id,
                  arquivo_url,
                  nome_arquivo,
                  apresentar_orcamento,
                  legenda
                )
              )
            `)
            .eq('id', ordemServicoId)
            .maybeSingle();

          if (error) {
            console.error('Erro ao buscar ordem de serviço:', error);
            toast({
              title: companyUiText("Erro"),
              description: companyUiText("Erro ao carregar dados da ordem de serviço"),
              variant: "destructive"
            });
            return;
          }

          if (ordemServico) {
            // Reutilizar o número da ordem de serviço existente como Ordem Referência
            // (não gerar um novo número quando o orçamento é criado a partir de uma OS)
            console.log('🔎 [OrdemRef v2] OS carregada:', {
              os_id: ordemServico.id,
              os_numero_ordem: ordemServico.numero_ordem,
              recebimento_numero_ordem: ordemServico.recebimentos?.numero_ordem,
            });
            // PRIORIDADE: numero_ordem da OS sempre vence. Só cai no fallback se ambos estiverem vazios.
            const ordemRef =
              ordemServico.numero_ordem ||
              ordemServico.recebimentos?.numero_ordem ||
              '';
            console.log('🔎 [OrdemRef v2] valor final aplicado:', ordemRef);
            // Marcar como já gerado para impedir que outro fluxo sobrescreva
            numeroGeradoRef.current = true;
            
            // Preencher dados do orçamento com dados da ordem de serviço
            setDadosOrcamento(prev => ({
              ...prev,
              tipoOrdem: 'reforma', // Pode ajustar baseado no tipo_problema se necessário
              cliente: ordemServico.recebimentos?.cliente_nome || ordemServico.cliente_nome || '',
              clienteId: ordemServico.recebimentos?.cliente_id || '',
              solicitante: '',
              numeroNota: ordemServico.recebimentos?.nota_fiscal || '',
              numeroSerie: ordemRef, // SEMPRE usar o numero_ordem da OS (MH-XXX-YY)
              dataAbertura: new Date().toISOString().split('T')[0],
              observacoes: ordemServico.observacoes_tecnicas || '',
              tag: ordemServico.equipamento || ''
            }));

            // Carregar peças necessárias se existirem
            const pecasOS: ItemOrcamento[] = [];
            if (ordemServico.pecas_necessarias && Array.isArray(ordemServico.pecas_necessarias)) {
              ordemServico.pecas_necessarias.forEach((peca: any, index: number) => {
                pecasOS.push({
                  id: `peca-os-${index}`,
                  tipo: 'peca' as const,
                  descricao: peca.peca || peca.descricao || peca.nome || '',
                  quantidade: peca.quantidade || 1,
                  valorUnitario: 0,
                  valorTotal: 0,
                  detalhes: {
                    material: peca.material || '',
                    medidas: `${peca.medida1 || ''} x ${peca.medida2 || ''} x ${peca.medida3 || ''}`.replace(/ x  x /g, '').replace(/ x $/g, '')
                  }
                });
              });
            }

            // Carregar serviços necessários se existirem
            const servicosOS: ItemOrcamento[] = [];
            if (ordemServico.servicos_necessarios && Array.isArray(ordemServico.servicos_necessarios)) {
              ordemServico.servicos_necessarios.forEach((servico: any, index: number) => {
                servicosOS.push({
                  id: `servico-os-${index}`,
                  tipo: 'servico' as const,
                  descricao: servico.descricao || servico.servico || servico.nome || '',
                  quantidade: servico.quantidade || 1,
                  valorUnitario: 0,
                  valorTotal: 0
                });
              });
            }

            // Carregar usinagem necessária se existir
            const usinagemOS: ItemOrcamento[] = [];
            if (ordemServico.usinagem_necessaria && Array.isArray(ordemServico.usinagem_necessaria)) {
              ordemServico.usinagem_necessaria.forEach((usinagem: any, index: number) => {
                usinagemOS.push({
                  id: `usinagem-os-${index}`,
                  tipo: 'usinagem' as const,
                  descricao: usinagem.descricao || usinagem.trabalho || usinagem.nome || '',
                  quantidade: usinagem.quantidade || 1,
                  valorUnitario: 0,
                  valorTotal: 0
                });
              });
            }

            console.log('Peças carregadas:', pecasOS);
            console.log('Serviços carregados:', servicosOS);
            console.log('Usinagem carregada:', usinagemOS);

            setItensAnalise({
              pecas: pecasOS,
              servicos: servicosOS,
              usinagem: usinagemOS
            });

            // Inicializar assunto da proposta baseado na descricao_nfe (imutável) ou ordem de serviço
            const descricaoNfe = ordemServico.recebimentos?.descricao_nfe;
            const assuntoPadrao = descricaoNfe 
              ? descricaoNfe.toUpperCase().substring(0, 100)
              : `${ordemServico.tipo_problema?.toUpperCase() || 'SERVIÇO'} ${ordemServico.equipamento?.toUpperCase() || ''}`.substring(0, 100);
            
            setInformacoesComerciais(prev => ({
              ...prev,
              assuntoProposta: assuntoPadrao
            }));

            // Carregar fotos do equipamento
            if (ordemServico.recebimentos?.fotos_equipamentos) {
              setFotos(ordemServico.recebimentos.fotos_equipamentos);
            }

            // Carregar dados técnicos - priorizar recebimento, fallback para ordem de serviço
            const rec = ordemServico.recebimentos;
            setLaudoTecnicoOrdem({
              pt: (ordemServico as any).laudo_tecnico || '',
              en: (ordemServico as any).laudo_tecnico_en || ''
            });
            const dadosTecnicosCarregados = {
              pressaoTrabalho: rec?.pressao_trabalho || ordemServico.pressao_trabalho || '',
              temperaturaTrabalho: rec?.temperatura_trabalho || ordemServico.temperatura_trabalho || '',
              fluidoTrabalho: rec?.fluido_trabalho || ordemServico.fluido_trabalho || '',
              camisa: rec?.camisa || ordemServico.camisa || '',
              hasteComprimento: rec?.haste_comprimento || ordemServico.haste_comprimento || '',
              curso: rec?.curso || ordemServico.curso || '',
              conexaoA: rec?.conexao_a || ordemServico.conexao_a || '',
              conexaoB: rec?.conexao_b || ordemServico.conexao_b || '',
              localInstalacao: rec?.local_instalacao || ordemServico.local_instalacao || '',
              potencia: rec?.potencia || ordemServico.potencia || '',
              ambienteTrabalho: rec?.ambiente_trabalho || ordemServico.ambiente_trabalho || '',
              categoriaEquipamento: rec?.categoria_equipamento || ordemServico.categoria_equipamento || ''
            };
            
            // Verificar se há pelo menos um dado técnico preenchido
            const temDadosTecnicos = Object.values(dadosTecnicosCarregados).some(v => v && v.trim() !== '');
            if (temDadosTecnicos) {
              setDadosTecnicos(dadosTecnicosCarregados);
            }
          }
        } catch (error) {
          console.error('Erro ao carregar ordem de serviço:', error);
          toast({
            title: companyUiText("Erro"),
            description: companyUiText("Erro ao carregar dados da ordem de serviço"),
            variant: "destructive"
          });
        }
      } else if (analiseId) {
        const analises = JSON.parse(localStorage.getItem('analises') || '[]');
        const analise = analises.find((a: any) => a.id === analiseId);
        if (analise) {
          setAnaliseData(analise);

          // Buscar dados do recebimento original através do recebimentoId
          let dadosRecebimento = null;
          if (analise.recebimentoId) {
            const recebimentos = JSON.parse(localStorage.getItem('recebimentos') || '[]');
            dadosRecebimento = recebimentos.find((r: any) => r.id === analise.recebimentoId || r.numeroOrdem === analise.recebimentoId);
          }

          // Determinar tipo de ordem baseado no problema da análise
          let tipoOrdem = '';
          if (analise.problemas) {
            const problemas = analise.problemas.toLowerCase();
            if (problemas.includes('vazamento') || problemas.includes('danificado') || problemas.includes('quebrado')) {
              tipoOrdem = 'reparo';
            } else if (problemas.includes('reforma') || problemas.includes('recondicionamento')) {
              tipoOrdem = 'reforma';
            } else if (problemas.includes('manutenção') || problemas.includes('preventiva')) {
              tipoOrdem = 'manutencao';
            } else {
              tipoOrdem = 'reforma'; // Default para reforma se não conseguir identificar
            }
          }
          setDadosOrcamento(prev => ({
            ...prev,
            tipoOrdem: tipoOrdem,
            tag: analise.equipamento || dadosRecebimento?.tag || '',
            cliente: analise.cliente || dadosRecebimento?.cliente || '',
            solicitante: dadosRecebimento?.solicitante || '',
            numeroNota: dadosRecebimento?.notaFiscal || dadosRecebimento?.numeroNota || '',
            numeroSerie: dadosRecebimento?.numeroSerie || '',
            dataAbertura: new Date().toISOString().split('T')[0],
            observacoes: analise.observacoes || '',
            urgencia: dadosRecebimento?.urgencia || false
          }));

          // Carregar peças da análise
          const pecasAnalise: ItemOrcamento[] = (analise.pecasUtilizadas || []).map((peca: any, index: number) => ({
            id: `peca-${index}`,
            tipo: 'peca' as const,
            descricao: peca.peca || '',
            quantidade: peca.quantidade || 1,
            valorUnitario: 0,
            valorTotal: 0,
            detalhes: {
              material: peca.material,
              medidas: `${peca.medida1 || ''} x ${peca.medida2 || ''} x ${peca.medida3 || ''}`.replace(/ x  x /g, '').replace(/ x $/g, '')
            }
          }));

          // Carregar serviços da análise
          const servicosAnalise: ItemOrcamento[] = [];
          if (analise.servicosPreDeterminados) {
            Object.entries(analise.servicosPreDeterminados).forEach(([key, value]: [string, any]) => {
              if (value) {
                const quantidade = analise.servicosQuantidades?.[key] || 1;
                const nome = analise.servicosNomes?.[key] || key;
                servicosAnalise.push({
                  id: `servico-${key}`,
                  tipo: 'servico' as const,
                  descricao: nome,
                  quantidade,
                  valorUnitario: 0,
                  valorTotal: 0
                });
              }
            });
          }
          if (analise.servicosPersonalizados) {
            servicosAnalise.push({
              id: 'servico-personalizado',
              tipo: 'servico' as const,
              descricao: analise.servicosPersonalizados,
              quantidade: analise.servicosQuantidades?.personalizado || 1,
              valorUnitario: 0,
              valorTotal: 0
            });
          }

          // Carregar usinagem da análise
          const usinagemAnalise: ItemOrcamento[] = [];
          if (analise.usinagem) {
            Object.entries(analise.usinagem).forEach(([key, value]: [string, any]) => {
              if (value) {
                const quantidade = analise.usinagemQuantidades?.[key] || 1;
                const nome = analise.usinagemNomes?.[key] || key;
                usinagemAnalise.push({
                  id: `usinagem-${key}`,
                  tipo: 'usinagem' as const,
                  descricao: nome,
                  quantidade,
                  valorUnitario: 0,
                  valorTotal: 0
                });
              }
            });
          }
          if (analise.usinagemPersonalizada) {
            usinagemAnalise.push({
              id: 'usinagem-personalizada',
              tipo: 'usinagem' as const,
              descricao: analise.usinagemPersonalizada,
              quantidade: analise.usinagemQuantidades?.personalizada || 1,
              valorUnitario: 0,
              valorTotal: 0
            });
          }
          setItensAnalise({
            pecas: pecasAnalise,
            servicos: servicosAnalise,
            usinagem: usinagemAnalise
          });

          // Inicializar assunto da proposta baseado na análise
          if (analise.problemas) {
            setInformacoesComerciais(prev => ({
              ...prev,
              assuntoProposta: `REFORMA ${analise.equipamento?.toUpperCase() || ''}`.substring(0, 100)
            }));
          }
        }
      } else {
        // PROTEÇÃO: Só atualizar data se não estiver editando
        if (!dadosOrcamento.id && !orcamentoRef.current) {
          setDadosOrcamento(prev => ({
            ...prev,
            dataAbertura: new Date().toISOString().split('T')[0]
          }));
        }
      }
    };

    carregarDados();
  }, [analiseId, ordemServicoId, clientes, editFetchTick]); // editFetchTick re-dispara após fetch por editId

  const handleUploadFoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploadingFoto(true);
    try {
      for (const arquivo of Array.from(files)) {
        // Validação do arquivo
        if (!arquivo.type.startsWith('image/')) {
          toast({
            title: companyUiText("Erro"),
            description: companyUiFormat("O arquivo {{0}} não é uma imagem válida", [arquivo.name]),
            variant: "destructive"
          });
          continue;
        }

        if (arquivo.size > 10 * 1024 * 1024) {
          toast({
            title: companyUiText("Erro"),
            description: companyUiFormat("O arquivo {{0}} excede o tamanho máximo de 10MB", [arquivo.name]),
            variant: "destructive"
          });
          continue;
        }

        // Sanitiza o nome do arquivo
        const nomeArquivoLimpo = arquivo.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9.-]/g, '_')
          .replace(/_{2,}/g, '_');
        
        const nomeArquivo = `orcamentos/${Date.now()}_${nomeArquivoLimpo}`;
        
        // Upload do arquivo
        const { error: uploadError } = await supabase.storage
          .from('equipamentos')
          .upload(nomeArquivo, arquivo);

        if (uploadError) throw uploadError;

        // Obter URL pública
        const { data: urlData } = supabase.storage
          .from('equipamentos')
          .getPublicUrl(nomeArquivo);

        // Adicionar à lista de fotos
        const novaFoto = {
          id: `temp-${Date.now()}-${Math.random()}`,
          arquivo_url: urlData.publicUrl,
          nome_arquivo: arquivo.name,
          apresentar_orcamento: true,
          recebimento_id: null,
          legenda: null
        };

        setFotos(prev => [...prev, novaFoto]);
      }

      toast({
        title: companyUiText("Sucesso"),
        description: companyUiText("Fotos enviadas com sucesso")
      });
    } catch (error) {
      console.error('Erro ao fazer upload da foto:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro ao enviar fotos"),
        variant: "destructive"
      });
    } finally {
      setUploadingFoto(false);
      event.target.value = '';
    }
  };

  const removerFoto = (fotoId: string) => {
    setFotos(prev => prev.filter(f => f.id !== fotoId));
    toast({
      title: companyUiText("Sucesso"),
      description: companyUiText("Foto removida")
    });
  };

  const toggleApresentarOrcamento = (fotoId: string) => {
    setFotos(prev => prev.map(foto => 
      foto.id === fotoId 
        ? { ...foto, apresentar_orcamento: !foto.apresentar_orcamento }
        : foto
    ));
  };

  const atualizarLegenda = async (fotoId: string, novaLegenda: string) => {
    try {
      setFotos(prevFotos =>
        prevFotos.map(f =>
          f.id === fotoId ? { ...f, legenda: novaLegenda } : f
        )
      );

      // Só atualiza no banco se não for id temporário
      if (!fotoId.startsWith('temp-')) {
        const { error } = await supabase
          .from('fotos_equipamentos')
          .update({ legenda: novaLegenda })
          .eq('id', fotoId);

        if (error) throw error;
      }
    } catch (error) {
      console.error('Erro ao atualizar legenda:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Não foi possível atualizar a legenda"),
        variant: "destructive"
      });
    }
  };

  const handleSalvarNovoCliente = async () => {
    if (!novoClienteData.nome.trim()) {
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("O nome do cliente é obrigatório"),
        variant: "destructive"
      });
      return;
    }

    try {
      const novoCliente = await criarCliente(novoClienteData);
      
      if (novoCliente) {
        // Selecionar automaticamente o cliente recém-criado
        setDadosOrcamento(prev => ({
          ...prev,
          clienteId: novoCliente.id,
          cliente: novoCliente.nome
        }));
        
        // Limpar formulário e fechar modal
        setNovoClienteData({
          nome: '',
          cnpj_cpf: '',
          email: '',
          telefone: '',
          endereco: '',
          cidade: '',
          estado: '',
          cep: ''
        });
        setModalNovoCliente(false);
        
        toast({
          title: companyUiText("Sucesso"),
          description: companyUiText("Cliente cadastrado e selecionado com sucesso")
        });
      }
    } catch (error) {
      console.error('Erro ao criar cliente:', error);
    }
  };
  const atualizarValorItem = (categoria: 'pecas' | 'servicos' | 'usinagem', id: string, valorUnitario: number) => {
    somaAutomaticaRef.current = true;
    setItensAnalise(prev => {
      const novoItens = {
        ...prev
      };
      const item = novoItens[categoria].find(item => item.id === id);
      if (item) {
        item.valorUnitario = valorUnitario;
        item.valorTotal = item.quantidade * valorUnitario;
      }
      return novoItens;
    });
  };
  const atualizarQuantidadeItem = (categoria: 'pecas' | 'servicos' | 'usinagem', id: string, quantidade: number) => {
    somaAutomaticaRef.current = true;
    setItensAnalise(prev => {
      const novoItens = {
        ...prev
      };
      const item = novoItens[categoria].find(item => item.id === id);
      if (item) {
        item.quantidade = quantidade;
        item.valorTotal = item.quantidade * item.valorUnitario;
      }
      return novoItens;
    });
  };
  const atualizarDescricaoItem = (categoria: 'pecas' | 'servicos' | 'usinagem', id: string, descricao: string) => {
    setItensAnalise(prev => {
      const novoItens = {
        ...prev
      };
      const item = novoItens[categoria].find(item => item.id === id);
      if (item) {
        item.descricao = descricao;
      }
      return novoItens;
    });
  };
  const adicionarItemAdicional = (categoria: 'pecas' | 'servicos' | 'usinagem') => {
    const novoId = `${categoria}-adicional-${Date.now()}`;
    const tipoMap = {
      'pecas': 'peca',
      'servicos': 'servico',
      'usinagem': 'usinagem'
    } as const;
    const tipo = tipoMap[categoria];
    const novoItem: ItemOrcamento = {
      id: novoId,
      tipo: tipo,
      descricao: '',
      quantidade: 1,
      valorUnitario: 0,
      valorTotal: 0,
      detalhes: tipo === 'peca' ? {
        material: '',
        medidas: ''
      } : undefined
    };
    setItensAnalise(prev => ({
      ...prev,
      [categoria]: [...prev[categoria], novoItem]
    }));
  };
  const removerItem = (categoria: 'pecas' | 'servicos' | 'usinagem', id: string) => {
    setItensAnalise(prev => ({
      ...prev,
      [categoria]: prev[categoria].filter(item => item.id !== id)
    }));
  };
  const calcularTotalGeral = () => {
    const totalPecas = itensAnalise.pecas.reduce((total, item) => total + item.valorTotal, 0);
    const totalServicos = itensAnalise.servicos.reduce((total, item) => total + item.valorTotal, 0);
    const totalUsinagem = itensAnalise.usinagem.reduce((total, item) => total + item.valorTotal, 0);
    return totalPecas + totalServicos + totalUsinagem;
  };
  const calcularValorComDesconto = () => {
    const total = informacoesComerciais.valorTotal || 0;
    const desconto = total * (informacoesComerciais.desconto / 100);
    return total - desconto;
  };
  // Soma automática: quando o usuário edita preço/quantidade de peças, serviços ou usinagem,
  // o valor total do orçamento acompanha a soma dos itens sem precisar clicar na calculadora.
  const somaAutomaticaRef = useRef(false);
  useEffect(() => {
    if (!somaAutomaticaRef.current) return;
    const totalItens = calcularTotalGeral();
    if (totalItens > 0) {
      setInformacoesComerciais(prev => (prev.valorTotal === totalItens ? prev : { ...prev, valorTotal: totalItens }));
    }
  }, [itensAnalise]);

  // Auto-preencher assunto da proposta com o equipamento
  useEffect(() => {
    if (dadosOrcamento.tag && !informacoesComerciais.assuntoProposta) {
      setInformacoesComerciais(prev => ({
        ...prev,
        assuntoProposta: dadosOrcamento.tag
      }));
    }
  }, [dadosOrcamento.tag]);
  const salvarOrcamento = async () => {
    if (salvandoOrcamentoRef.current) return;
    const totalItens = itensAnalise.pecas.length + itensAnalise.servicos.length + itensAnalise.usinagem.length;
    if (!dadosOrcamento.tipoOrdem || !dadosOrcamento.cliente || totalItens === 0) {
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Preencha todos os campos obrigatórios e adicione pelo menos um item"),
        variant: "destructive"
      });
      return;
    }

    if (informacoesComerciais.urgencyFeeEnabled && !(Number(informacoesComerciais.urgencyFeePercentual) > 0)) {
      toast({
        title: "Urgency fee",
        description: companyUiText("Informe o percentual da taxa de urgência (ex.: 20% ou 30%) ou desligue a opção."),
        variant: "destructive"
      });
      return;
    }


    // Usar o valor total editado manualmente pelo usuário
    const valorFinal = informacoesComerciais.valorTotal;
    salvandoOrcamentoRef.current = true;
    setSalvandoOrcamento(true);
    
    try {
      // Se é edição (tem ID), verificar se houve alterações antes de salvar revisão
      if (dadosOrcamento.id) {
        await sincronizacaoPrecificacaoRef.current;
        // Buscar dados atuais do orçamento
        const { data: orcamentoAtual, error: errorBusca } = await supabase
          .from('orcamentos')
          .select('*')
          .eq('id', dadosOrcamento.id)
          .single();
        
        if (!errorBusca && orcamentoAtual) {
          if (isStaleQuoteSave(loadedUpdatedAtRef.current, orcamentoAtual.updated_at)) {
            toast({
              title: language === 'en' ? 'Quote updated elsewhere' : 'Orçamento alterado em outra tela',
              description: language === 'en'
                ? 'This quote was updated after you opened it. Reload the page before saving to avoid overwriting changes.'
                : 'Este orçamento foi alterado depois que você o abriu. Recarregue a página antes de salvar para não perder alterações.',
              variant: 'destructive',
            });
            return;
          }

          if (wouldZeroExistingPrice(orcamentoAtual.valor, valorFinal)) {
            const valorSalvo = Number(orcamentoAtual.valor).toLocaleString(language === 'en' ? 'en-US' : 'pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const msg = language === 'en'
              ? `This quote currently has a saved price of $${valorSalvo}. Are you sure you want to save it with $0.00?`
              : `Este orçamento está salvo com o valor de R$ ${valorSalvo}. Tem certeza que deseja salvá-lo com valor 0,00?`;
            if (!window.confirm(msg)) {
              return;
            }
          }

          // Verificar se houve alterações nos campos principais
          const houveAlteracaoCampos = 
            orcamentoAtual.equipamento !== (dadosOrcamento.tag || 'Equipamento não especificado') ||
            orcamentoAtual.cliente_nome !== dadosOrcamento.cliente ||
            Boolean(orcamentoAtual.tax_exempt) !== informacoesComerciais.taxExempt ||
            Boolean((orcamentoAtual as any).urgency_fee_enabled) !== informacoesComerciais.urgencyFeeEnabled ||
            Number((orcamentoAtual as any).urgency_fee_percentual || 0) !== Number(informacoesComerciais.urgencyFeePercentual || 0) ||
            Number(orcamentoAtual.valor) !== Number(valorFinal) ||
            Number(orcamentoAtual.desconto_percentual || 0) !== Number(informacoesComerciais.desconto) ||
            orcamentoAtual.condicao_pagamento !== (informacoesComerciais.condicaoPagamento || null) ||
            orcamentoAtual.prazo_entrega !== (informacoesComerciais.prazoEntrega || null) ||
            orcamentoAtual.frete !== (informacoesComerciais.frete || 'CIF');

          // Verificar se itens mudaram
          const { data: itensAtuaisCheck } = await supabase
            .from('itens_orcamento')
            .select('*')
            .eq('orcamento_id', dadosOrcamento.id);

          const todosItensNovos = [
            ...itensAnalise.pecas,
            ...itensAnalise.servicos,
            ...itensAnalise.usinagem
          ];

          const itensForamAlterados = 
            !itensAtuaisCheck ||
            itensAtuaisCheck.length !== todosItensNovos.length ||
            itensAtuaisCheck.some((itemAtual, idx) => {
              const itemNovo = todosItensNovos[idx];
              return !itemNovo ||
                itemAtual.descricao !== itemNovo.descricao ||
                Number(itemAtual.quantidade) !== Number(itemNovo.quantidade) ||
                Number(itemAtual.valor_unitario) !== Number(itemNovo.valorUnitario);
            });

          // Só criar revisão se houver alteração
          if (houveAlteracaoCampos || itensForamAlterados) {
            // Buscar último número de revisão
            const { data: ultimaRevisao } = await supabase
              .from('historico_orcamentos')
              .select('numero_revisao')
              .eq('orcamento_id', dadosOrcamento.id)
              .order('numero_revisao', { ascending: false })
              .limit(1)
              .maybeSingle();
            
            const proximaRevisao = (ultimaRevisao?.numero_revisao || 0) + 1;
            
            // Salvar snapshot do orçamento atual no histórico
            const { data: historicoSalvo, error: errorHistorico } = await supabase
              .from('historico_orcamentos')
              .insert({
                orcamento_id: dadosOrcamento.id,
                numero_revisao: proximaRevisao,
                numero: orcamentoAtual.numero,
                equipamento: orcamentoAtual.equipamento,
                cliente_nome: orcamentoAtual.cliente_nome,
                cliente_id: orcamentoAtual.cliente_id,
                tax_exempt: orcamentoAtual.tax_exempt,
                urgency_fee_enabled: Boolean((orcamentoAtual as any).urgency_fee_enabled),
                urgency_fee_percentual: Number((orcamentoAtual as any).urgency_fee_percentual) || 0,
                empresa_id: empresaAtual?.id,
                valor: orcamentoAtual.valor,
                desconto_percentual: orcamentoAtual.desconto_percentual,
                condicao_pagamento: orcamentoAtual.condicao_pagamento,
                prazo_entrega: orcamentoAtual.prazo_entrega,
                prazo_pagamento: orcamentoAtual.prazo_pagamento,
                assunto_proposta: orcamentoAtual.assunto_proposta,
                frete: orcamentoAtual.frete,
                garantia: orcamentoAtual.garantia,
                validade_proposta: orcamentoAtual.validade_proposta,
                descricao: orcamentoAtual.descricao,
                observacoes: orcamentoAtual.observacoes,
                observacoes_nota: orcamentoAtual.observacoes_nota,
                preco_desejado: orcamentoAtual.preco_desejado,
                impostos_percentual: orcamentoAtual.impostos_percentual,
                impostos_valor: orcamentoAtual.impostos_valor,
                comissao_percentual: orcamentoAtual.comissao_percentual,
                comissao_valor: orcamentoAtual.comissao_valor,
                percentuais_customizados: orcamentoAtual.percentuais_customizados,
                custos_variaveis: orcamentoAtual.custos_variaveis,
                total_custos_variaveis: orcamentoAtual.total_custos_variaveis,
                margem_contribuicao: orcamentoAtual.margem_contribuicao,
                percentual_margem: orcamentoAtual.percentual_margem,
                status: orcamentoAtual.status
              })
              .select()
              .single();
            
            if (errorHistorico) {
              console.error('Erro ao salvar histórico do orçamento:', errorHistorico);
            } else if (historicoSalvo) {
              // Buscar itens atuais do orçamento
              const { data: itensAtuais } = await supabase
                .from('itens_orcamento')
                .select('*')
                .eq('orcamento_id', dadosOrcamento.id);
              
              // Salvar itens no histórico
              if (itensAtuais && itensAtuais.length > 0) {
                const itensHistorico = itensAtuais.map(item => ({
                  historico_orcamento_id: historicoSalvo.id,
                  tipo: item.tipo,
                  codigo: item.codigo,
                  descricao: item.descricao,
                  quantidade: item.quantidade,
                  valor_unitario: item.valor_unitario,
                  valor_total: item.valor_total,
                  detalhes: item.detalhes
                }));
                
                await supabase
                  .from('historico_itens_orcamento')
                  .insert(itensHistorico);
              }
              
              toast({
                title: companyUiText("Revisão criada"),
                description: companyUiFormat("Versão anterior salva como REV {{0}}", [proximaRevisao])
              });
            }
          } else {
            console.log('✓ Nenhuma alteração detectada, revisão não criada');
          }
        }
      }
      
      // Gerar ordem de referência apenas se for baseado em ordem de serviço
      let ordemRef = dadosOrcamento.numeroSerie;
      if (orcamentoParaEdicao?.ordem_servico_id && (!ordemRef || !ordemRef.startsWith('MH-'))) {
        ordemRef = await gerarProximaOrdemReferencia();
      }

      // Criar dados para inserir no Supabase
    const orcamentoData = {
      numero: dadosOrcamento.numeroOrdem,
      cliente_nome: dadosOrcamento.cliente,
      cliente_id: dadosOrcamento.clienteId || null,
      equipamento: dadosOrcamento.tag || 'Equipamento não especificado',
        descricao: dadosOrcamento.observacoes || '',
        tax_exempt: informacoesComerciais.taxExempt,
        urgency_fee_enabled: informacoesComerciais.urgencyFeeEnabled,
        urgency_fee_percentual: Number(informacoesComerciais.urgencyFeePercentual) || 0,
        valor: valorFinal,
        desconto_percentual: informacoesComerciais.desconto,
        status: 'pendente',
        observacoes: `Tipo: ${dadosOrcamento.tipoOrdem} | Solicitante: ${dadosOrcamento.solicitante} | Documento: ${dadosOrcamento.tipoDocumento}`,
        numero_nota_entrada: dadosOrcamento.numeroNota || null,
        ordem_referencia: ordemRef,
        ordem_servico_id: ordemServicoId || null,
        condicao_pagamento: (informacoesComerciais.condicaoPagamento || (usesStructuredPaymentTerms(empresaAtual?.nome) ? formatPaymentTerms(30, 'NET') : '')) || null,
        prazo_entrega: informacoesComerciais.prazoEntrega || null,
        assunto_proposta: informacoesComerciais.assuntoProposta || null,
        frete: informacoesComerciais.frete || 'CIF',
        garantia: informacoesComerciais.garantia || null,
        validade_proposta: informacoesComerciais.validadeProposta || null,
        mostrar_valores_pecas: informacoesComerciais.mostrarValoresPecas,
        empresa_id: empresaAtual?.id || null
      };

      let response;
      if (dadosOrcamento.id) {
        console.log('🔄 ATUALIZANDO orçamento existente:', {
          id: dadosOrcamento.id,
          numero: dadosOrcamento.numeroOrdem,
          cliente: dadosOrcamento.cliente
        });
        
        // Atualizar orçamento existente
        response = await supabase
          .from('orcamentos')
          .update((() => { const { status: _s, ...rest } = orcamentoData as any; return rest; })())
          .eq('id', dadosOrcamento.id)
          .select()
          .single();
          
        console.log('✅ Orçamento atualizado:', response);
      } else {
        console.log('➕ CRIANDO novo orçamento:', {
          numero: dadosOrcamento.numeroOrdem,
          cliente: dadosOrcamento.cliente
        });
        
        // Criar novo orçamento
        response = await supabase
          .from('orcamentos')
          .insert(orcamentoData)
          .select()
          .single();
          
        console.log('✅ Novo orçamento criado:', response);
      }

      const { data, error } = response;

      if (error) {
        console.error('Erro ao salvar orçamento no Supabase:', error);
        toast({
          title: companyUiText("Erro"),
          description: companyUiText("Erro ao salvar orçamento no banco de dados"),
          variant: "destructive"
        });
        return;
      }

      const orcamentoId = data.id;
      orcamentoRef.current = data;
      loadedUpdatedAtRef.current = data.updated_at || loadedUpdatedAtRef.current;
      console.log('Orçamento salvo no Supabase:', data);

      // Deletar itens existentes se for atualização
      if (dadosOrcamento.id) {
        await supabase
          .from('itens_orcamento')
          .delete()
          .eq('orcamento_id', orcamentoId);
      }

      // Salvar itens do orçamento com deduplicação
      const todosItens = [
        ...itensAnalise.pecas.map(item => ({ ...item, tipo: 'peca' })),
        ...itensAnalise.servicos.map(item => ({ ...item, tipo: 'servico' })),
        ...itensAnalise.usinagem.map(item => ({ ...item, tipo: 'usinagem' }))
      ];

      // Deduplicar itens baseado em tipo + descricao + quantidade
      const itensUnicos = todosItens.reduce((acc, item) => {
        const chave = `${item.tipo}|${item.descricao}|${item.quantidade}`;
        if (!acc.has(chave)) {
          acc.set(chave, item);
        } else {
          // Se encontrar duplicata, manter o que tem maior valor (provavelmente o mais atualizado)
          const existente = acc.get(chave);
          if (item.valorTotal > existente.valorTotal) {
            acc.set(chave, item);
          }
        }
        return acc;
      }, new Map());

      const itensParaInserir = Array.from(itensUnicos.values()).map(item => ({
        orcamento_id: orcamentoId,
        tipo: item.tipo,
        descricao: item.descricao,
        codigo: item.codigo || null,
        quantidade: item.quantidade,
        valor_unitario: item.valorUnitario,
        valor_total: item.valorTotal,
        detalhes: item.detalhes || null,
        empresa_id: empresaAtual?.id || null
      }));

      if (itensParaInserir.length > 0) {
        const { error: itensError } = await supabase
          .from('itens_orcamento')
          .insert(itensParaInserir);

        if (itensError) {
          console.error('Erro ao salvar itens do orçamento:', itensError);
          toast({
            title: companyUiText("Aviso"),
            description: companyUiText("Orçamento salvo, mas houve erro ao salvar alguns itens"),
            variant: "destructive"
          });
        }
      }

      // Salvar fotos apenas se for orçamento em branco (sem ordem de serviço)
      if (!ordemServicoId) {
        // Obter URLs atuais das fotos no estado
        const urlsAtuais = fotos
          .map(f => f.arquivo_url)
          .filter(url => url && url.startsWith('https://'));
        
        // Buscar fotos existentes no banco para este orçamento
        const { data: fotosExistentes } = await supabase
          .from('fotos_orcamento')
          .select('id, arquivo_url')
          .eq('orcamento_id', orcamentoId);
        
        // Criar set de URLs existentes para comparação rápida
        const urlsExistentes = new Set(fotosExistentes?.map(f => f.arquivo_url) || []);
        
        // Deletar apenas fotos que foram removidas pelo usuário
        if (fotosExistentes && fotosExistentes.length > 0) {
          const fotosParaDeletar = fotosExistentes.filter(
            fotoExistente => !urlsAtuais.includes(fotoExistente.arquivo_url)
          );
          
          for (const foto of fotosParaDeletar) {
            await supabase
              .from('fotos_orcamento')
              .delete()
              .eq('id', foto.id);
          }
        }
        
        // Inserir APENAS fotos novas (que não existem no banco)
        const fotosNovas = fotos.filter(foto => 
          foto.arquivo_url && 
          foto.arquivo_url.startsWith('https://') &&
          !urlsExistentes.has(foto.arquivo_url)
        );
        
        if (fotosNovas.length > 0) {
          const fotosParaInserir = fotosNovas.map(foto => ({
            orcamento_id: orcamentoId,
            arquivo_url: foto.arquivo_url,
            nome_arquivo: foto.nome_arquivo,
            apresentar_orcamento: foto.apresentar_orcamento || false,
            legenda: foto.legenda || null,
            empresa_id: empresaAtual?.id || null
          }));

          const { error: fotosError } = await supabase
            .from('fotos_orcamento')
            .insert(fotosParaInserir);

          if (fotosError) {
            console.error('Erro ao salvar fotos do orçamento:', fotosError);
            toast({
              title: companyUiText("Aviso"),
              description: companyUiText("Orçamento salvo, mas houve erro ao salvar algumas fotos"),
              variant: "destructive"
            });
          }
        }
        
        // Atualizar metadados de fotos existentes (legenda, apresentar_orcamento)
        const fotosParaAtualizar = fotos.filter(foto => 
          foto.arquivo_url && urlsExistentes.has(foto.arquivo_url)
        );
        
        for (const foto of fotosParaAtualizar) {
          const fotoExistente = fotosExistentes?.find(f => f.arquivo_url === foto.arquivo_url);
          if (fotoExistente) {
            await supabase
              .from('fotos_orcamento')
              .update({
                apresentar_orcamento: foto.apresentar_orcamento || false,
                legenda: foto.legenda || null
              })
              .eq('id', fotoExistente.id);
          }
        }
      }
      
      // Atualizar status do recebimento se o orçamento está vinculado a uma ordem de serviço
      if (ordemServicoId) {
        const { data: ordemServico } = await supabase
          .from('ordens_servico')
          .select('recebimento_id')
          .eq('id', ordemServicoId)
          .maybeSingle();
        
        if (ordemServico?.recebimento_id) {
          await supabase
            .from('recebimentos')
            .update({ status: 'aguardando_aprovacao' })
            .eq('id', ordemServico.recebimento_id);
        }
      }
      
      // Após salvar com sucesso, recarregar histórico
      if (dadosOrcamento.id) {
        await carregarHistoricoOrcamento(dadosOrcamento.id);
      }
      
      toast({
        title: companyUiText("Sucesso"),
        description: companyUiFormat("Orçamento {{0}} {{1}} com sucesso!", [dadosOrcamento.numeroOrdem, dadosOrcamento.id ? 'atualizado' : 'criado'])
      });
      navigate("/orcamentos");
    } catch (error) {
      console.error('Erro ao salvar orçamento:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro inesperado ao salvar orçamento"),
        variant: "destructive"
      });
    } finally {
      salvandoOrcamentoRef.current = false;
      setSalvandoOrcamento(false);
    }
  };
  
  // Função para baixar PDF de revisão específica
  const handleBaixarPDFRevisao = async (revisao: any) => {
    try {
      // Buscar itens desta revisão
      const { data: itensRevisao } = await supabase
        .from('historico_itens_orcamento')
        .select('*')
        .eq('historico_orcamento_id', revisao.id);
      
      if (!itensRevisao) {
        throw new Error('Itens da revisão não encontrados');
      }

      // Organizar itens por tipo
      const itensRevisaoOrganizados = {
        pecas: itensRevisao.filter(i => i.tipo === 'peca').map(i => ({
          id: i.id,
          tipo: 'peca' as const,
          descricao: i.descricao,
          codigo: i.codigo || '',
          quantidade: Number(i.quantidade),
          valorUnitario: Number(i.valor_unitario),
          valorTotal: Number(i.valor_total),
          detalhes: i.detalhes
        })),
        servicos: itensRevisao.filter(i => i.tipo === 'servico').map(i => ({
          id: i.id,
          tipo: 'servico' as const,
          descricao: i.descricao,
          codigo: i.codigo || '',
          quantidade: Number(i.quantidade),
          valorUnitario: Number(i.valor_unitario),
          valorTotal: Number(i.valor_total),
          detalhes: i.detalhes
        })),
        usinagem: itensRevisao.filter(i => i.tipo === 'usinagem').map(i => ({
          id: i.id,
          tipo: 'usinagem' as const,
          descricao: i.descricao,
          codigo: i.codigo || '',
          quantidade: Number(i.quantidade),
          valorUnitario: Number(i.valor_unitario),
          valorTotal: Number(i.valor_total),
          detalhes: i.detalhes
        }))
      };

      // Buscar fotos do orçamento
      const { data: fotosRevisao } = await supabase
        .from('fotos_orcamento')
        .select('*')
        .eq('orcamento_id', revisao.orcamento_id)
        .eq('apresentar_orcamento', true);

      // ===== LAYOUT MODERNO =====
      {
        await gerarModernoDoFormulario({
          orcamento: {
            numero: revisao.numero,
            numero_revisao: revisao.numero_revisao,
            cliente_nome: revisao.cliente_nome,
            equipamento: revisao.equipamento,
            tax_exempt: Boolean(revisao.tax_exempt),
            urgency_fee_enabled: Boolean(revisao.urgency_fee_enabled),
            urgency_fee_percentual: Number(revisao.urgency_fee_percentual) || 0,
            valor: Number(revisao.valor) || 0,
            desconto_percentual: Math.min(100, Math.max(0, Number(revisao.desconto_percentual) || 0)),
            condicao_pagamento: revisao.condicao_pagamento,
            prazo_pagamento: revisao.prazo_pagamento,
            prazo_entrega: revisao.prazo_entrega,
            assunto_proposta: revisao.assunto_proposta,
            frete: revisao.frete || 'CIF',
            garantia: revisao.garantia,
            validade_proposta: revisao.validade_proposta,
            observacoes: revisao.observacoes || `Documento: ${dadosOrcamento.tipoDocumento}`,
            data_orcamento: revisao.data_revisao || revisao.created_at,
          },
          itens: itensRevisao,
          fotos: (fotosRevisao && fotosRevisao.length) ? fotosRevisao : fotos.filter(f => f.apresentar_orcamento),
        });
        toast({ title: companyUiText("PDF gerado com sucesso!"), description: companyUiFormat("Orçamento {{0}} REV {{1}}", [revisao.numero, revisao.numero_revisao]) });
        return;
      }

      // ===== GERAR PDF USANDO A MESMA LÓGICA DO EXPORTARPDF =====
      const tipoIdentificacao = empresaAtual?.tipo_identificacao || 'cnpj';
      const labelIdentificacao = tipoIdentificacao === 'ein' ? 'EIN' : tipoIdentificacao === 'ssn' ? 'SSN' : 'CNPJ';
      
      const EMPRESA_INFO = {
        nome: empresaAtual?.razao_social || empresaAtual?.nome || "N/A",
        cnpj: empresaAtual?.cnpj || "",
        telefone: empresaAtual?.telefone || "",
        email: empresaAtual?.email || "",
        labelIdentificacao
      };

      const doc = new jsPDF();

      applyMinimalPdfStyle(doc);
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;
      let yPosition = 10;

      // Definir posições das colunas da tabela
      const tableStartX = 20;
      const colDescricaoWidth = 70;
      const colQtdWidth = 18;
      const colCodigoWidth = 22;
      const colValorUnitWidth = 28;
      const colTotalWidth = 28;
      
      const colDescricao = tableStartX;
      const colQtd = colDescricao + colDescricaoWidth;
      const colCodigo = colQtd + colQtdWidth;
      const colValorUnit = colCodigo + colCodigoWidth;
      const colTotal = colValorUnit + colValorUnitWidth;

      // Função para adicionar detalhes decorativos
      const adicionarDetalheDecorativo = () => {
        doc.setFillColor(220, 38, 38);
        doc.triangle(pageWidth - 30, pageHeight - 30, pageWidth, pageHeight - 30, pageWidth, pageHeight, 'F');
        doc.setFillColor(0, 0, 0);
        doc.triangle(pageWidth - 15, pageHeight - 30, pageWidth, pageHeight - 30, pageWidth, pageHeight, 'F');
      };

      // Função para adicionar rodapé
      const adicionarRodape = () => {
        const totalPages = doc.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
          doc.setPage(i);
          adicionarDetalheDecorativo();
          doc.setFontSize(8);
          doc.setTextColor(128, 128, 128);
          doc.text(`Página ${i} de ${totalPages}`, 15, pageHeight - 10);
          doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, pageWidth - 60, pageHeight - 10);
        }
      };

      // Adicionar logo dinâmico
      await addLogoToPDF(doc, empresaAtual?.logo_url, pageWidth - 50, 8, 35, 20);

      // Cabeçalho
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text(EMPRESA_INFO.nome, 20, yPosition + 5);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`${EMPRESA_INFO.labelIdentificacao}: ${EMPRESA_INFO.cnpj}`, 20, yPosition + 12);
      doc.text(`Tel: ${EMPRESA_INFO.telefone}`, 20, yPosition + 17);
      doc.text(`Email: ${EMPRESA_INFO.email}`, 20, yPosition + 22);
      
      doc.setDrawColor(220, 38, 38);
      doc.setLineWidth(1);
      doc.line(20, yPosition + 28, pageWidth - 20, yPosition + 28);
      
      doc.setFillColor(220, 38, 38);
      doc.triangle(pageWidth - 20, 10, pageWidth, 10, pageWidth, 40, 'F');
      
      yPosition = 48;
      
      // Título com número da revisão
      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      const pdfTitleRev = dadosOrcamento.tipoDocumento === 'invoice' ? 'FATURA' : 'PROPOSTA COMERCIAL';
      doc.text(pdfTitleRev, pageWidth / 2, yPosition, { align: "center" });
      yPosition += 8;
      doc.setFontSize(12);
      doc.text(`REVISÃO ${revisao.numero_revisao}`, pageWidth / 2, yPosition, { align: "center" });
      doc.setTextColor(0, 0, 0);
      
      yPosition = 70;

      // Buscar CNPJ do cliente
      let cnpjCliente = '';
      if (revisao.cliente_id) {
        const { data: clienteData } = await supabase
          .from('clientes')
          .select('cnpj_cpf')
          .eq('id', revisao.cliente_id)
          .maybeSingle();
        
        if (clienteData) {
          cnpjCliente = clienteData.cnpj_cpf || '';
        }
      }

      // Informações do Cliente
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 10);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Informações do Cliente", pageWidth / 2, yPosition + 7, { align: "center" });
      yPosition += 10;
      
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      
      const colWidth = (pageWidth - 40) / 2;
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, colWidth, 8);
      doc.rect(20 + colWidth, yPosition, colWidth, 8);
      doc.text(`Nº Orçamento: ${revisao.numero} REV ${revisao.numero_revisao}`, 22, yPosition + 5.5);
      doc.text(`Data: ${new Date(revisao.data_revisao).toLocaleDateString('pt-BR')}`, 22 + colWidth, yPosition + 5.5);
      yPosition += 8;
      
      doc.rect(20, yPosition, pageWidth - 40, 8);
      doc.text(`Nome do Cliente: ${revisao.cliente_nome || 'N/A'}`, 22, yPosition + 5.5);
      yPosition += 8;
      
      doc.rect(20, yPosition, pageWidth - 40, 8);
      doc.text(`CNPJ: ${cnpjCliente || 'N/A'}`, 22, yPosition + 5.5);
      yPosition += 8;
      
      yPosition += 10;

      // Condições Comerciais
      setPdfGridMode(doc, true);
      const valorComDesconto = Number(revisao.valor) * (1 - (Number(revisao.desconto_percentual || 0) / 100));
      
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 10);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Condições Comerciais", pageWidth / 2, yPosition + 7, { align: "center" });
      yPosition += 10;
      
      const valorTotalFormatado = `$ ${valorComDesconto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
      const condicaoPagamento = revisao.condicao_pagamento || 'A combinar';
      const assunto = revisao.assunto_proposta || revisao.equipamento || 'REFORMA/MANUTENÇÃO';
      const prazoEntrega = revisao.prazo_entrega || '5 dias úteis';
      const garantia = revisao.garantia === 'sem' 
        ? 'Sem Garantia'
        : revisao.garantia === '12'
        ? '12 meses'
        : revisao.garantia === '6'
        ? '6 meses'
        : '12 meses';
      const validadeProposta = revisao.validade_proposta 
        ? `${revisao.validade_proposta} dias` 
        : '30 dias';
      const frete = revisao.frete || 'CIF';
      
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 8);
      doc.text(`Assunto: ${assunto}`, 22, yPosition + 5.5);
      yPosition += 8;
      
      const col3Width = (pageWidth - 40) / 3;
      doc.rect(20, yPosition, col3Width, 8);
      doc.rect(20 + col3Width, yPosition, col3Width, 8);
      doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
      doc.text(`Valor Total: ${valorTotalFormatado}`, 22, yPosition + 5.5);
      doc.text(`Condição Pagamento: ${condicaoPagamento}`, 22 + col3Width, yPosition + 5.5);
      doc.text(`Validade Proposta: ${validadeProposta}`, 22 + col3Width * 2, yPosition + 5.5);
      yPosition += 8;
      
      // Sale Tax + Total with Tax (apenas para MEC HYDRO - empresa dos EUA)
      const isMecHydro = empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO');
      if (isMecHydro) {
        const saleTaxRate = 0.085;
        const saleTaxValue = valorComDesconto * saleTaxRate;
        const totalWithTax = valorComDesconto + saleTaxValue;
        const saleTaxFormatado = `$ ${saleTaxValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
        const totalWithTaxFormatado = `$ ${totalWithTax.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
        
        doc.rect(20, yPosition, col3Width, 8);
        doc.rect(20 + col3Width, yPosition, col3Width, 8);
        doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
        doc.text(`Sale Tax (8.5%): ${saleTaxFormatado}`, 22, yPosition + 5.5);
        doc.text(`Total com Tax: ${totalWithTaxFormatado}`, 22 + col3Width, yPosition + 5.5);
        doc.text(`Prazo Entrega: ${prazoEntrega}`, 22 + col3Width * 2, yPosition + 5.5);
        yPosition += 8;
      } else {
        doc.rect(20, yPosition, col3Width, 8);
        doc.rect(20 + col3Width, yPosition, col3Width, 8);
        doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
        doc.text(`Prazo Entrega: ${prazoEntrega}`, 22, yPosition + 5.5);
        doc.text(`Garantia: ${garantia}`, 22 + col3Width, yPosition + 5.5);
        doc.text(`Frete: ${frete}`, 22 + col3Width * 2, yPosition + 5.5);
        yPosition += 8;
        yPosition += 10;
      }
      if (isMecHydro) {
        doc.rect(20, yPosition, col3Width, 8);
        doc.rect(20 + col3Width, yPosition, col3Width, 8);
        doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
        doc.text(`Garantia: ${garantia}`, 22, yPosition + 5.5);
        doc.text(`Frete: ${frete}`, 22 + col3Width, yPosition + 5.5);
        yPosition += 8;
        yPosition += 10;
      }

      setPdfGridMode(doc, false);

      // Tabela de Peças
      if (itensRevisaoOrganizados.pecas.length > 0) {
        if (yPosition > 210) {
          doc.addPage();
          yPosition = 20;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(220, 38, 38);
        doc.text('PEÇAS NECESSÁRIAS', 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 10;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setFillColor(220, 220, 220);
        doc.rect(20, yPosition, pageWidth - 40, 8, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, 8);

        doc.text('Descrição', colDescricao + 2, yPosition + 5.5);
        doc.text('Qtd.', colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text('Codigo', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text('Valor Unitario', colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
        doc.text('Valor Total', colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
        yPosition += 8;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        let totalPecas = 0;

        itensRevisaoOrganizados.pecas.forEach((item, index) => {
          if (yPosition > 270) {
            doc.addPage();
            yPosition = 20;
          }

          const descLines = doc.splitTextToSize(item.descricao || '', 66);
          const rowHeight = Math.max(8, descLines.length * 3.5 + 3);
          if (index % 2 === 0) {
            doc.setFillColor(245, 245, 245);
          } else {
            doc.setFillColor(255, 255, 255);
          }
          doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
          doc.setDrawColor(200, 200, 200);
          doc.rect(20, yPosition, pageWidth - 40, rowHeight);

          doc.text(descLines, colDescricao + 2, yPosition + 4);
          doc.text(item.quantidade.toString(), colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
          doc.text(item.codigo || '-', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
          
          const valorUnit = item.valorUnitario > 0 ? `$ ${item.valorUnitario.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorUnit, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
          const valorTot = item.valorTotal > 0 ? `$ ${item.valorTotal.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorTot, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
          totalPecas += item.valorTotal;

          yPosition += rowHeight;
        });

        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('Total de Peças', boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalPecasTexto = totalPecas > 0 ? `$ ${totalPecas.toFixed(2).replace('.', ',')}` : '';
        doc.text(totalPecasTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
        
        yPosition += 15;
      }

      // Tabela de Serviços (mesma lógica)
      if (itensRevisaoOrganizados.servicos.length > 0) {
        const espacoNecessario = 10 + 8 + 16;
        if (yPosition + espacoNecessario > pageHeight - 30) {
          adicionarRodape();
          doc.addPage();
          yPosition = 20;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(220, 38, 38);
        doc.text('SERVIÇOS A EXECUTAR', 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 10;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setFillColor(220, 220, 220);
        doc.rect(20, yPosition, pageWidth - 40, 8, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, 8);

        doc.text('Descrição', colDescricao + 2, yPosition + 5.5);
        doc.text('Qtd.', colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text('Codigo', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text('Valor Unitario', colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
        doc.text('Valor Total', colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
        yPosition += 8;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        let totalServicos = 0;

        itensRevisaoOrganizados.servicos.forEach((item, index) => {
          if (yPosition + 8 > pageHeight - 30) {
            adicionarRodape();
            doc.addPage();
            yPosition = 20;
          }

          const descLines = doc.splitTextToSize(item.descricao || '', 66);
          const rowHeight = Math.max(8, descLines.length * 3.5 + 3);
          if (index % 2 === 0) {
            doc.setFillColor(245, 245, 245);
          } else {
            doc.setFillColor(255, 255, 255);
          }
          doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
          doc.setDrawColor(200, 200, 200);
          doc.rect(20, yPosition, pageWidth - 40, rowHeight);

          doc.text(descLines, colDescricao + 2, yPosition + 4);
          doc.text(item.quantidade.toString(), colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
          doc.text(item.codigo || '-', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
          
          const valorUnit = item.valorUnitario > 0 ? `$ ${item.valorUnitario.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorUnit, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
          const valorTot = item.valorTotal > 0 ? `$ ${item.valorTotal.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorTot, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
          totalServicos += item.valorTotal;

          yPosition += rowHeight;
        });

        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('Total de Serviços', boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalServicosTexto = totalServicos > 0 ? `$ ${totalServicos.toFixed(2).replace('.', ',')}` : '';
        doc.text(totalServicosTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
        
        yPosition += 15;
      }

      // Tabela de Usinagem (mesma lógica)
      if (itensRevisaoOrganizados.usinagem.length > 0) {
        const espacoNecessario = 10 + 8 + 16;
        if (yPosition + espacoNecessario > pageHeight - 30) {
          adicionarRodape();
          doc.addPage();
          yPosition = 20;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(220, 38, 38);
        doc.text('USINAGEM NECESSÁRIA', 20, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += 10;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setFillColor(220, 220, 220);
        doc.rect(20, yPosition, pageWidth - 40, 8, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, 8);

        doc.text('Descrição', colDescricao + 2, yPosition + 5.5);
        doc.text('Qtd.', colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text('Codigo', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text('Valor Unitario', colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
        doc.text('Valor Total', colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
        yPosition += 8;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        let totalUsinagem = 0;

        itensRevisaoOrganizados.usinagem.forEach((item, index) => {
          if (yPosition + 8 > pageHeight - 30) {
            adicionarRodape();
            doc.addPage();
            yPosition = 20;
          }

          const descLines = doc.splitTextToSize(item.descricao || '', 66);
          const rowHeight = Math.max(8, descLines.length * 3.5 + 3);
          if (index % 2 === 0) {
            doc.setFillColor(245, 245, 245);
          } else {
            doc.setFillColor(255, 255, 255);
          }
          doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
          doc.setDrawColor(200, 200, 200);
          doc.rect(20, yPosition, pageWidth - 40, rowHeight);

          doc.text(descLines, colDescricao + 2, yPosition + 4);
          doc.text(item.quantidade.toString(), colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
          doc.text(item.codigo || '-', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
          
          const valorUnit = item.valorUnitario > 0 ? `$ ${item.valorUnitario.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorUnit, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
          const valorTot = item.valorTotal > 0 ? `$ ${item.valorTotal.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorTot, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
          totalUsinagem += item.valorTotal;

          yPosition += rowHeight;
        });

        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('Total de Usinagem', boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalUsinagemTexto = totalUsinagem > 0 ? `$ ${totalUsinagem.toFixed(2)}` : '';
        doc.text(totalUsinagemTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
        
        yPosition += 15;
      }

      // Adicionar fotos se existirem
      if (fotosRevisao && fotosRevisao.length > 0) {
        doc.addPage();
        let yPosFotos = 20;
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(220, 38, 38);
        doc.text('Fotos do Orçamento', 20, yPosFotos);
        doc.setTextColor(0, 0, 0);
        yPosFotos += 10;
        
        const fotosPorPagina = 4;
        const maxFotoWidth = 80;
        const maxFotoHeight = 55;
        const espacoHorizontal = 12;
        const espacoVertical = 12;
        
        for (let i = 0; i < fotosRevisao.length; i += fotosPorPagina) {
          if (i > 0) {
            doc.addPage();
            yPosFotos = 20;
          }
          
          const fotosPagina = fotosRevisao.slice(i, i + fotosPorPagina);
          
          for (let j = 0; j < fotosPagina.length; j++) {
            const col = j % 2;
            const row = Math.floor(j / 2);
            const xPos = 20 + col * (maxFotoWidth + espacoHorizontal);
            const yPos = yPosFotos + row * (maxFotoHeight + espacoVertical);
            
            try {
              await new Promise<void>((resolve) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                  const imgAspectRatio = img.width / img.height;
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
                  
                  doc.addImage(img, 'JPEG', xPos + xOffset, yPos + yOffset, finalWidth, finalHeight);
                  resolve();
                };
                img.onerror = () => resolve();
                img.src = fotosPagina[j].arquivo_url;
              });
            } catch (error) {
              console.error('Erro ao adicionar foto:', error);
            }
          }
        }
      }

      // Adicionar rodapés
      adicionarRodape();

      // Salvar PDF
      doc.save(`${language?.startsWith?.('pt') ? 'Orcamento' : 'Quote'} ${numeroOrcamentoParaArquivo(revisao.numero)} REV${revisao.numero_revisao}.pdf`);
      
      toast({
        title: companyUiText("PDF gerado com sucesso!"),
        description: companyUiFormat("Orçamento {{0}} REV {{1}}", [revisao.numero, revisao.numero_revisao])
      });
    } catch (error) {
      console.error('Erro ao gerar PDF da revisão:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro ao gerar PDF da revisão"),
        variant: "destructive"
      });
    }
  };
  // Gera o PDF no layout moderno usando exatamente o que está na tela (salvo ou não).
  const gerarModernoDoFormulario = async (override?: { orcamento?: any; itens?: any[]; fotos?: any[] }, capturar?: (bytes: ArrayBuffer, name: string) => void) => {
    const { gerarOrcamentoModernoPDF } = await import('@/lib/orcamento-modern-pdf');
    const ordemRef = dadosOrcamento.numeroSerie || '';
    let findings = '';
    if (ordemRef) {
      const { data } = await supabase
        .from('ordens_servico')
        .select('descricao_problema, tipo_problema')
        .eq('numero_ordem', ordemRef)
        .eq('empresa_id', empresaAtual?.id || '')
        .limit(1);
      const r: any = data?.[0];
      findings = r?.descricao_problema || r?.tipo_problema || '';
    }
    let clienteDoc = '';
    if (dadosOrcamento.clienteId) {
      const { data } = await supabase.from('clientes').select('cnpj_cpf').eq('empresa_id', empresaAtual?.id || '').eq('id', dadosOrcamento.clienteId).maybeSingle();
      clienteDoc = data?.cnpj_cpf || '';
    }
    const orcamento = {
      id: orcamentoRef.current?.id,
      ordem_servico_id: orcamentoRef.current?.ordem_servico_id,
      numero: dadosOrcamento.numeroOrdem,
      cliente_nome: dadosOrcamento.cliente,
      equipamento: dadosOrcamento.tag,
      tax_exempt: informacoesComerciais.taxExempt,
      urgency_fee_enabled: informacoesComerciais.urgencyFeeEnabled,
      urgency_fee_percentual: Number(informacoesComerciais.urgencyFeePercentual) || 0,
      valor: informacoesComerciais.valorTotal || 0,
      desconto_percentual: Number(informacoesComerciais.desconto) || 0,
      observacoes: `Documento: ${dadosOrcamento.tipoDocumento}`,
      numero_nota_entrada: dadosOrcamento.numeroNota || null,
      numero_pedido: orcamentoRef.current?.numero_pedido || null,
      status: orcamentoRef.current?.status || null,
      ordem_referencia: ordemRef || null,
      condicao_pagamento: (informacoesComerciais.condicaoPagamento || (usesStructuredPaymentTerms(empresaAtual?.nome) ? formatPaymentTerms(30, 'NET') : '')) || null,
      prazo_entrega: informacoesComerciais.prazoEntrega || null,
      assunto_proposta: informacoesComerciais.assuntoProposta || null,
      frete: informacoesComerciais.frete || 'CIF',
      garantia: informacoesComerciais.garantia || null,
      validade_proposta: informacoesComerciais.validadeProposta || null,
      mostrar_valores_pecas: informacoesComerciais.mostrarValoresPecas,
      data_orcamento: dadosOrcamento.dataAbertura,
      ...(override?.orcamento || {}),
    };
    const itens = override?.itens || [
      ...(informacoesComerciais.mostrarPecas ? itensAnalise.pecas.map(i => ({ ...i, tipo: 'peca' })) : []),
      ...(informacoesComerciais.mostrarServicos ? itensAnalise.servicos.map(i => ({ ...i, tipo: 'servico' })) : []),
      ...(informacoesComerciais.mostrarUsinagem ? itensAnalise.usinagem.map(i => ({ ...i, tipo: 'usinagem' })) : []),
    ];
    const fotosPdf = override?.fotos || fotos.filter(f => f.apresentar_orcamento);
    const laudo = (language === 'pt-BR'
      ? laudoTecnicoOrdem.pt || laudoTecnicoOrdem.en
      : laudoTecnicoOrdem.en || laudoTecnicoOrdem.pt) || '';
    await gerarOrcamentoModernoPDF({
      orcamento,
      itens,
      fotos: fotosPdf as any,
      dadosTecnicos,
      laudo,
      findings,
      clienteDoc,
      empresa: empresaAtual,
      language,
      capturar,
    });
  };

  const exportarPDF = async () => {
    try {
      await gerarModernoDoFormulario();
      toast({ title: companyUiText("Sucesso"), description: companyUiText("PDF exportado com sucesso!") });
    } catch (e: any) {
      console.error('Erro no PDF moderno:', e);
      toast({ title: companyUiText("Erro"), description: companyUiFormat("Erro ao gerar PDF: {{0}}", [e?.message || e]), variant: "destructive" });
    }
    return;
  };

  const imprimirPDF = async () => {
    let print: ReturnType<typeof preparePDFPrint> | undefined;
    try {
      print = preparePDFPrint();
      await gerarModernoDoFormulario(undefined, print.show);
    } catch (error: any) {
      print?.close();
      toast({ title: 'Print', description: error?.message || 'Could not print PDF', variant: 'destructive' });
    }
  };

  // Layout antigo (desativado — mantido apenas como referência)
  const exportarPDFAntigo = async () => {
    const tipoIdentificacao = empresaAtual?.tipo_identificacao || 'cnpj';
    const labelIdentificacao = tipoIdentificacao === 'ein' ? 'EIN' : tipoIdentificacao === 'ssn' ? 'SSN' : 'CNPJ';
    
    const EMPRESA_INFO = {
      nome: empresaAtual?.razao_social || empresaAtual?.nome || "N/A",
      cnpj: empresaAtual?.cnpj || "",
      telefone: empresaAtual?.telefone || "",
      email: empresaAtual?.email || "",
      labelIdentificacao
    };

    const doc = new jsPDF();

    applyMinimalPdfStyle(doc);
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    let yPosition = 10;

    // Definir posições das colunas da tabela - ORDEM CORRETA: Descrição → Qtd → Codigo → Valor Unitario → Valor Total
    const tableStartX = 20;
    const tableWidth = pageWidth - 50; // ~160mm para garantir margens adequadas
    
    // Definir larguras de cada coluna (ordem correta) - total 160mm
    const colDescricaoWidth = 70;      // Descrição (maior coluna)
    const colQtdWidth = 18;            // Qtd (pequena, centralizada)
    const colCodigoWidth = 22;         // Codigo (números)
    const colValorUnitWidth = 28;      // Valor Unitario
    const colTotalWidth = 28;          // Valor Total
    
    // Calcular posições iniciais (x) de cada coluna (da esquerda para direita)
    const colDescricao = tableStartX;
    const colQtd = colDescricao + colDescricaoWidth;
    const colCodigo = colQtd + colQtdWidth;
    const colValorUnit = colCodigo + colCodigoWidth;
    const colTotal = colValorUnit + colValorUnitWidth;

    // Função para adicionar detalhes decorativos (triângulos vermelhos e pretos)
    const adicionarDetalheDecorativo = () => {
      doc.setFillColor(220, 38, 38);
      doc.triangle(pageWidth - 30, pageHeight - 30, pageWidth, pageHeight - 30, pageWidth, pageHeight, 'F');
      doc.setFillColor(0, 0, 0);
      doc.triangle(pageWidth - 15, pageHeight - 30, pageWidth, pageHeight - 30, pageWidth, pageHeight, 'F');
    };

    // Função para adicionar rodapé
    const adicionarRodape = () => {
      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        adicionarDetalheDecorativo();
        doc.setFontSize(8);
        doc.setTextColor(128, 128, 128);
        doc.text(`Página ${i} de ${totalPages}`, 15, pageHeight - 10);
        doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, pageWidth - 60, pageHeight - 10);
      }
    };

    // Função para criar tabelas formatadas
    const criarTabela = (titulo: string, dados: Array<{label: string, value: string}>, corTitulo: number[] = [128, 128, 128]) => {
      if (dados.length === 0) return;
      
      if (yPosition > 210) {
        doc.addPage();
        yPosition = 20;
      }
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(255, 255, 255);
      doc.setFillColor(corTitulo[0], corTitulo[1], corTitulo[2]);
      doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
      doc.text(titulo.toUpperCase(), pageWidth / 2, yPosition + 7, { align: 'center' });
      yPosition += 10;
      
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setLineWidth(0.1);
      
      const rowHeight = 10;
      dados.forEach((item, index) => {
        if (index % 2 === 0) {
          doc.setFillColor(245, 245, 245);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, rowHeight);
        
        doc.setFont('helvetica', 'bold');
        doc.text(item.label, 25, yPosition + 7);
        doc.setFont('helvetica', 'normal');
        const valorLines = doc.splitTextToSize(item.value, pageWidth - 110);
        
        if (valorLines.length > 1) {
          const extraHeight = (valorLines.length - 1) * 5;
          doc.setFillColor(index % 2 === 0 ? 245 : 255, index % 2 === 0 ? 245 : 255, index % 2 === 0 ? 245 : 255);
          doc.rect(20, yPosition, pageWidth - 40, rowHeight + extraHeight, 'F');
          doc.setDrawColor(200, 200, 200);
          doc.rect(20, yPosition, pageWidth - 40, rowHeight + extraHeight);
          
          doc.setFont('helvetica', 'bold');
          doc.text(item.label, 25, yPosition + 7);
          doc.setFont('helvetica', 'normal');
          doc.text(valorLines, 95, yPosition + 7);
          yPosition += rowHeight + extraHeight;
        } else {
          doc.text(item.value, 95, yPosition + 7);
          yPosition += rowHeight;
        }
      });
      
      yPosition += 10;
    };

    // Adicionar logo dinâmico
    await addLogoToPDF(doc, empresaAtual?.logo_url, pageWidth - 50, 8, 35, 20);

    // Cabeçalho com informações da empresa
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(EMPRESA_INFO.nome, 20, yPosition + 5);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`${EMPRESA_INFO.labelIdentificacao}: ${EMPRESA_INFO.cnpj}`, 20, yPosition + 12);
    doc.text(`Tel: ${EMPRESA_INFO.telefone}`, 20, yPosition + 17);
    doc.text(`Email: ${EMPRESA_INFO.email}`, 20, yPosition + 22);
    
    // Linha separadora vermelha
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(1);
    doc.line(20, yPosition + 28, pageWidth - 20, yPosition + 28);
    
    // Triângulo decorativo vermelho no canto superior direito
    doc.setFillColor(220, 38, 38);
    doc.triangle(pageWidth - 20, 10, pageWidth, 10, pageWidth, 40, 'F');
    
    yPosition = 48;
    
    // Título "PROPOSTA COMERCIAL" em vermelho
    // Obter traduções do PDF
    const pdfT = translations[language as keyof typeof translations]?.pdf || translations['pt-BR'].pdf;
    
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(220, 38, 38);
    const pdfTitle = dadosOrcamento.tipoDocumento === 'invoice' ? (pdfT.invoice || 'INVOICE') : pdfT.commercialProposal;
    doc.text(pdfTitle, pageWidth / 2, yPosition, { align: "center" });
    doc.setTextColor(0, 0, 0);
    
    yPosition = 65;

    // Buscar dados do cliente
    let cnpjCliente = '';
    if (dadosOrcamento.clienteId) {
      const { data: clienteData } = await supabase
        .from('clientes')
        .select('cnpj_cpf')
        .eq('id', dadosOrcamento.clienteId)
        .maybeSingle();
      
      if (clienteData) {
        cnpjCliente = clienteData.cnpj_cpf || '';
      }
    } else if (dadosOrcamento.cliente) {
      // Buscar por nome como fallback (para orçamentos antigos sem cliente_id)
      const { data: clienteData } = await supabase
        .from('clientes')
        .select('cnpj_cpf')
        .eq('nome', dadosOrcamento.cliente)
        .maybeSingle();
      
      if (clienteData) {
        cnpjCliente = clienteData.cnpj_cpf || '';
      }
    }

    // === INFORMAÇÕES DO CLIENTE ===
    // Verificar se precisa de nova página
    if (yPosition + 30 > pageHeight - 30) {
      adicionarRodape();
      doc.addPage();
      yPosition = 20;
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
    doc.text(`${pdfT.quoteNumber}: ${dadosOrcamento.numeroOrdem || 'N/A'}`, 22, yPosition + 5.5);
    doc.text(`${pdfT.date}: ${new Date().toLocaleDateString(language === 'en' ? 'en-US' : 'pt-BR')}`, 22 + colWidth, yPosition + 5.5);
    yPosition += 8;
    
    // Segunda linha: Nome do Cliente (linha inteira)
    doc.rect(20, yPosition, pageWidth - 40, 8);
    doc.text(`${pdfT.clientName}: ${dadosOrcamento.cliente || 'N/A'}`, 22, yPosition + 5.5);
    yPosition += 8;
    
    // Terceira linha: CNPJ (linha inteira)
    doc.rect(20, yPosition, pageWidth - 40, 8);
    doc.text(`${pdfT.taxId}: ${cnpjCliente || 'N/A'}`, 22, yPosition + 5.5);
    yPosition += 8;
    
    yPosition += 10;

    // === CONDIÇÕES COMERCIAIS ===
    setPdfGridMode(doc, true);
    const valorComDesconto = calcularValorComDesconto();
    const valorTotal = calcularTotalGeral();
    const dataValidade = new Date();
    dataValidade.setDate(dataValidade.getDate() + 30);
    
    // Verificar se precisa de nova página
    if (yPosition + 40 > pageHeight - 30) {
      adicionarRodape();
      doc.addPage();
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
    
    const valorTotalFormatado = `$ ${valorComDesconto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
    const condicaoPagamento = (informacoesComerciais.condicaoPagamento || (usesStructuredPaymentTerms(empresaAtual?.nome) ? formatPaymentTerms(30, 'NET') : '')) || 'A combinar';
    const dataGeracao = new Date().toLocaleDateString('pt-BR');
    const validadeProposta = informacoesComerciais.validadeProposta 
      ? `${informacoesComerciais.validadeProposta} dias` 
      : '30 dias';
    
    const assunto = informacoesComerciais.assuntoProposta || dadosOrcamento.tag || 'REFORMA/MANUTENÇÃO';
    const prazoEntrega = informacoesComerciais.prazoEntrega || '5 dias úteis';
    const garantia = informacoesComerciais.garantia === 'sem' 
      ? 'Sem Garantia'
      : informacoesComerciais.garantia === '12'
      ? '12 meses'
      : informacoesComerciais.garantia === '6'
      ? '6 meses'
      : '12 meses';
    const frete = informacoesComerciais.frete || 'CIF';
    
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    
    // Primeira linha: Assunto (span full width)
    doc.setDrawColor(200, 200, 200);
    doc.rect(20, yPosition, pageWidth - 40, 8);
    doc.text(`${pdfT.subject}: ${assunto}`, 22, yPosition + 5.5);
    yPosition += 8;
    
    // Segunda linha: Total Value + Payment Terms + Proposal Validity
    const col3Width = (pageWidth - 40) / 3;
    
    doc.rect(20, yPosition, col3Width, 8);
    doc.rect(20 + col3Width, yPosition, col3Width, 8);
    doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
    doc.text(`${pdfT.totalValue}: ${valorTotalFormatado}`, 22, yPosition + 5.5);
    doc.text(`${pdfT.paymentTerms}: ${condicaoPagamento}`, 22 + col3Width, yPosition + 5.5);
    doc.text(`${pdfT.proposalValidity}: ${validadeProposta}`, 22 + col3Width * 2, yPosition + 5.5);
    yPosition += 8;
    
    // Terceira linha: Sale Tax + Total with Tax (apenas para MEC HYDRO - empresa dos EUA)
    const isMecHydroExport = empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO');
    if (isMecHydroExport) {
      const saleTaxRate = 0.085;
      const saleTaxValue = valorComDesconto * saleTaxRate;
      const totalWithTax = valorComDesconto + saleTaxValue;
      const saleTaxFormatado = `$ ${saleTaxValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
      const totalWithTaxFormatado = `$ ${totalWithTax.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
      
      doc.rect(20, yPosition, col3Width, 8);
      doc.rect(20 + col3Width, yPosition, col3Width, 8);
      doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
      doc.text(`${pdfT.saleTax} (8.5%): ${saleTaxFormatado}`, 22, yPosition + 5.5);
      doc.text(`${pdfT.totalWithTax}: ${totalWithTaxFormatado}`, 22 + col3Width, yPosition + 5.5);
      doc.text(`${pdfT.deliveryTime}: ${prazoEntrega}`, 22 + col3Width * 2, yPosition + 5.5);
      yPosition += 8;
    } else {
      doc.rect(20, yPosition, col3Width, 8);
      doc.rect(20 + col3Width, yPosition, col3Width, 8);
      doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
      doc.text(`${pdfT.deliveryTime}: ${prazoEntrega}`, 22, yPosition + 5.5);
      doc.text(`${pdfT.warranty}: ${garantia}`, 22 + col3Width, yPosition + 5.5);
      doc.text(`${pdfT.freight}: ${frete}`, 22 + col3Width * 2, yPosition + 5.5);
      yPosition += 8;
    }

    if (isMecHydroExport) {
      // Quarta linha apenas para MEC HYDRO: Garantia + Frete
      doc.rect(20, yPosition, col3Width, 8);
      doc.rect(20 + col3Width, yPosition, col3Width, 8);
      doc.rect(20 + col3Width * 2, yPosition, col3Width, 8);
      doc.text(`${pdfT.warranty}: ${garantia}`, 22, yPosition + 5.5);
      doc.text(`${pdfT.freight}: ${frete}`, 22 + col3Width, yPosition + 5.5);
      yPosition += 8;
    }
    setPdfGridMode(doc, false);
    yPosition += 7;

    // === LAUDO TÉCNICO / OBSERVAÇÕES ===
    const laudoTexto = (language === 'pt-BR'
      ? laudoTecnicoOrdem.pt || laudoTecnicoOrdem.en
      : laudoTecnicoOrdem.en || laudoTecnicoOrdem.pt) || dadosOrcamento.observacoes || '';

    if (laudoTexto.trim()) {
      yPosition += 5;

      if (yPosition + 30 > pageHeight - 30) {
        adicionarRodape();
        doc.addPage();
        yPosition = 20;
      }

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text(language === 'pt-BR' ? 'Laudo Técnico' : language === 'es' ? 'Informe Técnico' : 'Technical Report', 20, yPosition);
      doc.setTextColor(0, 0, 0);
      yPosition += 5;

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      const laudoLines = doc.splitTextToSize(laudoTexto.trim(), pageWidth - 44);
      const lineHeightLaudo = 5;
      const paddingLaudo = 5;
      const boxHeightLaudo = (laudoLines.length * lineHeightLaudo) + (paddingLaudo * 2);

      if (yPosition + boxHeightLaudo > pageHeight - 30) {
        adicionarRodape();
        doc.addPage();
        yPosition = 20;
      }

      doc.setDrawColor(200, 200, 200);
      doc.setFillColor(250, 250, 250);
      doc.rect(20, yPosition, pageWidth - 40, boxHeightLaudo, 'FD');

      let textYLaudo = yPosition + paddingLaudo + 4;
      laudoLines.forEach((line: string) => {
        doc.text(line, 22, textYLaudo);
        textYLaudo += lineHeightLaudo;
      });

      yPosition += boxHeightLaudo + 2;
    }

    // === DADOS TÉCNICOS DO EQUIPAMENTO ===
    if (dadosTecnicos) {
      const temDadosTecnicos = Object.values(dadosTecnicos).some(v => v && v.trim() !== '');
      
      if (temDadosTecnicos) {
        yPosition += 5;
        
        // Verificar se precisa de nova página
        if (yPosition + 50 > pageHeight - 30) {
          adicionarRodape();
          doc.addPage();
          yPosition = 20;
        }
        
        // Título centralizado "Dados Técnicos do Equipamento"
        doc.setFillColor(220, 220, 220);
        doc.rect(20, yPosition, pageWidth - 40, 10, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, 10);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0, 0, 0);
        doc.text(language === 'en' ? 'Technical Equipment Data' : 'Dados Técnicos do Equipamento', pageWidth / 2, yPosition + 7, { align: "center" });
        yPosition += 10;
        
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        
        // Coletar campos com dados
        const camposTecnicos: { label: string; valor: string }[] = [];
        
        if (dadosTecnicos.pressaoTrabalho) {
          camposTecnicos.push({ label: language === 'en' ? 'Work Pressure' : 'Pressão de Trabalho', valor: dadosTecnicos.pressaoTrabalho });
        }
        if (dadosTecnicos.temperaturaTrabalho) {
          camposTecnicos.push({ label: language === 'en' ? 'Work Temperature' : 'Temperatura de Trabalho', valor: dadosTecnicos.temperaturaTrabalho });
        }
        if (dadosTecnicos.fluidoTrabalho) {
          camposTecnicos.push({ label: language === 'en' ? 'Work Fluid' : 'Fluido de Trabalho', valor: dadosTecnicos.fluidoTrabalho });
        }
        if (dadosTecnicos.camisa) {
          camposTecnicos.push({ label: language === 'en' ? 'Cylinder Bore' : 'Camisa (Ø)', valor: dadosTecnicos.camisa });
        }
        if (dadosTecnicos.hasteComprimento) {
          camposTecnicos.push({ label: language === 'en' ? 'Rod (Ø x Length)' : 'Haste (Ø x Comp.)', valor: dadosTecnicos.hasteComprimento });
        }
        if (dadosTecnicos.curso) {
          camposTecnicos.push({ label: language === 'en' ? 'Stroke' : 'Curso', valor: dadosTecnicos.curso });
        }
        if (dadosTecnicos.conexaoA) {
          camposTecnicos.push({ label: language === 'en' ? 'Connection A' : 'Conexão A', valor: dadosTecnicos.conexaoA });
        }
        if (dadosTecnicos.conexaoB) {
          camposTecnicos.push({ label: language === 'en' ? 'Connection B' : 'Conexão B', valor: dadosTecnicos.conexaoB });
        }
        if (dadosTecnicos.localInstalacao) {
          camposTecnicos.push({ label: language === 'en' ? 'Installation Location' : 'Local de Instalação', valor: dadosTecnicos.localInstalacao });
        }
        if (dadosTecnicos.potencia) {
          camposTecnicos.push({ label: language === 'en' ? 'Power' : 'Potência', valor: dadosTecnicos.potencia });
        }
        if (dadosTecnicos.ambienteTrabalho) {
          camposTecnicos.push({ label: language === 'en' ? 'Work Environment' : 'Ambiente de Trabalho', valor: dadosTecnicos.ambienteTrabalho });
        }
        if (dadosTecnicos.categoriaEquipamento) {
          camposTecnicos.push({ label: language === 'en' ? 'Equipment Category' : 'Categoria do Equipamento', valor: dadosTecnicos.categoriaEquipamento });
        }

        // Traduzir os VALORES dos dados técnicos conforme idioma
        if (language !== 'pt-BR') {
          camposTecnicos.forEach(campo => {
            campo.valor = translateTerm(campo.valor, language as any);
          });
        }

        // Renderizar em grid de 3 colunas
        const col3Width = (pageWidth - 40) / 3;
        
        for (let i = 0; i < camposTecnicos.length; i += 3) {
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

    // Tabela: Peças Necessárias (com código)
    if (itensAnalise.pecas.length > 0 && informacoesComerciais.mostrarPecas !== false) {
      if (yPosition > 210) {
        doc.addPage();
        yPosition = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(220, 38, 38);
      doc.text(pdfT.requiredParts, 20, yPosition);
      doc.setTextColor(0, 0, 0);
      yPosition += 10;

      // Cabeçalho da tabela
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 8, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 8);

      doc.text(pdfT.description, colDescricao + 2, yPosition + 5.5);
      doc.text(pdfT.qty, colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
      doc.text(pdfT.code, colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
      if (informacoesComerciais.mostrarValores !== false) {
        doc.text(pdfT.unitPrice, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
        doc.text(pdfT.total, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
      }
      yPosition += 8;

      // Linhas de dados
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      let totalPecas = 0;

      itensAnalise.pecas.forEach((item, index) => {
        if (yPosition > 270) {
          doc.addPage();
          yPosition = 20;
        }

        const descLines = doc.splitTextToSize(item.descricao || '', 66);
        const rowHeight = Math.max(8, descLines.length * 3.5 + 3);
        if (index % 2 === 0) {
          doc.setFillColor(245, 245, 245);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, rowHeight);

        doc.text(descLines, colDescricao + 2, yPosition + 4);
        doc.text(item.quantidade.toString(), colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text(item.codigo || '-', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
        
        if (informacoesComerciais.mostrarValores !== false) {
          const valorUnit = item.valorUnitario > 0 ? `$ ${item.valorUnitario.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorUnit, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
          const valorTot = item.valorTotal > 0 ? `$ ${item.valorTotal.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorTot, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
          totalPecas += item.valorTotal;
        }

        yPosition += rowHeight;
      });

      // Total das peças em box
      if (informacoesComerciais.mostrarValores !== false) {
        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text(pdfT.partsTotal, boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalPecasTexto = totalPecas > 0 ? `$ ${totalPecas.toFixed(2).replace('.', ',')}` : '';
        doc.text(totalPecasTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
      }
      
      yPosition += 15;
    }

    // Tabela: Serviços a Executar (com código)
    if (itensAnalise.servicos.length > 0 && informacoesComerciais.mostrarServicos !== false) {
      // Verificar se há espaço suficiente para pelo menos o título + cabeçalho + 2 linhas
      const espacoNecessario = 10 + 8 + 16; // ~34mm
      if (yPosition + espacoNecessario > pageHeight - 30) {
        adicionarRodape();
        doc.addPage();
        yPosition = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(220, 38, 38);
      doc.text(pdfT.servicesToPerform, 20, yPosition);
      doc.setTextColor(0, 0, 0);
      yPosition += 10;

      // Cabeçalho da tabela
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 8, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 8);

      doc.text(pdfT.description, colDescricao + 2, yPosition + 5.5);
      doc.text(pdfT.qty, colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
      doc.text(pdfT.code, colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
      if (informacoesComerciais.mostrarValores !== false) {
        doc.text(pdfT.unitPrice, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
        doc.text(pdfT.total, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
      }
      yPosition += 8;

      // Linhas de dados
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      let totalServicos = 0;

      itensAnalise.servicos.forEach((item, index) => {
        // Verificar se há espaço para a linha (altura 8mm + margem)
        if (yPosition + 8 > pageHeight - 30) {
          adicionarRodape();
          doc.addPage();
          yPosition = 20;
        }

        const descLines = doc.splitTextToSize(item.descricao || '', 66);
        const rowHeight = Math.max(8, descLines.length * 3.5 + 3);
        if (index % 2 === 0) {
          doc.setFillColor(245, 245, 245);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, rowHeight);

        doc.text(descLines, colDescricao + 2, yPosition + 4);
        doc.text(item.quantidade.toString(), colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text(item.codigo || '-', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
        
        if (informacoesComerciais.mostrarValores !== false) {
          const valorUnit = item.valorUnitario > 0 ? `$ ${item.valorUnitario.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorUnit, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
          const valorTot = item.valorTotal > 0 ? `$ ${item.valorTotal.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorTot, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
          totalServicos += item.valorTotal;
        }

        yPosition += rowHeight;
      });

      // Total dos serviços em box
      if (informacoesComerciais.mostrarValores !== false) {
        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text(pdfT.servicesTotal, boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalServicosTexto = totalServicos > 0 ? `$ ${totalServicos.toFixed(2).replace('.', ',')}` : '';
        doc.text(totalServicosTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
      }
      
      yPosition += 15;
    }

    // Tabela: Usinagem Necessária (com código)
    if (itensAnalise.usinagem.length > 0 && informacoesComerciais.mostrarUsinagem !== false) {
      // Verificar se há espaço suficiente para pelo menos o título + cabeçalho + 2 linhas
      const espacoNecessario = 10 + 8 + 16; // ~34mm
      if (yPosition + espacoNecessario > pageHeight - 30) {
        adicionarRodape();
        doc.addPage();
        yPosition = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(220, 38, 38);
      doc.text(pdfT.requiredMachining, 20, yPosition);
      doc.setTextColor(0, 0, 0);
      yPosition += 10;

      // Cabeçalho da tabela
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setFillColor(220, 220, 220);
      doc.rect(20, yPosition, pageWidth - 40, 8, 'F');
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, yPosition, pageWidth - 40, 8);

      doc.text(pdfT.description, colDescricao + 2, yPosition + 5.5);
      doc.text(pdfT.qty, colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
      doc.text(pdfT.code, colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
      if (informacoesComerciais.mostrarValores !== false) {
        doc.text(pdfT.unitPrice, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
        doc.text(pdfT.total, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
      }
      yPosition += 8;

      // Linhas de dados
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      let totalUsinagem = 0;

      itensAnalise.usinagem.forEach((item, index) => {
        // Verificar se há espaço para a linha (altura 8mm + margem)
        if (yPosition + 8 > pageHeight - 30) {
          adicionarRodape();
          doc.addPage();
          yPosition = 20;
        }

        const descLines = doc.splitTextToSize(item.descricao || '', 66);
        const rowHeight = Math.max(8, descLines.length * 3.5 + 3);
        if (index % 2 === 0) {
          doc.setFillColor(245, 245, 245);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(20, yPosition, pageWidth - 40, rowHeight, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, yPosition, pageWidth - 40, rowHeight);

        doc.text(descLines, colDescricao + 2, yPosition + 4);
        doc.text(item.quantidade.toString(), colQtd + (colQtdWidth / 2), yPosition + 5.5, { align: 'center' });
        doc.text(item.codigo || '-', colCodigo + (colCodigoWidth / 2), yPosition + 5.5, { align: 'center' });
        
        if (informacoesComerciais.mostrarValores !== false) {
          const valorUnit = item.valorUnitario > 0 ? `$ ${item.valorUnitario.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorUnit, colValorUnit + colValorUnitWidth - 2, yPosition + 5.5, { align: 'right' });
          const valorTot = item.valorTotal > 0 ? `$ ${item.valorTotal.toFixed(2).replace('.', ',')}` : '';
          doc.text(valorTot, colTotal + colTotalWidth - 2, yPosition + 5.5, { align: 'right' });
          totalUsinagem += item.valorTotal;
        }

        yPosition += rowHeight;
      });

      // Total da usinagem em box
      if (informacoesComerciais.mostrarValores !== false) {
        yPosition += 5;
        const boxWidth = 50;
        const boxHeight = 8;
        const boxX = pageWidth - 20 - 25 - boxWidth;
        
        doc.setDrawColor(200, 200, 200);
        doc.rect(boxX, yPosition, boxWidth, boxHeight);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text(pdfT.machiningTotal, boxX + 2, yPosition + 5.5);
        
        const valorBoxX = boxX + boxWidth;
        doc.rect(valorBoxX, yPosition, 25, boxHeight);
        const totalUsinagemTexto = totalUsinagem > 0 ? `$ ${totalUsinagem.toFixed(2)}` : '';
        doc.text(totalUsinagemTexto, valorBoxX + 23, yPosition + 5.5, { align: 'right' });
      }
      
      yPosition += 15;
    }


    // Seção de Fotos do Orçamento (apenas as marcadas para apresentação)
    const fotosApresentacao = fotos.filter(f => f.apresentar_orcamento);
    
    if (fotosApresentacao.length > 0) {
      const adicionarFotosGrade = async (fotos: any[], titulo: string) => {
        if (fotos.length === 0) return;
        
        const fotosPorPagina = 4;
        const maxFotoWidth = 80;
        const maxFotoHeight = 55;
        const espacoHorizontal = 12;
        const espacoVertical = 20; // Espaço para legendas
        const alturaLinhaFoto = maxFotoHeight + espacoVertical;
        
        // Calcular espaço necessário: título (10) + uma linha de fotos
        const espacoMinimoFotos = 10 + alturaLinhaFoto;
        
        // Verificar se há espaço suficiente na página atual
        if (yPosition + espacoMinimoFotos > pageHeight - 30) {
          adicionarRodape();
          doc.addPage();
          yPosition = 20;
        }
        
        let yPosFotos = yPosition;
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(220, 38, 38);
        doc.text(titulo, 20, yPosFotos);
        doc.setTextColor(0, 0, 0);
        yPosFotos += 10;
        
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
        
        for (let i = 0; i < fotos.length; i += fotosPorPagina) {
          if (i > 0) {
            adicionarRodape();
            doc.addPage();
            yPosFotos = 20;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            doc.setTextColor(220, 38, 38);
            doc.text(titulo + ' (continuação)', 20, yPosFotos);
            doc.setTextColor(0, 0, 0);
            yPosFotos += 10;
          }
          
          const fotosPagina = fotos.slice(i, i + fotosPorPagina);
          
          for (let j = 0; j < fotosPagina.length; j++) {
            const col = j % 2;
            const row = Math.floor(j / 2);
            const xPos = 20 + col * (maxFotoWidth + espacoHorizontal);
            const yPos = yPosFotos + row * alturaLinhaFoto;
            
            try {
              await new Promise<void>((resolve) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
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
                    
                    // Legenda sempre na mesma posição, abaixo do espaço reservado para a foto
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
              console.error('Erro ao adicionar foto:', error);
            }
          }
          
          // Atualizar yPosition após cada grupo de fotos
          const linhasNestaPagina = Math.ceil(fotosPagina.length / 2);
          yPosition = yPosFotos + (linhasNestaPagina * alturaLinhaFoto);
        }
      };
      
      await adicionarFotosGrade(fotosApresentacao, pdfT.equipmentPhotos);
    }

    // Adicionar rodapés a todas as páginas
    adicionarRodape();

    // Salvar PDF
    const pdfPrefix = language?.startsWith?.('pt') ? 'Orcamento' : 'Quote';
    doc.save(`${pdfPrefix} ${numeroOrcamentoParaArquivo(dadosOrcamento.numeroOrdem)}.pdf`);
    toast({
      title: companyUiText("Sucesso"),
      description: companyUiText("PDF exportado com sucesso!")
    });
  };
  return <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="sm" onClick={() => navigate('/orcamentos')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t('novoOrcamento.back')}
          </Button>
          <div>
            <h2 className="text-2xl font-bold text-foreground">
              {ordemServicoId ? t('novoOrcamento.pageTitleServiceOrder') : 
               analiseId ? t('novoOrcamento.pageTitleAnalysis') : t('novoOrcamento.pageTitle')}
            </h2>
            <p className="text-muted-foreground">
              {t('novoOrcamento.pageSubtitle')}
            </p>
          </div>
          {editId && orcamentoAtual && (
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {!hasFiscalBilling(empresaAtual?.nome) && <EmailSentBadge quote={orcamentoAtual} language={language} />}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowVincularModalTop(true)}
                title={t('orcamentos.linkOrders')}
              >
                <Link2 className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={copiarOrcamentoTop}
                title={t('orcamentos.copyQuote')}
                disabled={copiandoTop}
              >
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPrecificacaoModalTop(true)}
                title={language === 'en' ? 'Pricing' : language === 'es' ? 'Precificación' : companyUiText("Precificação")}
              >
                <DollarSign className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShowSupplierModalTop(true)} title={language === 'en' ? 'Send saved parts to suppliers' : companyUiText("Enviar peças salvas aos fornecedores")} aria-label={language === 'en' ? 'Send saved parts to suppliers' : companyUiText("Enviar peças salvas aos fornecedores")}><Package className="h-4 w-4 mr-1" />{language === 'en' ? 'Parts' : companyUiText("Peças")}</Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowEmailModalTop(true)}
                title={language === 'en' ? 'Send by email' : language === 'es' ? 'Enviar por correo' : companyUiText("Enviar por e-mail")}
              >
                <Mail className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={exportarPDF}
                title={t('novoOrcamento.exportPdf')}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={imprimirPDF} title={language === 'en' ? 'Print' : companyUiText("Imprimir")} aria-label={language === 'en' ? 'Print' : companyUiText("Imprimir")}><Printer className="h-4 w-4" /></Button>
              <DeleteQuoteButton language={language} onClick={() => setShowDeleteDialogTop(true)} disabled={excluindoTop} />
              <Button
                size="sm"
                onClick={reprovarOrcamentoTop}
                title={language === 'en' ? 'Reject quote' : language === 'es' ? 'Rechazar presupuesto' : companyUiText("Reprovar orçamento")}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                <X className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                onClick={() => setShowAprovarModalTop(true)}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                <Check className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* Informações Básicas */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                {t('novoOrcamento.quoteData')}
              </CardTitle>
              <CardDescription>
                {t('novoOrcamento.quoteDataDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="numeroOrdem">{t('novoOrcamento.quoteNumber')} *</Label>
                  <Input 
                    id="numeroOrdem" 
                    value={dadosOrcamento.numeroOrdem} 
                    onChange={e => setDadosOrcamento(prev => ({
                      ...prev,
                      numeroOrdem: e.target.value
                    }))} 
                    className="bg-muted" 
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {t('novoOrcamento.quoteNumberAuto')}
                  </p>
                </div>
                <div>
                  <Label htmlFor="tipoOrdem">{t('novoOrcamento.serviceType')} *</Label>
                  <Select 
                    value={dadosOrcamento.tipoOrdem} 
                    onValueChange={value => setDadosOrcamento(prev => ({
                      ...prev,
                      tipoOrdem: value
                    }))}
                    disabled={loadingCategorias}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('novoOrcamento.selectPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {receitasOperacionais.length === 0 ? (
                        <SelectItem value="sem_categoria" disabled>
                          {t('novoOrcamento.noRevenueCategories')}
                        </SelectItem>
                      ) : (
                        receitasOperacionais.map(categoria => (
                          <SelectItem key={categoria.id} value={categoria.id}>
                            {categoria.codigo} - {categoria.nome}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t('novoOrcamento.operationalRevenueCategories')}
                  </p>
                  <QuoteIncomeCategoryDialog
                    english={language === 'en'}
                    disabled={loadingCategorias || salvandoOrcamento}
                    categorias={categorias}
                    adicionarCategoria={adicionarCategoria}
                    onCreated={id => setDadosOrcamento(prev => ({ ...prev, tipoOrdem: id }))}
                  />
                </div>
                
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="cliente">{t('novoOrcamento.client')} *</Label>
                  {ordemServicoId ? (
                    <Input 
                      id="cliente" 
                      value={dadosOrcamento.cliente} 
                      disabled 
                      className="bg-muted"
                    />
                  ) : (
                    <>
                      <Select value={dadosOrcamento.clienteId} onValueChange={value => {
                        const clienteSelecionado = clientes.find(c => c.id === value);
                        setDadosOrcamento(prev => ({
                          ...prev,
                          clienteId: value,
                          cliente: clienteSelecionado?.nome || ''
                        }));
                      }}>
                        <SelectTrigger>
                          <SelectValue placeholder={t('novoOrcamento.selectPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent>
                          {clientes.map(cliente => <SelectItem key={cliente.id} value={cliente.id}>
                              {cliente.nome}{cliente.cnpj_cpf ? ` - ${cliente.cnpj_cpf.slice(-4)}` : ''}
                            </SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setModalNovoCliente(true)}
                        className="w-full mt-2"
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        {t('novoOrcamento.registerNewClient')}
                      </Button>
                    </>
                  )}
                </div>
                <div>
                  <Label htmlFor="solicitante">{t('novoOrcamento.requester')}</Label>
                  <Input id="solicitante" value={dadosOrcamento.solicitante} onChange={e => setDadosOrcamento(prev => ({
                  ...prev,
                  solicitante: e.target.value
                }))} placeholder={t('novoOrcamento.requesterPlaceholder')} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="dataAbertura">{t('novoOrcamento.openingDate')} *</Label>
                  <Input id="dataAbertura" type="date" value={dadosOrcamento.dataAbertura} onChange={e => setDadosOrcamento(prev => ({
                  ...prev,
                  dataAbertura: e.target.value
                }))} />
                </div>
                {hasFiscalBilling(empresaAtual?.nome) && <div>
                  <Label htmlFor="numeroNota">{t('novoOrcamento.invoiceNumber')} *</Label>
                  <Input id="numeroNota" value={dadosOrcamento.numeroNota} onChange={e => setDadosOrcamento(prev => ({
                  ...prev,
                  numeroNota: e.target.value
                }))} placeholder={t('novoOrcamento.invoicePlaceholder')} />
                </div>}
                {!hasFiscalBilling(empresaAtual?.nome) && <div>
                  <Label htmlFor="shippingOrderQuote">Shipping Order</Label>
                  <Input id="shippingOrderQuote" value={dadosOrcamento.numeroNota} placeholder="N/A" onChange={e => setDadosOrcamento(prev => ({
                  ...prev,
                  numeroNota: e.target.value
                }))} />
                </div>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="numeroSerie">{t('novoOrcamento.referenceOrder')}</Label>
                  <Input id="numeroSerie" value={dadosOrcamento.numeroSerie} onChange={e => setDadosOrcamento(prev => ({
                  ...prev,
                  numeroSerie: e.target.value
                }))} placeholder={t('novoOrcamento.referenceOrderPlaceholder')} className="bg-muted" disabled />
                </div>
                <div>
                  <Label htmlFor="tag">{t('novoOrcamento.tag')}</Label>
                  <Input id="tag" value={dadosOrcamento.tag} onChange={e => setDadosOrcamento(prev => ({
                  ...prev,
                  tag: e.target.value
                }))} placeholder={t('novoOrcamento.tagPlaceholder')} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Dados Técnicos - Quando há dados técnicos carregados (de ordem de serviço) */}
        {dadosTecnicos && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-primary" />
                {t('novoOrcamento.technicalData')}
              </CardTitle>
              <CardDescription>
                {t('novoOrcamento.technicalDataDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4">
                {dadosTecnicos.pressaoTrabalho && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.workPressure')}</Label>
                    <p className="font-medium">{dadosTecnicos.pressaoTrabalho}</p>
                  </div>
                )}
                {dadosTecnicos.temperaturaTrabalho && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.workTemperature')}</Label>
                    <p className="font-medium">{dadosTecnicos.temperaturaTrabalho}</p>
                  </div>
                )}
                {dadosTecnicos.fluidoTrabalho && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.workFluid')}</Label>
                    <p className="font-medium">{dadosTecnicos.fluidoTrabalho}</p>
                  </div>
                )}
                {dadosTecnicos.camisa && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.shirt')}</Label>
                    <p className="font-medium">{dadosTecnicos.camisa}</p>
                  </div>
                )}
                {dadosTecnicos.hasteComprimento && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.rodLength')}</Label>
                    <p className="font-medium">{dadosTecnicos.hasteComprimento}</p>
                  </div>
                )}
                {dadosTecnicos.curso && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.stroke')}</Label>
                    <p className="font-medium">{dadosTecnicos.curso}</p>
                  </div>
                )}
                {dadosTecnicos.conexaoA && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.connectionA')}</Label>
                    <p className="font-medium">{dadosTecnicos.conexaoA}</p>
                  </div>
                )}
                {dadosTecnicos.conexaoB && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.connectionB')}</Label>
                    <p className="font-medium">{dadosTecnicos.conexaoB}</p>
                  </div>
                )}
                {dadosTecnicos.localInstalacao && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.installationLocation')}</Label>
                    <p className="font-medium">{dadosTecnicos.localInstalacao}</p>
                  </div>
                )}
                {dadosTecnicos.potencia && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.power')}</Label>
                    <p className="font-medium">{dadosTecnicos.potencia}</p>
                  </div>
                )}
                {dadosTecnicos.ambienteTrabalho && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.workEnvironment')}</Label>
                    <p className="font-medium">{dadosTecnicos.ambienteTrabalho}</p>
                  </div>
                )}
                {dadosTecnicos.categoriaEquipamento && (
                  <div>
                    <Label className="text-muted-foreground text-sm">{t('novoOrcamento.equipmentCategory')}</Label>
                    <p className="font-medium">{dadosTecnicos.categoriaEquipamento}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

         {/* Fotos do Equipamento */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-primary" />
              {t('novoOrcamento.equipmentPhotos')}
            </CardTitle>
            <CardDescription>
              {t('novoOrcamento.equipmentPhotosDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Upload Area - sempre visível quando não há fotos OU quando não é ordem de serviço */}
            {(!ordemServicoId || fotos.length === 0) && (
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors">
                <input
                  type="file"
                  id="upload-fotos"
                  multiple
                  accept="image/*"
                  onChange={handleUploadFoto}
                  className="hidden"
                  disabled={uploadingFoto}
                />
                <label htmlFor="upload-fotos" className="cursor-pointer block">
                  <Upload className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <p className="text-primary font-medium mb-1">
                    {t('novoOrcamento.clickToUpload')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('novoOrcamento.uploadFormats')}
                  </p>
                </label>
                {uploadingFoto && (
                  <p className="text-sm text-primary mt-3 animate-pulse">{t('novoOrcamento.uploading')}</p>
                )}
              </div>
            )}

            {/* Grid de Fotos com Preview */}
            {fotos.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {fotos.map((foto) => (
                  <div key={foto.id} className="border-2 border-dashed border-border rounded-lg p-2 space-y-2">
                      <div className="relative group">
                        <img
                          src={foto.arquivo_url}
                          alt={foto.nome_arquivo}
                          className="w-full h-32 object-cover rounded-md cursor-pointer"
                          onClick={() => window.open(foto.arquivo_url, '_blank')}
                        />
                        {!ordemServicoId && (
                          <Button
                            variant="destructive"
                            size="icon"
                            className="absolute top-1 right-1 h-6 w-6 rounded-full shadow-lg"
                            onClick={() => removerFoto(foto.id)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 px-1">
                        <Checkbox
                          id={`apresentar-${foto.id}`}
                          checked={foto.apresentar_orcamento ?? false}
                          onCheckedChange={() => toggleApresentarOrcamento(foto.id)}
                        />
                        <label
                          htmlFor={`apresentar-${foto.id}`}
                          className="text-xs text-foreground cursor-pointer select-none"
                        >
                          {t('novoOrcamento.presentInQuote')}
                        </label>
                      </div>
                      <div className="px-1">
                        <Input
                          placeholder={t('novoOrcamento.photoCaption')}
                          value={foto.legenda || ''}
                          onChange={(e) => atualizarLegenda(foto.id, e.target.value)}
                          className="text-xs h-8"
                        />
                      </div>
                    </div>
                  ))}
                
                {/* Botão para adicionar mais fotos se já houver fotos */}
                {!ordemServicoId && (
                  <div className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
                    <input
                      type="file"
                      id="upload-fotos-additional"
                      multiple
                      accept="image/*"
                      onChange={handleUploadFoto}
                      className="hidden"
                      disabled={uploadingFoto}
                    />
                    <label htmlFor="upload-fotos-additional" className="cursor-pointer block">
                      <Upload className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                      <p className="text-primary font-medium text-sm">
                        {t('novoOrcamento.addMorePhotos')}
                      </p>
                    </label>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Fotos da Análise - apenas se vier de análise */}
        {analiseId && analiseData && (analiseData.fotosChegada || analiseData.fotosAnalise) && <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-primary" />
                
                <CompanyText text={"Fotos da Análise"} />
              </CardTitle>
              <CardDescription>
                
                <CompanyText text={"Fotos do equipamento durante o processo de análise"} />
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Fotos de Chegada */}
              {analiseData.fotosChegada && analiseData.fotosChegada.some((foto: string) => foto) && <div>
                  <h4 className="text-sm font-medium text-foreground mb-3"><CompanyText text={"Fotos de Chegada do Equipamento"} /></h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {analiseData.fotosChegada.map((foto: string, index: number) => {
                if (!foto) return null;
                return <div key={`chegada-${index}`} className="relative group">
                          <img src={foto} alt={companyUiFormat("Foto de chegada {{0}}", [index + 1])} className="w-full h-32 object-cover rounded-lg border border-border shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => window.open(foto, '_blank')} />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-lg"></div>
                        </div>;
              })}
                  </div>
                </div>}

              {/* Fotos da Análise */}
              {analiseData.fotosAnalise && analiseData.fotosAnalise.some((foto: string) => foto) && <div>
                  <h4 className="text-sm font-medium text-foreground mb-3"><CompanyText text={"Fotos da Análise Técnica"} /></h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {analiseData.fotosAnalise.map((foto: string, index: number) => {
                if (!foto) return null;
                return <div key={`analise-${index}`} className="relative group">
                          <img src={foto} alt={companyUiFormat("Foto da análise {{0}}", [index + 1])} className="w-full h-32 object-cover rounded-lg border border-border shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => window.open(foto, '_blank')} />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-lg"></div>
                        </div>;
              })}
                  </div>
                </div>}
            </CardContent>
          </Card>}

        {/* Seções de Itens do Orçamento */}
        {/* Peças */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" />
                {t('novoOrcamento.parts')}
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={informacoesComerciais.mostrarValoresPecas ? "default" : "outline"}
                  className="gap-1"
                  onClick={() => setInformacoesComerciais(prev => ({ ...prev, mostrarValoresPecas: !prev.mostrarValoresPecas }))}
                >
                  <Eye className="h-4 w-4" />
                  
                  <CompanyText text={"Valores no PDF"} />
                </Button>
                <Label htmlFor="toggle-pecas" className="text-sm text-muted-foreground cursor-pointer">
                  
                  <CompanyText text={"Mostrar no orçamento"} />
                </Label>
                <Switch
                  id="toggle-pecas"
                  checked={informacoesComerciais.mostrarPecas !== false}
                  onCheckedChange={(v) => setInformacoesComerciais(prev => ({ ...prev, mostrarPecas: v }))}
                />
              </div>
            </div>
            <CardDescription>
              {analiseId ? t('novoOrcamento.partsDescAnalysis') : t('novoOrcamento.partsDescNew')}
            </CardDescription>
          </CardHeader>
          {informacoesComerciais.mostrarPecas !== false && <CardContent>
            {itensAnalise.pecas.length > 0 ? <>
                <Table>
                  <TableHeader>
                      <TableRow>
                      <TableHead>{t('novoOrcamento.part')}</TableHead>
                      <TableHead>{t('novoOrcamento.code')}</TableHead>
                      <TableHead className="text-center">{t('novoOrcamento.qty')}</TableHead>
                      <TableHead className="text-right">{t('novoOrcamento.unitValue')}</TableHead>
                      <TableHead className="text-right">{t('novoOrcamento.total')}</TableHead>
                      <TableHead className="text-center">{t('novoOrcamento.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itensAnalise.pecas.map(peca => <TableRow key={peca.id}>
                        <TableCell>
                          <Input value={peca.descricao} onChange={e => atualizarDescricaoItem('pecas', peca.id, e.target.value)} placeholder={t('novoOrcamento.partDescPlaceholder')} className="min-w-[200px]" />
                        </TableCell>
                        <TableCell>
                          <Input 
                            value={peca.codigo || ''} 
                            onChange={e => setItensAnalise(prev => ({
                              ...prev,
                              pecas: prev.pecas.map(p => 
                                p.id === peca.id 
                                  ? { ...p, codigo: e.target.value } 
                                  : p
                              )
                            }))} 
                            placeholder={t('novoOrcamento.codePlaceholder')} 
                            className="min-w-[100px]" 
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          <Input type="number" min="1" value={peca.quantidade === 0 ? '' : peca.quantidade} onChange={e => atualizarQuantidadeItem('pecas', peca.id, e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))} onBlur={e => { if (!e.target.value || parseInt(e.target.value) < 1) atualizarQuantidadeItem('pecas', peca.id, 1); }} className="w-16 text-center" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input type="number" step="0.01" min="0" value={peca.valorUnitario} onChange={e => atualizarValorItem('pecas', peca.id, parseFloat(e.target.value) || 0)} className="w-24 text-right" />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          $ {peca.valorTotal.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2
                    })}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button variant="ghost" size="sm" onClick={() => removerItem('pecas', peca.id)} className="h-8 w-8 p-0 text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>)}
                  </TableBody>
                </Table>
                {itensAnalise.pecas.length > 0 && (
                  <div className="mt-4 pt-4 border-t flex justify-end">
                    <div className="text-lg font-bold">
                      {t('novoOrcamento.partsTotal')}: $ {itensAnalise.pecas.reduce((acc, item) => acc + item.valorTotal, 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                )}
                <div className="mt-4 pt-4 border-t">
                  <Button variant="outline" onClick={() => adicionarItemAdicional('pecas')} className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    {t('novoOrcamento.addPart')}
                  </Button>
                </div>
              </> : <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">{t('novoOrcamento.noPartsAdded')}</p>
                <Button variant="outline" onClick={() => adicionarItemAdicional('pecas')} className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  {t('novoOrcamento.addFirstPart')}
                </Button>
              </div>}
          </CardContent>}
        </Card>

        {/* Serviços */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-primary" />
                {t('novoOrcamento.services')}
              </CardTitle>
              <div className="flex items-center gap-2">
                <Label htmlFor="toggle-servicos" className="text-sm text-muted-foreground cursor-pointer">
                  
                  <CompanyText text={"Mostrar no orçamento"} />
                </Label>
                <Switch
                  id="toggle-servicos"
                  checked={informacoesComerciais.mostrarServicos !== false}
                  onCheckedChange={(v) => setInformacoesComerciais(prev => ({ ...prev, mostrarServicos: v }))}
                />
              </div>
            </div>
            <CardDescription>
              {analiseId ? t('novoOrcamento.servicesDescAnalysis') : t('novoOrcamento.servicesDescNew')}
            </CardDescription>
          </CardHeader>
          {informacoesComerciais.mostrarServicos !== false && <CardContent>
            {itensAnalise.servicos.length > 0 ? <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('novoOrcamento.service')}</TableHead>
                      <TableHead>{t('novoOrcamento.code')}</TableHead>
                      <TableHead className="text-center">{t('novoOrcamento.qty')}</TableHead>
                      <TableHead className="text-right">{t('novoOrcamento.unitValue')}</TableHead>
                      <TableHead className="text-right">{t('novoOrcamento.total')}</TableHead>
                      <TableHead className="text-center">{t('novoOrcamento.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itensAnalise.servicos.map(servico => <TableRow key={servico.id}>
                        <TableCell>
                          <Input value={servico.descricao} onChange={e => atualizarDescricaoItem('servicos', servico.id, e.target.value)} placeholder={t('novoOrcamento.serviceDescPlaceholder')} className="min-w-[250px]" />
                        </TableCell>
                        <TableCell>
                          <Input value={servico.codigo || ''} onChange={e => setItensAnalise(prev => ({
                      ...prev,
                      servicos: prev.servicos.map(s => s.id === servico.id ? {
                        ...s,
                        codigo: e.target.value
                      } : s)
                    }))} placeholder={t('novoOrcamento.codePlaceholder')} className="min-w-[100px]" />
                        </TableCell>
                        <TableCell className="text-center">
                          <Input type="number" min="1" value={servico.quantidade === 0 ? '' : servico.quantidade} onChange={e => atualizarQuantidadeItem('servicos', servico.id, e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))} onBlur={e => { if (!e.target.value || parseInt(e.target.value) < 1) atualizarQuantidadeItem('servicos', servico.id, 1); }} className="w-16 text-center" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input type="number" step="0.01" min="0" value={servico.valorUnitario} onChange={e => atualizarValorItem('servicos', servico.id, parseFloat(e.target.value) || 0)} className="w-24 text-right" />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          $ {servico.valorTotal.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2
                    })}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button variant="ghost" size="sm" onClick={() => removerItem('servicos', servico.id)} className="h-8 w-8 p-0 text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>)}
                  </TableBody>
                </Table>
                {itensAnalise.servicos.length > 0 && (
                  <div className="mt-4 pt-4 border-t flex justify-end">
                    <div className="text-lg font-bold">
                      {t('novoOrcamento.servicesTotal')}: $ {itensAnalise.servicos.reduce((acc, item) => acc + item.valorTotal, 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                )}
                <div className="mt-4 pt-4 border-t">
                  <Button variant="outline" onClick={() => adicionarItemAdicional('servicos')} className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    {t('novoOrcamento.addService')}
                  </Button>
                </div>
              </> : <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">{t('novoOrcamento.noServicesAdded')}</p>
                <Button variant="outline" onClick={() => adicionarItemAdicional('servicos')} className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  {t('novoOrcamento.addFirstService')}
                </Button>
              </div>}
          </CardContent>}
        </Card>

        {/* Usinagem */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-primary" />
                {t('novoOrcamento.machining')}
              </CardTitle>
              <div className="flex items-center gap-2">
                <Label htmlFor="toggle-usinagem" className="text-sm text-muted-foreground cursor-pointer">
                  
                  <CompanyText text={"Mostrar no orçamento"} />
                </Label>
                <Switch
                  id="toggle-usinagem"
                  checked={informacoesComerciais.mostrarUsinagem !== false}
                  onCheckedChange={(v) => setInformacoesComerciais(prev => ({ ...prev, mostrarUsinagem: v }))}
                />
              </div>
            </div>
            <CardDescription>
              {analiseId ? t('novoOrcamento.machiningDescAnalysis') : t('novoOrcamento.machiningDescNew')}
            </CardDescription>
          </CardHeader>
          {informacoesComerciais.mostrarUsinagem !== false && <CardContent>
            {itensAnalise.usinagem.length > 0 ? <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('novoOrcamento.machining')}</TableHead>
                      <TableHead>{t('novoOrcamento.code')}</TableHead>
                      <TableHead className="text-center">{t('novoOrcamento.qty')}</TableHead>
                      <TableHead className="text-right">{t('novoOrcamento.unitValue')}</TableHead>
                      <TableHead className="text-right">{t('novoOrcamento.total')}</TableHead>
                      <TableHead className="text-center">{t('novoOrcamento.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itensAnalise.usinagem.map(usinagem => <TableRow key={usinagem.id}>
                        <TableCell>
                          <Input value={usinagem.descricao} onChange={e => atualizarDescricaoItem('usinagem', usinagem.id, e.target.value)} placeholder={t('novoOrcamento.machiningDescPlaceholder')} className="min-w-[250px]" />
                        </TableCell>
                        <TableCell>
                          <Input value={usinagem.codigo || ''} onChange={e => setItensAnalise(prev => ({
                      ...prev,
                      usinagem: prev.usinagem.map(u => u.id === usinagem.id ? {
                        ...u,
                        codigo: e.target.value
                      } : u)
                    }))} placeholder={t('novoOrcamento.codePlaceholder')} className="min-w-[100px]" />
                        </TableCell>
                        <TableCell className="text-center">
                          <Input type="number" min="1" value={usinagem.quantidade === 0 ? '' : usinagem.quantidade} onChange={e => atualizarQuantidadeItem('usinagem', usinagem.id, e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))} onBlur={e => { if (!e.target.value || parseInt(e.target.value) < 1) atualizarQuantidadeItem('usinagem', usinagem.id, 1); }} className="w-16 text-center" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input type="number" step="0.01" min="0" value={usinagem.valorUnitario} onChange={e => atualizarValorItem('usinagem', usinagem.id, parseFloat(e.target.value) || 0)} className="w-24 text-right" />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          $ {usinagem.valorTotal.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2
                    })}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button variant="ghost" size="sm" onClick={() => removerItem('usinagem', usinagem.id)} className="h-8 w-8 p-0 text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>)}
                  </TableBody>
                </Table>
                {itensAnalise.usinagem.length > 0 && (
                  <div className="mt-4 pt-4 border-t flex justify-end">
                    <div className="text-lg font-bold">
                      {t('novoOrcamento.machiningTotal')}: $ {itensAnalise.usinagem.reduce((acc, item) => acc + item.valorTotal, 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                )}
                <div className="mt-4 pt-4 border-t">
                  <Button variant="outline" onClick={() => adicionarItemAdicional('usinagem')} className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    {t('novoOrcamento.addMachining')}
                  </Button>
                </div>
              </> : <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">{t('novoOrcamento.noMachiningAdded')}</p>
                <Button variant="outline" onClick={() => adicionarItemAdicional('usinagem')} className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  {t('novoOrcamento.addFirstMachining')}
                </Button>
              </div>}
          </CardContent>}
        </Card>

        {/* Informações Comerciais */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-primary" />
              {t('novoOrcamento.commercialInfo')}
            </CardTitle>
            <CardDescription>
              {t('novoOrcamento.commercialInfoDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="valorOrcamento">{t('novoOrcamento.quoteValue')}</Label>
                <div className="flex gap-2">
                  <Input 
                    id="valorOrcamento" 
                    type="number" 
                    min="0" 
                    step="0.01"
                    value={informacoesComerciais.valorTotal}
                    onChange={e => setInformacoesComerciais(prev => ({
                      ...prev,
                      valorTotal: parseFloat(e.target.value) || 0
                    }))}
                    className="font-medium flex-1" 
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const totalCalculado = calcularTotalGeral();
                      setInformacoesComerciais(prev => ({
                        ...prev,
                        valorTotal: totalCalculado
                      }));
                      toast({
                        title: t('novoOrcamento.valueRecalculated'),
                        description: `${t('novoOrcamento.valueUpdatedTo')} $ ${totalCalculado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      });
                    }}
                    className="whitespace-nowrap"
                  >
                    <Calculator className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="desconto">{t('novoOrcamento.discount')}</Label>
                  <div className="flex rounded-md border text-xs overflow-hidden">
                    {(['percent', 'amount'] as const).map(mode => (
                      <button key={mode} type="button" onClick={() => setDiscountMode(mode)}
                        className={`px-2 py-0.5 ${discountMode === mode ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground'}`}>
                        {mode === 'percent' ? '%' : '$'}
                      </button>
                    ))}
                  </div>
                </div>
                {discountMode === 'percent' ? (
                  <Input id="desconto" type="number" min="0" max="100" step="0.5" value={informacoesComerciais.desconto} onChange={e => setInformacoesComerciais(prev => ({
                    ...prev,
                    desconto: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0))
                  }))} />
                ) : (
                  <Input id="desconto" type="number" min="0" step="0.01"
                    value={Number(((informacoesComerciais.valorTotal || 0) * informacoesComerciais.desconto / 100).toFixed(2))}
                    onChange={e => {
                      const amount = Math.max(0, parseFloat(e.target.value) || 0);
                      setInformacoesComerciais(prev => {
                        const total = prev.valorTotal || 0;
                        return { ...prev, desconto: total > 0 ? Math.min(100, (amount / total) * 100) : 0 };
                      });
                    }} />
                )}
              </div>
              <div>
                <Label htmlFor="valorComDesconto">{t('novoOrcamento.valueWithDiscount')}</Label>
                <Input id="valorComDesconto" type="number" min="0" step="0.01"
                  value={Number(calcularValorComDesconto().toFixed(2))}
                  onChange={e => {
                    const finalValue = Math.max(0, parseFloat(e.target.value) || 0);
                    setInformacoesComerciais(prev => {
                      const total = prev.valorTotal || 0;
                      if (total <= 0) return prev;
                      const pct = ((total - Math.min(finalValue, total)) / total) * 100;
                      return { ...prev, desconto: pct };
                    });
                  }}
                  className="font-medium" />
              </div>
            </div>

            {empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO') && (
              <div className="flex items-center gap-3">
                <Switch
                  id="quote-tax"
                  checked={!informacoesComerciais.taxExempt}
                  onCheckedChange={checked => setInformacoesComerciais(prev => ({ ...prev, taxExempt: !checked }))}
                />
                <Label htmlFor="quote-tax">Sales tax</Label>
                <span className="text-sm text-muted-foreground" aria-live="polite">
                  {informacoesComerciais.taxExempt
                    ? (language === 'en' ? 'Off (0%)' : language === 'es' ? 'Desactivado (0%)' : companyUiText("Desligado (0%)"))
                    : (language === 'en' ? 'On (8.5%)' : language === 'es' ? 'Activado (8,5%)' : companyUiText("Ligado (8,5%)"))}
                </span>
              </div>
            )}

            {empresaAtual?.nome?.toUpperCase().includes('MEC HYDRO') && (
              <div className="flex flex-wrap items-center gap-3">
                <Switch
                  id="quote-urgency-fee"
                  checked={informacoesComerciais.urgencyFeeEnabled}
                  onCheckedChange={checked => setInformacoesComerciais(prev => ({ ...prev, urgencyFeeEnabled: checked, urgencyFeePercentual: checked && !(Number(prev.urgencyFeePercentual) > 0) ? 20 : prev.urgencyFeePercentual }))}
                />
                <Label htmlFor="quote-urgency-fee">Urgency fee</Label>
                {informacoesComerciais.urgencyFeeEnabled ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {[20, 30].map(p => (
                      <Button key={p} type="button" size="sm"
                        variant={Number(informacoesComerciais.urgencyFeePercentual) === p ? 'default' : 'outline'}
                        onClick={() => setInformacoesComerciais(prev => ({ ...prev, urgencyFeePercentual: p }))}>
                        {p}%
                      </Button>
                    ))}
                    <Input
                      type="number" min={0} step="0.1" className="w-24"
                      aria-label="Urgency fee %"
                      value={informacoesComerciais.urgencyFeePercentual || ''}
                      onChange={e => setInformacoesComerciais(prev => ({ ...prev, urgencyFeePercentual: parseFloat(e.target.value) || 0 }))}
                    />
                    <span className="text-sm text-muted-foreground">%</span>
                    {!(Number(informacoesComerciais.urgencyFeePercentual) > 0) && (
                      <span className="text-sm text-destructive">{language === 'en' ? 'Enter the fee %' : companyUiText("Informe o % da taxa")}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">{language === 'en' ? 'Off' : language === 'es' ? 'Desactivado' : companyUiText("Desligado")}</span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="assuntoProposta">{t('novoOrcamento.proposalSubject')}</Label>
                <Input id="assuntoProposta" value={informacoesComerciais.assuntoProposta} onChange={e => setInformacoesComerciais(prev => ({
                ...prev,
                assuntoProposta: e.target.value
              }))} placeholder={t('novoOrcamento.proposalSubjectPlaceholder')} maxLength={100} />
              </div>
              <div>
                <Label htmlFor="frete">{t('novoOrcamento.freightType')}</Label>
                <Select value={informacoesComerciais.frete} onValueChange={value => setInformacoesComerciais(prev => ({
                ...prev,
                frete: value
              }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CIF">{t('novoOrcamento.freightCIF')}</SelectItem>
                    <SelectItem value="FOB">{t('novoOrcamento.freightFOB')}</SelectItem>
                    <SelectItem value="EXW">{t('novoOrcamento.freightEXW')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="condicaoPagamento">{t('novoOrcamento.paymentCondition')}</Label>
                {usesStructuredPaymentTerms(empresaAtual?.nome) ? (() => {
                  const pt = parsePaymentTerms(informacoesComerciais.condicaoPagamento);
                  const setPt = (days: number, type: PaymentTermType) => setInformacoesComerciais(prev => ({ ...prev, condicaoPagamento: formatPaymentTerms(days, type) }));
                  return (
                    <div className="flex gap-2">
                      <div className="flex items-center">
                        <Button type="button" variant="outline" size="icon" className="h-10 w-9 rounded-r-none" onClick={() => setPt(Math.max(0, pt.days - 1), pt.type)}>−</Button>
                        <Input id="condicaoPagamento" type="number" min={0} className="w-16 rounded-none text-center" value={pt.days} onChange={e => setPt(parseInt(e.target.value || '0', 10) || 0, pt.type)} />
                        <Button type="button" variant="outline" size="icon" className="h-10 w-9 rounded-l-none" onClick={() => setPt(pt.days + 1, pt.type)}>+</Button>
                      </div>
                      <Select value={pt.type} onValueChange={v => setPt(pt.days, v as PaymentTermType)}>
                        <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PAYMENT_TERM_TYPES.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })() : (
                <Input id="condicaoPagamento" value={informacoesComerciais.condicaoPagamento} onChange={e => setInformacoesComerciais(prev => ({
                ...prev,
                condicaoPagamento: e.target.value
              }))} placeholder={t('novoOrcamento.paymentConditionPlaceholder')} />
                )}
              </div>
              <div>
                <Label htmlFor="prazoEntrega">{t('novoOrcamento.deliveryTime')}</Label>
                <Input 
                  id="prazoEntrega" 
                  type="text"
                  value={informacoesComerciais.prazoEntrega} 
                  onChange={e => setInformacoesComerciais(prev => ({
                    ...prev,
                    prazoEntrega: e.target.value
                  }))} 
                  placeholder={t('novoOrcamento.deliveryTimePlaceholder')}
                />
              </div>
              <div>
                <Label htmlFor="garantia">{t('novoOrcamento.warranty')}</Label>
                <Select value={informacoesComerciais.garantia} onValueChange={value => setInformacoesComerciais(prev => ({
                ...prev,
                garantia: value
              }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="24">{t('novoOrcamento.warranty24')}</SelectItem>
                    <SelectItem value="12">{t('novoOrcamento.warranty12')}</SelectItem>
                    <SelectItem value="6">{t('novoOrcamento.warranty6')}</SelectItem>
                    <SelectItem value="sem">{t('novoOrcamento.noWarranty')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="validadeProposta">{t('novoOrcamento.proposalValidity')}</Label>
                <Input 
                  id="validadeProposta" 
                  type="number"
                  min="1"
                  value={informacoesComerciais.validadeProposta} 
                  onChange={e => setInformacoesComerciais(prev => ({
                    ...prev,
                    validadeProposta: e.target.value
                  }))} 
                  placeholder={t('novoOrcamento.proposalValidityPlaceholder')}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="observacoes">{t('novoOrcamento.observations')}</Label>
              <Textarea id="observacoes" value={dadosOrcamento.observacoes} onChange={e => setDadosOrcamento(prev => ({
              ...prev,
              observacoes: e.target.value
            }))} placeholder={t('novoOrcamento.observationsPlaceholder')} rows={3} />
            </div>
          </CardContent>
        </Card>

        {/* Histórico de Revisões - mostrar apenas em modo de edição */}
        {mostrarHistorico && dadosOrcamento.id && (
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <FileText className="h-5 w-5" />
                📚 {t('novoOrcamento.revisionHistory')}
              </CardTitle>
              <CardDescription>
                {t('novoOrcamento.revisionHistoryDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {carregandoHistorico ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {t('novoOrcamento.loadingHistory')}
                </p>
              ) : historicoOrcamento.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {t('novoOrcamento.noRevisionsFound')}
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {historicoOrcamento.map((revisao) => (
                    <div
                      key={revisao.id}
                      className="flex items-center justify-between p-4 bg-muted/30 rounded-lg border hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge variant="outline" className="font-mono">
                            REV {revisao.numero_revisao}
                          </Badge>
                          <span className="text-sm font-medium">
                            {revisao.numero}
                          </span>
                          <Badge variant="secondary">
                            {revisao.status}
                          </Badge>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          <span className="font-medium"><CompanyText text={"Data:"} /></span> {new Date(revisao.data_revisao).toLocaleString("pt-BR")}
                          <span className="mx-2">•</span>
                          <span className="font-medium"><CompanyText text={"Valor:"} /></span> {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(revisao.valor)}
                          {revisao.desconto_percentual > 0 && (
                            <>
                              <span className="mx-2">•</span>
                              <span className="font-medium"><CompanyText text={"Desconto:"} /></span> {revisao.desconto_percentual}%
                            </>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleBaixarPDFRevisao(revisao)}
                      >
                        <Download className="h-4 w-4 mr-1" />
                        {t('novoOrcamento.downloadPdf')}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Botões de Ação */}
        <div className="flex justify-end gap-4 pt-6">
          <Button variant="outline" onClick={() => navigate("/orcamentos")}>
            {t('novoOrcamento.cancel')}
          </Button>
          <Button onClick={exportarPDF} variant="outline" className="flex items-center gap-2">
            <Download className="h-4 w-4" />
            {t('novoOrcamento.exportPdf')}
          </Button>
          <Button onClick={imprimirPDF} variant="outline" title={language === 'en' ? 'Print' : language === 'es' ? companyUiText("Imprimir") : companyUiText("Imprimir")}><Printer className="h-4 w-4 mr-2" />{language === 'en' ? 'Print' : companyUiText("Imprimir")}</Button>
          <Button onClick={salvarOrcamento} disabled={salvandoOrcamento} className="flex items-center gap-2 bg-gradient-primary hover:bg-primary-hover">
            <Save className="h-4 w-4" />
            {t('novoOrcamento.saveQuote')}
          </Button>
        </div>
      </div>

      {/* Modais das ações rápidas do topo */}
      {orcamentoAtual && (
        <>
          <AprovarOrcamentoModal
            open={showAprovarModalTop}
            onOpenChange={setShowAprovarModalTop}
            orcamento={orcamentoAtual}
            onConfirm={aprovarOrcamentoTopConfirm}
          />
          <PrecificacaoModal
            open={showPrecificacaoModalTop}
            onClose={() => setShowPrecificacaoModalTop(false)}
            orcamento={orcamentoAtual}
            onSave={sincronizarAposPrecificacao}
          />
          <VincularOrdensModal
            open={showVincularModalTop}
            onOpenChange={setShowVincularModalTop}
            orcamento={orcamentoAtual}
            onSuccess={() => {}}
          />
          {showSupplierModalTop && <EnviarPecasFornecedoresModal quote={orcamentoAtual} language={language} onClose={() => setShowSupplierModalTop(false)} />}
          <EnviarDocumentoEmailModal
            open={showEmailModalTop}
            onOpenChange={setShowEmailModalTop}
            orcamento={orcamentoAtual}
            language={language}
            onSent={({ tipo, sentAt }) => {
              if (orcamentoRef.current) {
                orcamentoRef.current = { ...orcamentoRef.current,
                  [tipo === 'invoice' ? 'email_invoice_enviado_em' : 'email_quote_enviado_em']: sentAt,
                };
              }
            }}
          />
          <Dialog open={showDeleteDialogTop} onOpenChange={(open) => { if (!excluindoTop) setShowDeleteDialogTop(open); }}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{language === 'en' ? 'Delete quote?' : language === 'es' ? '¿Eliminar presupuesto?' : companyUiText("Apagar orçamento?")}</DialogTitle>
                <DialogDescription>
                  {language === 'en'
                    ? 'This permanently deletes the quote. Linked service orders are preserved. Quotes with financial records cannot be deleted.'
                    : language === 'es'
                      ? 'El presupuesto se eliminará permanentemente. Las órdenes vinculadas se conservan. No se pueden eliminar presupuestos con registros financieros.'
                      : companyUiText("O orçamento será apagado permanentemente. As ordens de serviço vinculadas serão preservadas. Orçamentos com registros financeiros não podem ser apagados.")}
                </DialogDescription>
              </DialogHeader>
              <p className="break-words text-sm text-muted-foreground">#{orcamentoAtual.numero} — {orcamentoAtual.cliente_nome}</p>
              <DialogFooter>
                <Button variant="outline" disabled={excluindoTop} onClick={() => setShowDeleteDialogTop(false)}>
                  {language === 'en' ? 'Cancel' : companyUiText("Cancelar")}
                </Button>
                <Button variant="destructive" disabled={excluindoTop} onClick={excluirOrcamentoTop}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  {excluindoTop
                    ? (language === 'en' ? 'Deleting...' : language === 'es' ? 'Eliminando...' : companyUiText("Apagando..."))
                    : (language === 'en' ? 'Delete quote' : language === 'es' ? 'Eliminar presupuesto' : companyUiText("Apagar orçamento"))}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}

      {/* Modal de Cadastro de Novo Cliente */}
      <Dialog open={modalNovoCliente} onOpenChange={setModalNovoCliente}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('novoOrcamento.registerClient')}</DialogTitle>
            <DialogDescription>
              {t('novoOrcamento.registerClientDesc')}
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4">
            <div>
              <Label>{t('novoOrcamento.nameRazaoSocial')} *</Label>
              <Input 
                value={novoClienteData.nome}
                onChange={(e) => setNovoClienteData(prev => ({ ...prev, nome: e.target.value }))}
                placeholder={t('novoOrcamento.nameRazaoSocialPlaceholder')}
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t('novoOrcamento.cnpjCpf')}</Label>
                <Input 
                  value={novoClienteData.cnpj_cpf}
                  onChange={(e) => setNovoClienteData(prev => ({ ...prev, cnpj_cpf: e.target.value }))}
                  placeholder="00.000.000/0000-00"
                />
              </div>
              <div>
                <Label>{t('novoOrcamento.phone')}</Label>
                <Input 
                  value={novoClienteData.telefone}
                  onChange={(e) => setNovoClienteData(prev => ({ ...prev, telefone: e.target.value }))}
                  placeholder="(00) 00000-0000"
                />
              </div>
            </div>
            
            <div>
              <Label>E-mail</Label>
              <Input 
                type="email"
                value={novoClienteData.email}
                onChange={(e) => setNovoClienteData(prev => ({ ...prev, email: e.target.value }))}
                placeholder="cliente@exemplo.com"
              />
            </div>
            
            <div>
              <Label><CompanyText text={"Endereço"} /></Label>
              <Input 
                value={novoClienteData.endereco}
                onChange={(e) => setNovoClienteData(prev => ({ ...prev, endereco: e.target.value }))}
                placeholder={companyUiText("Rua, número, complemento")}
              />
            </div>
            
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label><CompanyText text={"Cidade"} /></Label>
                <Input 
                  value={novoClienteData.cidade}
                  onChange={(e) => setNovoClienteData(prev => ({ ...prev, cidade: e.target.value }))}
                  placeholder="São Paulo"
                />
              </div>
              <div>
                <Label><CompanyText text={"Estado"} /></Label>
                <Input 
                  value={novoClienteData.estado}
                  onChange={(e) => setNovoClienteData(prev => ({ ...prev, estado: e.target.value.toUpperCase() }))}
                  maxLength={2}
                  placeholder="SP"
                />
              </div>
              <div>
                <Label><CompanyText text={"CEP"} /></Label>
                <Input 
                  value={novoClienteData.cep}
                  onChange={(e) => setNovoClienteData(prev => ({ ...prev, cep: e.target.value }))}
                  placeholder="00000-000"
                />
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalNovoCliente(false)}>
              {t('novoOrcamento.cancel')}
            </Button>
            <Button onClick={handleSalvarNovoCliente}>
              <Plus className="h-4 w-4 mr-2" />
              {t('novoOrcamento.saveClient')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>;
}