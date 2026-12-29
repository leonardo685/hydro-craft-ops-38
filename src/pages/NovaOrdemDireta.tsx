import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Save, Upload, Camera, FileText, Trash2, UserPlus, Copy, ChevronsUpDown, Check, Loader2 } from "lucide-react";
import { QuantityInput } from "@/components/QuantityInput";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useClientes } from "@/hooks/use-clientes";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { hasFiscalBilling, supportsFollowUp } from "@/lib/company-features";
import { FollowUpActivationDialog } from "@/components/followup/FollowUpActivationDialog";
import { useSupplierRequest } from "@/hooks/use-supplier-request";
import { PasteOrderTextDialog } from "@/components/orders/PasteOrderTextDialog";
import { mergeMachining, mergeNotes, mergeParts, type OrderText } from "@/lib/order-text";

const NovaOrdemDireta = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { clientes } = useClientes();
  const { empresaAtual } = useEmpresa();
  const { t, language } = useLanguage();
  const [followUpNovo, setFollowUpNovo] = useState<{ id: string; numero: string; cliente: string } | null>(null);
  const supplierRequest = useSupplierRequest();
  
  const [formData, setFormData] = useState({
    cliente: "",
    orcamentoVinculado: "",
    dataAbertura: new Date().toISOString().split('T')[0],
    numeroNota: "",
    numeroSerie: "",
    urgencia: false,
    solicitante: "",
    equipamento: "",
    numeroOrdem: "",
    tecnico: "",
    problemas: "",
    prazoEstimado: "",
    prioridade: "Média",
    observacoes: "",
    motivoFalha: ""
  });

  const [orcamentosDisponiveis, setOrcamentosDisponiveis] = useState<any[]>([]);

  const [dadosTecnicos, setDadosTecnicos] = useState({
    tipoEquipamento: "",
    pressaoTrabalho: "",
    camisa: "",
    hasteComprimento: "",
    curso: "",
    conexaoA: "",
    conexaoB: "",
    temperaturaTrabalho: "",
    fluidoTrabalho: "",
    localInstalacao: "",
    potencia: "",
    numeroSerie: ""
  });

  // Fotos de chegada (4 slots fixos) - igual ao NovaAnalise
  const [fotosChegada, setFotosChegada] = useState<(File | null)[]>([null, null, null, null]);
  const [previewsChegada, setPreviewsChegada] = useState<string[]>([]);
  
  // Fotos de análise/peritagem (8 slots) - igual ao NovaAnalise
  const [fotosAnalise, setFotosAnalise] = useState<File[]>([]);
  const [previewsAnalise, setPreviewsAnalise] = useState<string[]>([]);

  const [pecasUtilizadas, setPecasUtilizadas] = useState<Array<{
    quantidade: number;
    peca: string;
  }>>([]);
  
  const [novaPecaAdicional, setNovaPecaAdicional] = useState({
    quantidade: 1,
    peca: ""
  });

  const [documentos, setDocumentos] = useState<Array<{ file: File; nome: string; tipo: string }>>([]);

  // Copiar ordem states
  const [ordensExistentes, setOrdensExistentes] = useState<Array<{ id: string; numero_ordem: string; cliente_nome: string; equipamento: string }>>([]);
  const [copiarOrdemOpen, setCopiarOrdemOpen] = useState(false);
  const [copiarOrdemValue, setCopiarOrdemValue] = useState("");
  const [copiando, setCopiando] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const submittingRef = useRef(false);

  // Serviços pré-determinados
  const [servicosPreDeterminados, setServicosPreDeterminados] = useState({
    desmontagem: false,
    limpeza: false,
    teste: false,
    pintura: false,
    recondicionamento: false
  });
  const [servicosPersonalizados, setServicosPersonalizados] = useState("");

  // Arrays para múltiplos serviços e usinagens adicionais
  const [servicosAdicionais, setServicosAdicionais] = useState<Array<{ quantidade: number; nome: string; codigo?: string }>>([]);
  const [usinagemAdicional, setUsinagemAdicional] = useState<Array<{ quantidade: number; nome: string; codigo?: string }>>([]);
  
  // Campos temporários para novos itens
  const [novoServicoAdicional, setNovoServicoAdicional] = useState({ quantidade: 1, nome: "", codigo: "" });
  const [novaUsinagemAdicional, setNovaUsinagemAdicional] = useState({ quantidade: 1, nome: "", codigo: "" });

  // Estados para quantidades e nomes editáveis dos serviços
  const [servicosQuantidades, setServicosQuantidades] = useState({
    desmontagem: 1,
    limpeza: 1,
    teste: 1,
    pintura: 1,
    recondicionamento: 1,
    personalizado: 1
  });

  const [servicosNomes, setServicosNomes] = useState({
    desmontagem: t('novaAnalise.disassemblyAssembly'),
    limpeza: t('novaAnalise.equipmentCleaning'),
    teste: t('novaAnalise.performanceTest'),
    pintura: t('novaAnalise.equipmentPainting'),
    recondicionamento: t('novaAnalise.threadReconditioning')
  });

  // Usinagem
  const [usinagem, setUsinagem] = useState({
    usinagemHaste: false,
    usinagemTampaGuia: false,
    usinagemEmbolo: false,
    usinagemCabecoteDianteiro: false,
    usinagemCabecoteTraseiro: false
  });
  const [usinagemPersonalizada, setUsinagemPersonalizada] = useState("");

  // Estados para quantidades e nomes editáveis das usinagens
  const [usinagemQuantidades, setUsinagemQuantidades] = useState({
    usinagemHaste: 1,
    usinagemTampaGuia: 1,
    usinagemEmbolo: 1,
    usinagemCabecoteDianteiro: 1,
    usinagemCabecoteTraseiro: 1,
    personalizada: 1
  });

  const [usinagemNomes, setUsinagemNomes] = useState({
    usinagemHaste: t('novaAnalise.rodMachining'),
    usinagemTampaGuia: t('novaAnalise.guideCapMachining'),
    usinagemEmbolo: t('novaAnalise.pistonMachining'),
    usinagemCabecoteDianteiro: t('novaAnalise.frontHeadMachining'),
    usinagemCabecoteTraseiro: t('novaAnalise.rearHeadMachining')
  });

  // Atualizar nomes quando o idioma mudar
  useEffect(() => {
    setServicosNomes({
      desmontagem: t('novaAnalise.disassemblyAssembly'),
      limpeza: t('novaAnalise.equipmentCleaning'),
      teste: t('novaAnalise.performanceTest'),
      pintura: t('novaAnalise.equipmentPainting'),
      recondicionamento: t('novaAnalise.threadReconditioning')
    });
    setUsinagemNomes({
      usinagemHaste: t('novaAnalise.rodMachining'),
      usinagemTampaGuia: t('novaAnalise.guideCapMachining'),
      usinagemEmbolo: t('novaAnalise.pistonMachining'),
      usinagemCabecoteDianteiro: t('novaAnalise.frontHeadMachining'),
      usinagemCabecoteTraseiro: t('novaAnalise.rearHeadMachining')
    });
  }, [language, t]);

  // Gerar número da ordem automaticamente
  useEffect(() => {
    const gerarNumeroOrdem = async () => {
      try {
        if (empresaAtual?.id) {
          const { data, error } = await supabase.rpc('gerar_proximo_numero_ordem', {
            p_empresa_id: empresaAtual.id
          });
          
          if (!error && data) {
            setFormData(prev => ({ ...prev, numeroOrdem: data }));
            return;
          }
          console.warn('Erro na RPC, usando fallback:', error);
        }
        
        const ano = new Date().getFullYear().toString().slice(-2);
        const timestamp = Date.now().toString().slice(-4);
        const numeroFormatado = `MH-${timestamp}-${ano}`;
        setFormData(prev => ({ ...prev, numeroOrdem: numeroFormatado }));
      } catch (error) {
        console.error('Erro ao gerar número da ordem:', error);
        const ano = new Date().getFullYear().toString().slice(-2);
        const timestamp = Date.now().toString().slice(-4);
        setFormData(prev => ({ ...prev, numeroOrdem: `MH-${timestamp}-${ano}` }));
      }
    };

    gerarNumeroOrdem();
  }, [empresaAtual?.id]);

  // Carregar orçamentos disponíveis
  useEffect(() => {
    const carregarOrcamentos = async () => {
      try {
        const { data, error } = await supabase
          .from('orcamentos')
          .select('*')
          .in('status', ['pendente', 'aprovado', 'faturamento'])
          .order('created_at', { ascending: false });

        if (error) throw error;
        setOrcamentosDisponiveis(data || []);
      } catch (error) {
        console.error('Erro ao carregar orçamentos:', error);
      }
    };

    carregarOrcamentos();
  }, []);

  // Carregar ordens existentes para copiar
  useEffect(() => {
    const carregarOrdens = async () => {
      if (!empresaAtual?.id) return;
      try {
        const { data, error } = await supabase
          .from('ordens_servico')
          .select('id, numero_ordem, cliente_nome, equipamento')
          .eq('empresa_id', empresaAtual.id)
          .order('created_at', { ascending: false })
          .limit(500);

        if (error) throw error;
        setOrdensExistentes(data || []);
      } catch (error) {
        console.error('Erro ao carregar ordens:', error);
      }
    };
    carregarOrdens();
  }, [empresaAtual?.id]);

  // Copiar ordem existente
  const copiarOrdem = async (ordemId: string) => {
    setCopiando(true);
    try {
      // Fetch full order
      const { data: ordem, error } = await supabase
        .from('ordens_servico')
        .select('*')
        .eq('id', ordemId)
        .single();

      if (error || !ordem) throw error || new Error('Ordem não encontrada');

      // Match client by name
      const clienteMatch = clientes.find(c => c.nome === ordem.cliente_nome);

      // Populate formData (keep numeroOrdem)
      setFormData(prev => ({
        ...prev,
        cliente: clienteMatch?.id || '',
        equipamento: ordem.equipamento || '',
        numeroSerie: ordem.numero_serie || '',
        numeroNota: ordem.pdf_nota_fiscal || '',
        tecnico: ordem.tecnico || '',
        problemas: ordem.descricao_problema || '',
        prioridade: ordem.prioridade ? ordem.prioridade.charAt(0).toUpperCase() + ordem.prioridade.slice(1) : 'Média',
        observacoes: ordem.observacoes_tecnicas || '',
        motivoFalha: ordem.motivo_falha || '',
        prazoEstimado: ordem.tempo_estimado || '',
        orcamentoVinculado: ordem.orcamento_id || '',
      }));

      // Populate technical data
      setDadosTecnicos({
        tipoEquipamento: ordem.categoria_equipamento || '',
        pressaoTrabalho: ordem.pressao_trabalho || '',
        camisa: ordem.camisa || '',
        hasteComprimento: ordem.haste_comprimento || '',
        curso: ordem.curso || '',
        conexaoA: ordem.conexao_a || '',
        conexaoB: ordem.conexao_b || '',
        temperaturaTrabalho: ordem.temperatura_trabalho || '',
        fluidoTrabalho: ordem.fluido_trabalho || '',
        localInstalacao: ordem.local_instalacao || '',
        potencia: ordem.potencia || '',
        numeroSerie: ordem.numero_serie || '',
      });

      // Populate pecas
      if (ordem.pecas_necessarias && Array.isArray(ordem.pecas_necessarias)) {
        setPecasUtilizadas((ordem.pecas_necessarias as any[]).map((p: any) => ({
          quantidade: p.quantidade || 1,
          peca: p.peca || p.nome || '',
        })));
      }

      // Populate services
      if (ordem.servicos_necessarios && Array.isArray(ordem.servicos_necessarios)) {
        const svcs = ordem.servicos_necessarios as any[];
        const serviceNames = ['desmontagem', 'limpeza', 'teste', 'pintura', 'recondicionamento'];
        const defaultNames: Record<string, string> = {
          desmontagem: t('novaAnalise.disassemblyAssembly'),
          limpeza: t('novaAnalise.equipmentCleaning'),
          teste: t('novaAnalise.performanceTest'),
          pintura: t('novaAnalise.equipmentPainting'),
          recondicionamento: t('novaAnalise.threadReconditioning'),
        };

        const newPre: any = { desmontagem: false, limpeza: false, teste: false, pintura: false, recondicionamento: false };
        const newQtd: any = { ...servicosQuantidades };
        const newNomes: any = { ...servicosNomes };
        const extras: Array<{ quantidade: number; nome: string; codigo?: string }> = [];

        svcs.forEach((s: any) => {
          const matched = serviceNames.find(key => {
            const defName = defaultNames[key];
            return defName && s.nome && (s.nome.toLowerCase().includes(defName.toLowerCase().substring(0, 10)));
          });
          if (matched) {
            newPre[matched] = true;
            newQtd[matched] = s.quantidade || 1;
            newNomes[matched] = s.nome || defaultNames[matched];
          } else {
            extras.push({ quantidade: s.quantidade || 1, nome: s.nome || '', codigo: s.codigo || '' });
          }
        });

        setServicosPreDeterminados(newPre);
        setServicosQuantidades(prev => ({ ...prev, ...newQtd }));
        setServicosNomes(prev => ({ ...prev, ...newNomes }));
        setServicosAdicionais(extras);
      }

      // Populate machining
      if (ordem.usinagem_necessaria && Array.isArray(ordem.usinagem_necessaria)) {
        const usns = ordem.usinagem_necessaria as any[];
        const usinagemKeys = ['usinagemHaste', 'usinagemTampaGuia', 'usinagemEmbolo', 'usinagemCabecoteDianteiro', 'usinagemCabecoteTraseiro'];
        const defaultUNames: Record<string, string> = {
          usinagemHaste: t('novaAnalise.rodMachining'),
          usinagemTampaGuia: t('novaAnalise.guideCapMachining'),
          usinagemEmbolo: t('novaAnalise.pistonMachining'),
          usinagemCabecoteDianteiro: t('novaAnalise.frontHeadMachining'),
          usinagemCabecoteTraseiro: t('novaAnalise.rearHeadMachining'),
        };

        const newU: any = { usinagemHaste: false, usinagemTampaGuia: false, usinagemEmbolo: false, usinagemCabecoteDianteiro: false, usinagemCabecoteTraseiro: false };
        const newUQtd: any = { ...usinagemQuantidades };
        const newUNomes: any = { ...usinagemNomes };
        const uExtras: Array<{ quantidade: number; nome: string; codigo?: string }> = [];

        usns.forEach((u: any) => {
          const matched = usinagemKeys.find(key => {
            const defName = defaultUNames[key];
            return defName && u.nome && (u.nome.toLowerCase().includes(defName.toLowerCase().substring(0, 10)));
          });
          if (matched) {
            newU[matched] = true;
            newUQtd[matched] = u.quantidade || 1;
            newUNomes[matched] = u.nome || defaultUNames[matched];
          } else {
            uExtras.push({ quantidade: u.quantidade || 1, nome: u.nome || '', codigo: u.codigo || '' });
          }
        });

        setUsinagem(newU);
        setUsinagemQuantidades(prev => ({ ...prev, ...newUQtd }));
        setUsinagemNomes(prev => ({ ...prev, ...newUNomes }));
        setUsinagemAdicional(uExtras);
      }

      // Fetch and populate photos
      const { data: fotos } = await supabase
        .from('fotos_equipamentos')
        .select('*')
        .eq('ordem_servico_id', ordemId);

      if (fotos && fotos.length > 0) {
        const newFotosChegada: (File | null)[] = [null, null, null, null];
        const newPreviewsChegada: string[] = [];
        const newFotosAnalise: File[] = [];
        const newPreviewsAnalise: string[] = [];

        for (let i = 0; i < fotos.length; i++) {
          try {
            const response = await fetch(fotos[i].arquivo_url);
            const blob = await response.blob();
            const file = new File([blob], fotos[i].nome_arquivo || `foto_${i}.jpg`, { type: blob.type || 'image/jpeg' });
            
            if (i < 4) {
              newFotosChegada[i] = file;
              newPreviewsChegada[i] = fotos[i].arquivo_url;
            } else {
              newFotosAnalise.push(file);
              newPreviewsAnalise.push(fotos[i].arquivo_url);
            }
          } catch (e) {
            console.warn('Erro ao baixar foto:', e);
          }
        }

        setFotosChegada(newFotosChegada);
        setPreviewsChegada(newPreviewsChegada);
        setFotosAnalise(newFotosAnalise);
        setPreviewsAnalise(newPreviewsAnalise);
      }

      // Fetch and populate documents
      const { data: docs } = await supabase
        .from('documentos_ordem')
        .select('*')
        .eq('ordem_servico_id', ordemId);

      if (docs && docs.length > 0) {
        const newDocs: Array<{ file: File; nome: string; tipo: string }> = [];
        for (const doc of docs) {
          try {
            const response = await fetch(doc.arquivo_url);
            const blob = await response.blob();
            const file = new File([blob], doc.nome_arquivo, { type: doc.tipo_arquivo || 'application/octet-stream' });
            newDocs.push({ file, nome: doc.nome_arquivo, tipo: doc.tipo_arquivo });
          } catch (e) {
            console.warn('Erro ao baixar documento:', e);
          }
        }
        setDocumentos(newDocs);
      }

      toast({
        title: companyUiText("Dados copiados!"),
        description: companyUiFormat("Dados copiados da ordem {{0}}", [ordem.numero_ordem]),
      });
    } catch (error) {
      console.error('Erro ao copiar ordem:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro ao copiar dados da ordem"),
        variant: "destructive",
      });
    } finally {
      setCopiando(false);
    }
  };

  // Handler para fotos de chegada (igual ao NovaAnalise)
  const handlePhotoUpload = (index: number, file: File | null) => {
    const newFotos = [...fotosChegada];
    newFotos[index] = file;
    setFotosChegada(newFotos);

    const newPreviews = [...previewsChegada];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        newPreviews[index] = reader.result as string;
        setPreviewsChegada([...newPreviews]);
      };
      reader.readAsDataURL(file);
    } else {
      newPreviews[index] = '';
      setPreviewsChegada([...newPreviews]);
    }
  };

  const openFileSelector = (index: number) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0] || null;
      handlePhotoUpload(index, file);
    };
    input.click();
  };

  // Handler para fotos de análise (igual ao NovaAnalise)
  const handleFotoAnaliseChange = (index: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const newFotos = [...fotosAnalise];
      newFotos[index] = file;
      setFotosAnalise(newFotos);

      const reader = new FileReader();
      reader.onloadend = () => {
        const newPreviews = [...previewsAnalise];
        newPreviews[index] = reader.result as string;
        setPreviewsAnalise(newPreviews);
      };
      reader.readAsDataURL(file);
    }
  };

  // Handler para documentos
  const handleDocumentoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newDocumentos: Array<{ file: File; nome: string; tipo: string }> = [];
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const tipo = file.type;
      
      if (
        tipo.includes('pdf') || 
        tipo.includes('spreadsheet') || 
        tipo.includes('excel') ||
        tipo.includes('word') ||
        tipo.includes('document') ||
        file.name.endsWith('.xlsx') ||
        file.name.endsWith('.xls') ||
        file.name.endsWith('.pdf') ||
        file.name.endsWith('.doc') ||
        file.name.endsWith('.docx')
      ) {
        newDocumentos.push({ 
          file, 
          nome: file.name,
          tipo: file.type || 'application/octet-stream'
        });
      } else {
        toast({
          title: companyUiText("Formato não suportado"),
          description: companyUiFormat("O arquivo {{0}} não é um documento válido (PDF, Excel, Word)", [file.name]),
          variant: "destructive"
        });
      }
    }

    setDocumentos([...documentos, ...newDocumentos]);
  };

  // Montar serviços para salvar
  const montarServicos = () => {
    const servicos: Array<{ quantidade: number; nome: string; codigo?: string }> = [];

    if (servicosPreDeterminados.desmontagem) {
      servicos.push({
        quantidade: servicosQuantidades.desmontagem,
        nome: servicosNomes.desmontagem,
        codigo: (servicosQuantidades as any).desmontagem_codigo || ""
      });
    }
    if (servicosPreDeterminados.limpeza) {
      servicos.push({
        quantidade: servicosQuantidades.limpeza,
        nome: servicosNomes.limpeza,
        codigo: (servicosQuantidades as any).limpeza_codigo || ""
      });
    }
    if (servicosPreDeterminados.teste) {
      servicos.push({
        quantidade: servicosQuantidades.teste,
        nome: servicosNomes.teste,
        codigo: (servicosQuantidades as any).teste_codigo || ""
      });
    }
    if (servicosPreDeterminados.pintura) {
      servicos.push({
        quantidade: servicosQuantidades.pintura,
        nome: servicosNomes.pintura,
        codigo: (servicosQuantidades as any).pintura_codigo || ""
      });
    }
    if (servicosPreDeterminados.recondicionamento) {
      servicos.push({
        quantidade: servicosQuantidades.recondicionamento,
        nome: servicosNomes.recondicionamento,
        codigo: (servicosQuantidades as any).recondicionamento_codigo || ""
      });
    }
    if (servicosPersonalizados.trim()) {
      servicos.push({
        quantidade: servicosQuantidades.personalizado,
        nome: servicosPersonalizados,
        codigo: (servicosQuantidades as any).personalizado_codigo || ""
      });
    }

    servicosAdicionais.forEach(servico => {
      servicos.push(servico);
    });

    return servicos;
  };

  // Montar usinagem para salvar
  const montarUsinagem = () => {
    const usinagens: Array<{ quantidade: number; nome: string; codigo?: string }> = [];

    if (usinagem.usinagemHaste) {
      usinagens.push({
        quantidade: usinagemQuantidades.usinagemHaste,
        nome: usinagemNomes.usinagemHaste,
        codigo: (usinagemQuantidades as any).usinagemHaste_codigo || ""
      });
    }
    if (usinagem.usinagemTampaGuia) {
      usinagens.push({
        quantidade: usinagemQuantidades.usinagemTampaGuia,
        nome: usinagemNomes.usinagemTampaGuia,
        codigo: (usinagemQuantidades as any).usinagemTampaGuia_codigo || ""
      });
    }
    if (usinagem.usinagemEmbolo) {
      usinagens.push({
        quantidade: usinagemQuantidades.usinagemEmbolo,
        nome: usinagemNomes.usinagemEmbolo,
        codigo: (usinagemQuantidades as any).usinagemEmbolo_codigo || ""
      });
    }
    if (usinagem.usinagemCabecoteDianteiro) {
      usinagens.push({
        quantidade: usinagemQuantidades.usinagemCabecoteDianteiro,
        nome: usinagemNomes.usinagemCabecoteDianteiro,
        codigo: (usinagemQuantidades as any).usinagemCabecoteDianteiro_codigo || ""
      });
    }
    if (usinagem.usinagemCabecoteTraseiro) {
      usinagens.push({
        quantidade: usinagemQuantidades.usinagemCabecoteTraseiro,
        nome: usinagemNomes.usinagemCabecoteTraseiro,
        codigo: (usinagemQuantidades as any).usinagemCabecoteTraseiro_codigo || ""
      });
    }
    if (usinagemPersonalizada.trim()) {
      usinagens.push({
        quantidade: usinagemQuantidades.personalizada,
        nome: usinagemPersonalizada,
        codigo: (usinagemQuantidades as any).personalizada_codigo || ""
      });
    }

    usinagemAdicional.forEach(item => {
      usinagens.push(item);
    });

    return usinagens;
  };

  // Upload de fotos
  const uploadFotos = async (ordemId: string) => {
    const todasFotos = [
      ...fotosChegada.filter(f => f !== null),
      ...fotosAnalise.filter(f => f !== undefined && f !== null)
    ];

    if (todasFotos.length === 0) return;

    for (let i = 0; i < todasFotos.length; i++) {
      const foto = todasFotos[i];
      if (!foto) continue;
      
      const timestamp = Date.now();
      const fileName = `${ordemId}_${timestamp}_${i}_${foto.name}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('equipamentos')
        .upload(filePath, foto);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('equipamentos')
        .getPublicUrl(filePath);

      const { error: dbError } = await supabase
        .from('fotos_equipamentos')
        .insert({
          ordem_servico_id: ordemId,
          arquivo_url: urlData.publicUrl,
          nome_arquivo: foto.name,
          apresentar_orcamento: false,
          empresa_id: empresaAtual?.id || null
        });

      if (dbError) throw dbError;
    }
  };

  // Upload de documentos
  const uploadDocumentos = async (ordemId: string) => {
    if (documentos.length === 0) return;

    let errosUpload = 0;

    for (let i = 0; i < documentos.length; i++) {
      const documento = documentos[i];
      try {
        const timestamp = Date.now();
        const fileName = `${ordemId}_${timestamp}_${i}_${documento.file.name}`;
        const filePath = `${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('documentos-tecnicos')
          .upload(filePath, documento.file);

        if (uploadError) {
          console.error(`Erro no upload do documento ${documento.file.name}:`, uploadError);
          errosUpload++;
          continue;
        }

        const { data: urlData } = supabase.storage
          .from('documentos-tecnicos')
          .getPublicUrl(filePath);

        const { error: dbError } = await supabase
          .from('documentos_ordem')
          .insert({
            ordem_servico_id: ordemId,
            arquivo_url: urlData.publicUrl,
            nome_arquivo: documento.file.name,
            tipo_arquivo: documento.tipo,
            tamanho_bytes: documento.file.size,
            empresa_id: empresaAtual?.id || null
          });

        if (dbError) {
          console.error(`Erro ao salvar documento ${documento.file.name} no banco:`, dbError);
          errosUpload++;
          continue;
        }

        console.log(`✅ Documento ${i + 1}/${documentos.length} salvo: ${documento.file.name}`);
      } catch (error) {
        console.error(`Erro ao processar documento ${documento.file.name}:`, error);
        errosUpload++;
      }
    }

    if (errosUpload > 0) {
      toast({
        title: companyUiText("Aviso"),
        description: companyUiFormat("{{0}} de {{1}} documentos não puderam ser salvos.", [errosUpload, documentos.length]),
        variant: "destructive",
      });
    }
  };

  // Pasted technical text: only fields found in the text change; existing parts and notes are kept.
  const aplicarTextoColado = (r: OrderText) => {
    setDadosTecnicos(prev => ({ ...prev, tipoEquipamento: prev.tipoEquipamento || r.tipoEquipamento, pressaoTrabalho: r.pressao || prev.pressaoTrabalho, camisa: r.camisa || prev.camisa, hasteComprimento: r.haste || prev.hasteComprimento, curso: r.curso || prev.curso }));
    setPecasUtilizadas(prev => mergeParts(prev, r.pecas));
    setUsinagemAdicional(prev => mergeMachining(prev, r.usinagem));
    setServicosAdicionais(prev => mergeMachining(prev, r.servicos));
    setFormData(prev => ({ ...prev, observacoes: mergeNotes(prev.observacoes, [...r.ignoradas, r.observacoes].filter(Boolean).join('\n')) }));
  };

  const handleSave = async () => {
    // Proteção contra múltiplos cliques
    if (submittingRef.current || isSaving) return;
    // Orders with parts: ask which supplier quotes them before saving; the email goes out once the order exists.
    const supplierChoice = formData.cliente && formData.equipamento ? await supplierRequest.ask(pecasUtilizadas) : null;
    if (supplierChoice === undefined || submittingRef.current) return;
    submittingRef.current = true;
    setIsSaving(true);

    try {
      if (!formData.cliente || !formData.equipamento) {
        toast({
          title: companyUiText("Campos obrigatórios"),
          description: companyUiText("Preencha Cliente e Equipamento"),
          variant: "destructive"
        });
        submittingRef.current = false;
        setIsSaving(false);
        return;
      }

      const clienteSelecionado = clientes.find(c => c.id === formData.cliente);

      // Regenerar número no momento do save para evitar duplicatas
      let numeroOrdemFinal = formData.numeroOrdem;
      if (empresaAtual?.id) {
        const { data: novoNumero } = await supabase.rpc('gerar_proximo_numero_ordem', {
          p_empresa_id: empresaAtual.id
        });
        if (novoNumero) {
          numeroOrdemFinal = novoNumero;
          setFormData(prev => ({ ...prev, numeroOrdem: novoNumero }));
        }
      }

      const ordemData = {
        numero_ordem: numeroOrdemFinal,
        cliente_nome: clienteSelecionado?.nome || '',
        // The customer link is what puts this order on the customer's dashboard.
        cliente_id: clienteSelecionado?.id || null,
        equipamento: formData.equipamento,
        tecnico: formData.tecnico,
        descricao_problema: formData.problemas,
        motivo_falha: formData.motivoFalha,
        tempo_estimado: formData.prazoEstimado,
        prioridade: formData.prioridade.toLowerCase(),
        observacoes_tecnicas: formData.observacoes,
        status: 'pendente',
        data_entrada: formData.dataAbertura,
        recebimento_id: null,
        orcamento_id: formData.orcamentoVinculado || null,
        pecas_necessarias: pecasUtilizadas,
        servicos_necessarios: montarServicos(),
        usinagem_necessaria: montarUsinagem(),
        empresa_id: empresaAtual?.id || null,
        // Technical data
        categoria_equipamento: dadosTecnicos.tipoEquipamento || null,
        pressao_trabalho: dadosTecnicos.pressaoTrabalho || null,
        camisa: dadosTecnicos.camisa || null,
        haste_comprimento: dadosTecnicos.hasteComprimento || null,
        curso: dadosTecnicos.curso || null,
        conexao_a: dadosTecnicos.conexaoA || null,
        conexao_b: dadosTecnicos.conexaoB || null,
        temperatura_trabalho: dadosTecnicos.temperaturaTrabalho || null,
        fluido_trabalho: dadosTecnicos.fluidoTrabalho || null,
        local_instalacao: dadosTecnicos.localInstalacao || null,
        potencia: dadosTecnicos.potencia || null,
        numero_serie: dadosTecnicos.numeroSerie || formData.numeroSerie || null,
      };

      const { data, error } = await supabase
        .from('ordens_servico')
        .insert(ordemData)
        .select()
        .single();

      if (error) throw error;

      await uploadFotos(data.id);
      await uploadDocumentos(data.id);
      await supplierRequest.send(data.id, supplierChoice);

      toast({
        title: companyUiText("Sucesso!"),
        description: companyUiText("Ordem de serviço criada com sucesso")
      });

      if (empresaAtual?.id && supportsFollowUp(empresaAtual.nome)) {
        setFollowUpNovo({ id: data.id, numero: data.numero_ordem, cliente: data.cliente_nome });
        return;
      }
      navigate('/analise');
    } catch (error) {
      console.error('Erro ao salvar:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro ao criar ordem de serviço"),
        variant: "destructive"
      });
      submittingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() => navigate('/analise')}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('novaAnalise.back')}
            </Button>
            <div>
              <h1 className="text-3xl font-bold"><CompanyText text={"Nova Análise"} /></h1>
              <p className="text-muted-foreground"><CompanyText text={"Ordem sem vinculação a recebimento"} /></p>
            </div>
          </div>
          <Button onClick={handleSave} className="gap-2" disabled={isSaving}>
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? companyUiText("Salvando...") : t('novaAnalise.save')}
          </Button>
        </div>

        {/* Informações Básicas */}
        <Card>
          <CardHeader>
            <CardTitle>{t('novaAnalise.basicInfo')}</CardTitle>
            <CardDescription><CompanyText text={"Dados principais da ordem de serviço"} /></CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <PasteOrderTextDialog onApply={aplicarTextoColado} />
            {/* Copiar Ordem Existente */}
            <div className="p-3 border border-dashed border-primary/30 rounded-lg bg-primary/5">
              <Label className="text-sm font-medium flex items-center gap-2 mb-2">
                <Copy className="h-4 w-4" />
                
                <CompanyText text={"Copiar de Ordem Existente"} />
              </Label>
              <Popover open={copiarOrdemOpen} onOpenChange={setCopiarOrdemOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={copiarOrdemOpen}
                    className="w-full justify-between"
                    disabled={copiando}
                  >
                    {copiando ? (
                      <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />  <CompanyText text={"Copiando..."} /></span>
                    ) : copiarOrdemValue ? (
                      ordensExistentes.find(o => o.id === copiarOrdemValue)
                        ? `${ordensExistentes.find(o => o.id === copiarOrdemValue)!.numero_ordem} - ${ordensExistentes.find(o => o.id === copiarOrdemValue)!.cliente_nome}`
                        : companyUiText("Selecione uma ordem...")
                    ) : (
                      "Selecione uma ordem para copiar..."
                    )}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder={companyUiText("Buscar ordem...")} />
                    <CommandList>
                      <CommandEmpty><CompanyText text={"Nenhuma ordem encontrada."} /></CommandEmpty>
                      <CommandGroup>
                        {ordensExistentes.map((ordem) => (
                          <CommandItem
                            key={ordem.id}
                            value={`${ordem.numero_ordem} ${ordem.cliente_nome} ${ordem.equipamento}`}
                            onSelect={() => {
                              setCopiarOrdemValue(ordem.id);
                              setCopiarOrdemOpen(false);
                              copiarOrdem(ordem.id);
                            }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", copiarOrdemValue === ordem.id ? "opacity-100" : "opacity-0")} />
                            <span className="truncate">
                              <span className="font-medium">{ordem.numero_ordem}</span>
                              {" - "}{ordem.cliente_nome} - {ordem.equipamento}
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <Label className="text-sm font-medium text-muted-foreground">{t('novaAnalise.orderNumber')}</Label>
                <p className="font-medium">{formData.numeroOrdem}</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-muted-foreground">{t('novaAnalise.entryDate')}</Label>
                <Input
                  type="date"
                  value={formData.dataAbertura}
                  onChange={(e) => setFormData({...formData, dataAbertura: e.target.value})}
                />
              </div>
              <div className="flex items-center space-x-2 pt-6">
                <Checkbox
                  id="urgencia"
                  checked={formData.urgencia}
                  onCheckedChange={(checked) => setFormData({...formData, urgencia: checked as boolean})}
                />
                <Label htmlFor="urgencia"><CompanyText text={"Urgência"} /></Label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="cliente">{t('novaAnalise.client')}*</Label>
                <Select value={formData.cliente} onValueChange={(value) => setFormData({...formData, cliente: value})}>
                  <SelectTrigger>
                    <SelectValue placeholder={companyUiText("Selecione...")} />
                  </SelectTrigger>
                  <SelectContent>
                    {clientes.map(cliente => (
                      <SelectItem key={cliente.id} value={cliente.id}>
                        {cliente.nome} {cliente.cnpj_cpf ? `(${cliente.cnpj_cpf.slice(-4)})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full mt-2"
                  onClick={() => navigate("/cadastros")}
                >
                  <UserPlus className="h-4 w-4 mr-2" />
                  
                  <CompanyText text={"Cadastrar Cliente"} />
                </Button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="equipamento">{t('novaAnalise.equipmentType')}*</Label>
                <Input
                  id="equipamento"
                  value={formData.equipamento}
                  onChange={(e) => setFormData({...formData, equipamento: e.target.value})}
                  placeholder={companyUiText("Tipo de equipamento")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="numeroSerie">{t('novaAnalise.serialNumber')}</Label>
                <Input
                  id="numeroSerie"
                  value={formData.numeroSerie}
                  onChange={(e) => setFormData({...formData, numeroSerie: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {hasFiscalBilling(empresaAtual?.nome) && <div className="space-y-2">
                <Label htmlFor="numeroNota">{t('novaAnalise.invoice')}</Label>
                <Input
                  id="numeroNota"
                  value={formData.numeroNota}
                  onChange={(e) => setFormData({...formData, numeroNota: e.target.value})}
                  placeholder={companyUiText("Opcional")}
                />
              </div>}
              <div className="space-y-2">
                <Label htmlFor="orcamentoVinculado"><CompanyText text={"Vincular Orçamento (Opcional)"} /></Label>
                <Select 
                  value={formData.orcamentoVinculado} 
                  onValueChange={(value) => setFormData({...formData, orcamentoVinculado: value})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={companyUiText("Nenhum orçamento vinculado")} />
                  </SelectTrigger>
                  <SelectContent>
                    {orcamentosDisponiveis.map(orc => (
                      <SelectItem key={orc.id} value={orc.id}>
                        {orc.numero} - {orc.cliente_nome} - {orc.equipamento}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Fotos de Chegada - igual ao NovaAnalise */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              📷 {t('novaAnalise.arrivalPhotos')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="space-y-3">
                  <Card 
                    className="aspect-square bg-muted/30 border-2 border-dashed border-border hover:border-primary/50 transition-colors cursor-pointer"
                    onClick={() => openFileSelector(index)}
                  >
                    <CardContent className="flex items-center justify-center h-full p-4">
                      {previewsChegada[index] ? (
                        <div className="relative w-full h-full">
                          <img
                            src={previewsChegada[index]}
                            alt={companyUiFormat("Foto {{0}}", [index + 1])}
                            className="w-full h-full object-cover rounded"
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="absolute top-2 right-2 h-6 w-6 p-0"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePhotoUpload(index, null);
                            }}
                          >
                            ×
                          </Button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Camera className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                          <p className="text-sm text-muted-foreground">{t('novaAnalise.addPhoto')}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Dados Técnicos - igual ao NovaAnalise */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              ⚙️ {t('novaAnalise.technicalData')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="tipoEquipamento">{t('novaAnalise.equipmentTypeLabel')}</Label>
                <Input
                  id="tipoEquipamento"
                  value={dadosTecnicos.tipoEquipamento}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, tipoEquipamento: e.target.value })}
                  placeholder={companyUiText("Ex: Bomba Centrífuga")}
                />
              </div>
              <div>
                <Label htmlFor="pressaoTrabalho">{t('novaAnalise.workPressure')}</Label>
                <Input
                  id="pressaoTrabalho"
                  value={dadosTecnicos.pressaoTrabalho}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, pressaoTrabalho: e.target.value })}
                  placeholder={companyUiText("Ex: 350 bar")}
                />
              </div>
              <div>
                <Label htmlFor="camisa">{t('novaAnalise.shirt')}</Label>
                <Input
                  id="camisa"
                  value={dadosTecnicos.camisa}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, camisa: e.target.value })}
                  placeholder="Ex: 100mm"
                />
              </div>
              <div>
                <Label htmlFor="hasteComprimento">{t('novaAnalise.rodLength')}</Label>
                <Input
                  id="hasteComprimento"
                  value={dadosTecnicos.hasteComprimento}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, hasteComprimento: e.target.value })}
                  placeholder="Ex: 800mm"
                />
              </div>
              <div>
                <Label htmlFor="curso">{t('novaAnalise.stroke')}</Label>
                <Input
                  id="curso"
                  value={dadosTecnicos.curso}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, curso: e.target.value })}
                  placeholder="Ex: 600mm"
                />
              </div>
              <div>
                <Label htmlFor="conexaoA">{t('novaAnalise.connectionA')}</Label>
                <Input
                  id="conexaoA"
                  value={dadosTecnicos.conexaoA}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, conexaoA: e.target.value })}
                  placeholder={companyUiText("Ex: 3/4 NPT")}
                />
              </div>
              <div>
                <Label htmlFor="conexaoB">{t('novaAnalise.connectionB')}</Label>
                <Input
                  id="conexaoB"
                  value={dadosTecnicos.conexaoB}
                  onChange={(e) => setDadosTecnicos({ ...dadosTecnicos, conexaoB: e.target.value })}
                  placeholder={companyUiText("Ex: 1/2 NPT")}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Dados da Peritagem */}
        <Card>
          <CardHeader>
            <CardTitle>{t('novaAnalise.expertiseData')}</CardTitle>
            <CardDescription>
              {t('novaAnalise.expertiseInfo')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="problemas">{t('novaAnalise.identifiedProblems')}</Label>
              <Textarea
                id="problemas"
                value={formData.problemas}
                onChange={(e) => setFormData({ ...formData, problemas: e.target.value })}
                placeholder={t('novaAnalise.identifiedProblemsPlaceholder')}
                rows={4}
              />
            </div>

            <div>
              <Label htmlFor="motivoFalha"><CompanyText text={"Motivo da Falha / Diagnóstico"} /></Label>
              <Textarea
                id="motivoFalha"
                value={formData.motivoFalha}
                onChange={(e) => setFormData({ ...formData, motivoFalha: e.target.value })}
                placeholder={companyUiText("Descreva a causa raiz da falha do equipamento...")}
                rows={3}
              />
            </div>

            <div>
              <Label htmlFor="observacoes">{t('novaAnalise.additionalObservations')}</Label>
              <Textarea
                id="observacoes"
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                placeholder={t('novaAnalise.additionalObservationsPlaceholder')}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* Fotos da Peritagem - igual ao NovaAnalise */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              📸 {t('novaAnalise.expertisePhotos')}
            </CardTitle>
            <CardDescription>
              {t('novaAnalise.expertisePhotosDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }, (_, index) => (
                <Card key={index}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">{t('novaAnalise.photo')} {index + 1}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {previewsAnalise[index] ? (
                      <div className="relative">
                        <img 
                          src={previewsAnalise[index]} 
                          alt={companyUiFormat("Foto análise {{0}}", [index + 1])}
                          className="w-full h-32 object-cover rounded-lg border"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const newPreviews = [...previewsAnalise];
                            newPreviews[index] = '';
                            setPreviewsAnalise(newPreviews);
                            
                            const newFotos = [...fotosAnalise];
                            newFotos[index] = undefined as any;
                            setFotosAnalise(newFotos);
                          }}
                          className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-destructive/80"
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-4 text-center hover:border-primary transition-colors cursor-pointer">
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          id={`foto-analise-${index}`}
                          onChange={handleFotoAnaliseChange(index)}
                        />
                        <label htmlFor={`foto-analise-${index}`} className="cursor-pointer flex flex-col items-center gap-2">
                          <Upload className="h-6 w-6 text-muted-foreground" />
                          <p className="text-xs text-muted-foreground">{t('novaAnalise.upload')}</p>
                        </label>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Serviços - igual ao NovaAnalise */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              ⚙️ {t('novaAnalise.services')}
            </CardTitle>
            <CardDescription>
              {t('novaAnalise.selectServices')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="desmontagem"
                  checked={servicosPreDeterminados.desmontagem}
                  onCheckedChange={(checked) => 
                    setServicosPreDeterminados({...servicosPreDeterminados, desmontagem: checked as boolean})
                  }
                />
                <Label htmlFor="desmontagem">{t('novaAnalise.disassemblyAssembly')}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="limpeza"
                  checked={servicosPreDeterminados.limpeza}
                  onCheckedChange={(checked) => 
                    setServicosPreDeterminados({...servicosPreDeterminados, limpeza: checked as boolean})
                  }
                />
                <Label htmlFor="limpeza">{t('novaAnalise.equipmentCleaning')}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="teste"
                  checked={servicosPreDeterminados.teste}
                  onCheckedChange={(checked) => 
                    setServicosPreDeterminados({...servicosPreDeterminados, teste: checked as boolean})
                  }
                />
                <Label htmlFor="teste">{t('novaAnalise.performanceTest')}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="pintura"
                  checked={servicosPreDeterminados.pintura}
                  onCheckedChange={(checked) => 
                    setServicosPreDeterminados({...servicosPreDeterminados, pintura: checked as boolean})
                  }
                />
                <Label htmlFor="pintura">{t('novaAnalise.equipmentPainting')}</Label>
              </div>
              <div className="flex items-center space-x-2 md:col-span-2">
                <Checkbox 
                  id="recondicionamento"
                  checked={servicosPreDeterminados.recondicionamento}
                  onCheckedChange={(checked) => 
                    setServicosPreDeterminados({...servicosPreDeterminados, recondicionamento: checked as boolean})
                  }
                />
                <Label htmlFor="recondicionamento">{t('novaAnalise.threadReconditioning')}</Label>
              </div>
            </div>
            
            {/* Serviços Adicionais */}
            <div>
              <Label htmlFor="servicosPersonalizados">{t('novaAnalise.additionalServices')}</Label>
              <div className="space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-end p-3 bg-background rounded-lg border">
                  <div>
                    <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                    <QuantityInput
                      value={novoServicoAdicional.quantidade}
                      onChange={(value) => setNovoServicoAdicional({
                        ...novoServicoAdicional,
                        quantidade: value
                      })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                    <Input
                      className="w-24"
                      value={novoServicoAdicional.codigo}
                      onChange={(e) => setNovoServicoAdicional({
                        ...novoServicoAdicional,
                        codigo: e.target.value
                      })}
                      placeholder={companyUiText("Código")}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                    <Input
                      value={novoServicoAdicional.nome}
                      onChange={(e) => setNovoServicoAdicional({
                        ...novoServicoAdicional,
                        nome: e.target.value
                      })}
                      placeholder={companyUiText("Descreva o serviço...")}
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      if (novoServicoAdicional.nome.trim()) {
                        setServicosAdicionais([...servicosAdicionais, { ...novoServicoAdicional }]);
                        setNovoServicoAdicional({ quantidade: 1, nome: "", codigo: "" });
                      }
                    }}
                    disabled={!novoServicoAdicional.nome.trim()}
                  >
                    
                    <CompanyText text={"Adicionar"} />
                  </Button>
                </div>

                {servicosAdicionais.length > 0 && (
                  <div className="space-y-2">
                    {servicosAdicionais.map((servico, index) => (
                      <div key={index} className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-muted/30 rounded-lg border">
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                          <QuantityInput
                            value={servico.quantidade}
                            onChange={(value) => {
                              const updated = [...servicosAdicionais];
                              updated[index].quantidade = value;
                              setServicosAdicionais(updated);
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                          <Input
                            className="w-24 h-8"
                            value={servico.codigo || ""}
                            onChange={(e) => {
                              const updated = [...servicosAdicionais];
                              updated[index].codigo = e.target.value;
                              setServicosAdicionais(updated);
                            }}
                            placeholder={companyUiText("Código")}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                          <Input
                            className="h-8"
                            value={servico.nome}
                            onChange={(e) => {
                              const updated = [...servicosAdicionais];
                              updated[index].nome = e.target.value;
                              setServicosAdicionais(updated);
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setServicosAdicionais(servicosAdicionais.filter((_, i) => i !== index));
                          }}
                        >
                          
                          <CompanyText text={"Remover"} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Lista de Serviços Selecionados */}
            {(servicosPreDeterminados.desmontagem || 
              servicosPreDeterminados.limpeza || 
              servicosPreDeterminados.teste || 
              servicosPreDeterminados.pintura || 
              servicosPreDeterminados.recondicionamento) && (
              <div className="mt-6 p-4 bg-muted/30 rounded-lg border">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  
                  <CompanyText text={"✅ Serviços Selecionados"} />
                </h4>
                <div className="space-y-3">
                  {servicosPreDeterminados.desmontagem && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={servicosQuantidades.desmontagem}
                          onChange={(value) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            desmontagem: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(servicosQuantidades as any).desmontagem_codigo || ""}
                          onChange={(e) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            desmontagem_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                        <Input
                          value={servicosNomes.desmontagem}
                          onChange={(e) => setServicosNomes({
                            ...servicosNomes, 
                            desmontagem: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setServicosPreDeterminados({...servicosPreDeterminados, desmontagem: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {servicosPreDeterminados.limpeza && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={servicosQuantidades.limpeza}
                          onChange={(value) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            limpeza: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(servicosQuantidades as any).limpeza_codigo || ""}
                          onChange={(e) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            limpeza_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                        <Input
                          value={servicosNomes.limpeza}
                          onChange={(e) => setServicosNomes({
                            ...servicosNomes, 
                            limpeza: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setServicosPreDeterminados({...servicosPreDeterminados, limpeza: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {servicosPreDeterminados.teste && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={servicosQuantidades.teste}
                          onChange={(value) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            teste: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(servicosQuantidades as any).teste_codigo || ""}
                          onChange={(e) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            teste_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                        <Input
                          value={servicosNomes.teste}
                          onChange={(e) => setServicosNomes({
                            ...servicosNomes, 
                            teste: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setServicosPreDeterminados({...servicosPreDeterminados, teste: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {servicosPreDeterminados.pintura && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={servicosQuantidades.pintura}
                          onChange={(value) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            pintura: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(servicosQuantidades as any).pintura_codigo || ""}
                          onChange={(e) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            pintura_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                        <Input
                          value={servicosNomes.pintura}
                          onChange={(e) => setServicosNomes({
                            ...servicosNomes, 
                            pintura: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setServicosPreDeterminados({...servicosPreDeterminados, pintura: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {servicosPreDeterminados.recondicionamento && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={servicosQuantidades.recondicionamento}
                          onChange={(value) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            recondicionamento: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(servicosQuantidades as any).recondicionamento_codigo || ""}
                          onChange={(e) => setServicosQuantidades({
                            ...servicosQuantidades, 
                            recondicionamento_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome do Serviço"} /></Label>
                        <Input
                          value={servicosNomes.recondicionamento}
                          onChange={(e) => setServicosNomes({
                            ...servicosNomes, 
                            recondicionamento: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setServicosPreDeterminados({...servicosPreDeterminados, recondicionamento: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Usinagem - igual ao NovaAnalise */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              🔩 {t('novaAnalise.machining')}
            </CardTitle>
            <CardDescription>
              {t('novaAnalise.selectMachining')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="usinagemHaste"
                  checked={usinagem.usinagemHaste}
                  onCheckedChange={(checked) => 
                    setUsinagem({...usinagem, usinagemHaste: checked as boolean})
                  }
                />
                <Label htmlFor="usinagemHaste">{t('novaAnalise.rodMachining')}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="usinagemTampaGuia"
                  checked={usinagem.usinagemTampaGuia}
                  onCheckedChange={(checked) => 
                    setUsinagem({...usinagem, usinagemTampaGuia: checked as boolean})
                  }
                />
                <Label htmlFor="usinagemTampaGuia">{t('novaAnalise.guideCapMachining')}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="usinagemEmbolo"
                  checked={usinagem.usinagemEmbolo}
                  onCheckedChange={(checked) => 
                    setUsinagem({...usinagem, usinagemEmbolo: checked as boolean})
                  }
                />
                <Label htmlFor="usinagemEmbolo">{t('novaAnalise.pistonMachining')}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="usinagemCabecoteDianteiro"
                  checked={usinagem.usinagemCabecoteDianteiro}
                  onCheckedChange={(checked) => 
                    setUsinagem({...usinagem, usinagemCabecoteDianteiro: checked as boolean})
                  }
                />
                <Label htmlFor="usinagemCabecoteDianteiro">{t('novaAnalise.frontHeadMachining')}</Label>
              </div>
              <div className="flex items-center space-x-2 md:col-span-2">
                <Checkbox 
                  id="usinagemCabecoteTraseiro"
                  checked={usinagem.usinagemCabecoteTraseiro}
                  onCheckedChange={(checked) => 
                    setUsinagem({...usinagem, usinagemCabecoteTraseiro: checked as boolean})
                  }
                />
                <Label htmlFor="usinagemCabecoteTraseiro">{t('novaAnalise.rearHeadMachining')}</Label>
              </div>
            </div>
            
            {/* Usinagem Adicional */}
            <div>
              <Label>{t('novaAnalise.additionalMachining')}</Label>
              <div className="space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-end p-3 bg-background rounded-lg border">
                  <div>
                    <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                    <QuantityInput
                      value={novaUsinagemAdicional.quantidade}
                      onChange={(value) => setNovaUsinagemAdicional({
                        ...novaUsinagemAdicional,
                        quantidade: value
                      })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                    <Input
                      className="w-24"
                      value={novaUsinagemAdicional.codigo}
                      onChange={(e) => setNovaUsinagemAdicional({
                        ...novaUsinagemAdicional,
                        codigo: e.target.value
                      })}
                      placeholder={companyUiText("Código")}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                    <Input
                      value={novaUsinagemAdicional.nome}
                      onChange={(e) => setNovaUsinagemAdicional({
                        ...novaUsinagemAdicional,
                        nome: e.target.value
                      })}
                      placeholder={companyUiText("Descreva a usinagem...")}
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      if (novaUsinagemAdicional.nome.trim()) {
                        setUsinagemAdicional([...usinagemAdicional, { ...novaUsinagemAdicional }]);
                        setNovaUsinagemAdicional({ quantidade: 1, nome: "", codigo: "" });
                      }
                    }}
                    disabled={!novaUsinagemAdicional.nome.trim()}
                  >
                    
                    <CompanyText text={"Adicionar"} />
                  </Button>
                </div>

                {usinagemAdicional.length > 0 && (
                  <div className="space-y-2">
                    {usinagemAdicional.map((item, index) => (
                      <div key={index} className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-muted/30 rounded-lg border">
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                          <QuantityInput
                            value={item.quantidade}
                            onChange={(value) => {
                              const updated = [...usinagemAdicional];
                              updated[index].quantidade = value;
                              setUsinagemAdicional(updated);
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                          <Input
                            className="w-24 h-8"
                            value={item.codigo || ""}
                            onChange={(e) => {
                              const updated = [...usinagemAdicional];
                              updated[index].codigo = e.target.value;
                              setUsinagemAdicional(updated);
                            }}
                            placeholder={companyUiText("Código")}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                          <Input
                            className="h-8"
                            value={item.nome}
                            onChange={(e) => {
                              const updated = [...usinagemAdicional];
                              updated[index].nome = e.target.value;
                              setUsinagemAdicional(updated);
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setUsinagemAdicional(usinagemAdicional.filter((_, i) => i !== index));
                          }}
                        >
                          
                          <CompanyText text={"Remover"} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Lista de Usinagens Selecionadas */}
            {(usinagem.usinagemHaste || 
              usinagem.usinagemTampaGuia || 
              usinagem.usinagemEmbolo || 
              usinagem.usinagemCabecoteDianteiro || 
              usinagem.usinagemCabecoteTraseiro) && (
              <div className="mt-6 p-4 bg-muted/30 rounded-lg border">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  
                  <CompanyText text={"✅ Usinagens Selecionadas"} />
                </h4>
                <div className="space-y-3">
                  {usinagem.usinagemHaste && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={usinagemQuantidades.usinagemHaste}
                          onChange={(value) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemHaste: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(usinagemQuantidades as any).usinagemHaste_codigo || ""}
                          onChange={(e) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemHaste_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                        <Input
                          value={usinagemNomes.usinagemHaste}
                          onChange={(e) => setUsinagemNomes({
                            ...usinagemNomes, 
                            usinagemHaste: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setUsinagem({...usinagem, usinagemHaste: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {usinagem.usinagemTampaGuia && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={usinagemQuantidades.usinagemTampaGuia}
                          onChange={(value) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemTampaGuia: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(usinagemQuantidades as any).usinagemTampaGuia_codigo || ""}
                          onChange={(e) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemTampaGuia_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                        <Input
                          value={usinagemNomes.usinagemTampaGuia}
                          onChange={(e) => setUsinagemNomes({
                            ...usinagemNomes, 
                            usinagemTampaGuia: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setUsinagem({...usinagem, usinagemTampaGuia: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {usinagem.usinagemEmbolo && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={usinagemQuantidades.usinagemEmbolo}
                          onChange={(value) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemEmbolo: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(usinagemQuantidades as any).usinagemEmbolo_codigo || ""}
                          onChange={(e) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemEmbolo_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                        <Input
                          value={usinagemNomes.usinagemEmbolo}
                          onChange={(e) => setUsinagemNomes({
                            ...usinagemNomes, 
                            usinagemEmbolo: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setUsinagem({...usinagem, usinagemEmbolo: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {usinagem.usinagemCabecoteDianteiro && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={usinagemQuantidades.usinagemCabecoteDianteiro}
                          onChange={(value) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemCabecoteDianteiro: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(usinagemQuantidades as any).usinagemCabecoteDianteiro_codigo || ""}
                          onChange={(e) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemCabecoteDianteiro_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                        <Input
                          value={usinagemNomes.usinagemCabecoteDianteiro}
                          onChange={(e) => setUsinagemNomes({
                            ...usinagemNomes, 
                            usinagemCabecoteDianteiro: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setUsinagem({...usinagem, usinagemCabecoteDianteiro: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {usinagem.usinagemCabecoteTraseiro && (
                    <div className="grid grid-cols-1 md:grid-cols-[auto_auto_1fr_auto] gap-2 items-center p-3 bg-background rounded-lg border">
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                        <QuantityInput
                          value={usinagemQuantidades.usinagemCabecoteTraseiro}
                          onChange={(value) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemCabecoteTraseiro: value
                          })}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Código"} /></Label>
                        <Input
                          placeholder={companyUiText("Código")}
                          className="w-24 h-8"
                          value={(usinagemQuantidades as any).usinagemCabecoteTraseiro_codigo || ""}
                          onChange={(e) => setUsinagemQuantidades({
                            ...usinagemQuantidades, 
                            usinagemCabecoteTraseiro_codigo: e.target.value
                          } as any)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Usinagem"} /></Label>
                        <Input
                          value={usinagemNomes.usinagemCabecoteTraseiro}
                          onChange={(e) => setUsinagemNomes({
                            ...usinagemNomes, 
                            usinagemCabecoteTraseiro: e.target.value
                          })}
                          className="h-8"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setUsinagem({...usinagem, usinagemCabecoteTraseiro: false})}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Peças Utilizadas - igual ao NovaAnalise */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              
              <CompanyText text={"🔧 Peças Utilizadas"} />
            </CardTitle>
            <CardDescription>
              
              <CompanyText text={"Adicione as peças necessárias para o reparo"} />
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 items-end">
                <div>
                  <Label><CompanyText text={"Quantidade"} /></Label>
                  <QuantityInput
                    value={novaPecaAdicional.quantidade}
                    onChange={(value) => setNovaPecaAdicional({
                      ...novaPecaAdicional,
                      quantidade: value
                    })}
                  />
                </div>
                
                <div>
                  <Label><CompanyText text={"Nome da Peça"} /></Label>
                  <Input
                    placeholder={companyUiText("Descreva a peça...")}
                    value={novaPecaAdicional.peca}
                    onChange={(e) => setNovaPecaAdicional({
                      ...novaPecaAdicional,
                      peca: e.target.value
                    })}
                  />
                </div>
                
                <div className="flex items-end">
                  <Button
                    type="button"
                    className="bg-primary hover:bg-primary-hover text-primary-foreground"
                    onClick={() => {
                      if (novaPecaAdicional.peca && novaPecaAdicional.quantidade) {
                        setPecasUtilizadas([...pecasUtilizadas, { 
                          quantidade: novaPecaAdicional.quantidade,
                          peca: novaPecaAdicional.peca
                        }]);
                        setNovaPecaAdicional({
                          quantidade: 1,
                          peca: ""
                        });
                      }
                    }}
                  >
                    
                    <CompanyText text={"Adicionar Peça"} />
                  </Button>
                </div>
              </div>

              {/* Lista de Peças Adicionadas */}
              {pecasUtilizadas.length > 0 && (
                <div className="mt-6 p-4 bg-muted/30 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    
                    <CompanyText text={"✅ Peças Adicionadas"} />
                  </h4>
                  <div className="space-y-3">
                    {pecasUtilizadas.map((peca, index) => (
                      <div key={index} className="grid grid-cols-[auto_1fr_auto] gap-4 items-center p-3 bg-background rounded-lg border">
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Quantidade"} /></Label>
                          <QuantityInput
                            value={peca.quantidade}
                            onChange={(value) => {
                              const newPecas = [...pecasUtilizadas];
                              newPecas[index].quantidade = value;
                              setPecasUtilizadas(newPecas);
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground"><CompanyText text={"Nome da Peça"} /></Label>
                          <Input
                            className="h-8"
                            value={peca.peca}
                            onChange={(e) => {
                              const newPecas = [...pecasUtilizadas];
                              newPecas[index].peca = e.target.value;
                              setPecasUtilizadas(newPecas);
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10 mt-4"
                          onClick={() => {
                            setPecasUtilizadas(pecasUtilizadas.filter((_, i) => i !== index));
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Documentos Técnicos */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              
              <CompanyText text={"Documentos Técnicos"} />
            </CardTitle>
            <CardDescription><CompanyText text={"Adicione documentos como PDFs, planilhas Excel, desenhos técnicos, cálculos, etc."} /></CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <Input
                type="file"
                accept=".pdf,.xls,.xlsx,.doc,.docx,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                multiple
                onChange={handleDocumentoUpload}
                className="hidden"
                id="documento-upload"
              />
              <Label
                htmlFor="documento-upload"
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md cursor-pointer hover:bg-primary-hover transition-colors"
              >
                <Upload className="h-4 w-4" />
                
                <CompanyText text={"Adicionar Documentos"} />
              </Label>
              <span className="text-sm text-muted-foreground">
                {documentos.length} {documentos.length === 1 ? companyUiText("documento adicionado") : companyUiText("documentos adicionados")}
              </span>
            </div>

            {documentos.length > 0 && (
              <div className="space-y-2">
                {documentos.map((documento, index) => (
                  <div key={index} className="flex items-center gap-3 p-3 bg-muted rounded-lg group hover:bg-muted/80 transition-colors">
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{documento.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {(documento.file.size / 1024).toFixed(2)} KB
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDocumentos(documentos.filter((_, i) => i !== index))}
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      {supplierRequest.dialog}
      {followUpNovo && empresaAtual?.id && (
        <FollowUpActivationDialog open empresaId={empresaAtual.id} ordemId={followUpNovo.id} numeroOrdem={followUpNovo.numero}
          clienteNome={followUpNovo.cliente} onDone={() => { setFollowUpNovo(null); navigate('/analise'); }} />
      )}
    </AppLayout>
  );
};

export default NovaOrdemDireta;
