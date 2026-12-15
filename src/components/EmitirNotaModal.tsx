import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useState, useMemo, useEffect } from "react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Upload, Copy, FileText, Calendar as CalendarIcon, User, FileImage, X, AlertCircle, DollarSign, Check, Download, Mail, Plus, Send } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useCategoriasFinanceiras } from "@/hooks/use-categorias-financeiras";
import { useContasBancarias } from "@/hooks/use-contas-bancarias";
import { Checkbox } from "@/components/ui/checkbox";
import { gerarDatasParcelamento } from "@/lib/lancamento-utils";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { useClientes } from "@/hooks/use-clientes";
import { enviarWebhook } from "@/lib/webhook-utils";

interface EmitirNotaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orcamento: any;
  onConfirm: () => void;
}

export default function EmitirNotaModal({
  open,
  onOpenChange,
  orcamento,
  onConfirm
}: EmitirNotaModalProps) {
  const { getCategoriasForSelect, categorias } = useCategoriasFinanceiras();
  const { getContasForSelect } = useContasBancarias();
  const { empresaAtual } = useEmpresa();
  const { clientes, adicionarEmail } = useClientes();
  const [etapa, setEtapa] = useState<'dados' | 'nota_fiscal' | 'contas_receber'>('dados');
  const [numeroNF, setNumeroNF] = useState('');
  const [anexoNota, setAnexoNota] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  
  // Estados para o formulário de lançamento (igual ao DFC)
  const [prazoDias, setPrazoDias] = useState(30);
  const [parcelado, setParcelado] = useState(false);
  const [numeroParcelas, setNumeroParcelas] = useState(1);
  const [frequenciaParcelas, setFrequenciaParcelas] = useState<'mensal' | 'quinzenal'>('mensal');
  const [datasCustomizadas, setDatasCustomizadas] = useState<Date[]>([]);
  const [lancamentoForm, setLancamentoForm] = useState({
    tipo: 'entrada' as const,
    valor: '',
    descricao: '',
    categoria: '',
    conta: '',
    fornecedor: '',
    paga: false,
    dataEmissao: new Date(),
    dataEsperada: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  });

  // Estados para envio por email
  const [mostrarEmailSection, setMostrarEmailSection] = useState(false);
  const [emailsSelecionados, setEmailsSelecionados] = useState<string[]>([]);
  const [novoEmail, setNovoEmail] = useState('');
  const [enviandoEmail, setEnviandoEmail] = useState(false);
  const [urlAnexoUpload, setUrlAnexoUpload] = useState<string | null>(null);

  // Buscar cliente e seus emails
  const clienteEncontrado = useMemo(() => {
    if (!orcamento?.cliente_nome) return null;
    return clientes.find(c => c.nome === orcamento.cliente_nome) || null;
  }, [clientes, orcamento?.cliente_nome]);

  const emailsDisponiveis = useMemo(() => {
    if (!clienteEncontrado) return [];
    const emails: string[] = [];
    if (clienteEncontrado.email) emails.push(clienteEncontrado.email);
    if (clienteEncontrado.emails_adicionais) {
      emails.push(...(clienteEncontrado.emails_adicionais as string[]));
    }
    return [...new Set(emails)];
  }, [clienteEncontrado]);

  useEffect(() => {
    if (!open) {
      setMostrarEmailSection(false);
      setEmailsSelecionados([]);
      setNovoEmail('');
      setUrlAnexoUpload(null);
    }
  }, [open]);

  const handleToggleEmail = (email: string) => {
    setEmailsSelecionados(prev =>
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const handleAdicionarEmail = async () => {
    const emailTrimmed = novoEmail.trim().toLowerCase();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      toast({ title: companyUiText("Email inválido"), description: companyUiText("Informe um email válido"), variant: "destructive" });
      return;
    }
    if (emailsDisponiveis.includes(emailTrimmed)) {
      toast({ title: companyUiText("Email já cadastrado"), description: companyUiText("Este email já está na lista"), variant: "destructive" });
      return;
    }
    if (clienteEncontrado) {
      try {
        await adicionarEmail(clienteEncontrado.id, emailTrimmed);
        setEmailsSelecionados(prev => [...prev, emailTrimmed]);
        setNovoEmail('');
      } catch {
        // toast already shown by hook
      }
    }
  };

  const handleEnviarPorEmail = async () => {
    if (emailsSelecionados.length === 0) {
      toast({ title: companyUiText("Selecione emails"), description: companyUiText("Selecione pelo menos um email destinatário"), variant: "destructive" });
      return;
    }
    setEnviandoEmail(true);
    try {
      const WEBHOOK_URL_EMAIL_NF = 'https://primary-production-dc42.up.railway.app/webhook-test/63fc063c-8cd3-4cef-8a5a-efec4c7821a0';
      
      // Upload do PDF se ainda não foi feito
      let pdfUrl = urlAnexoUpload || orcamento?.pdf_nota_fiscal || '';
      if (!pdfUrl && anexoNota) {
        const uploadedUrl = await uploadAnexo();
        if (uploadedUrl) {
          pdfUrl = uploadedUrl;
          setUrlAnexoUpload(uploadedUrl);
        }
      }

      // Dias de faturamento vem do prazo_pagamento definido na aprovação do orçamento
      const diasFaturamento = orcamento?.prazo_pagamento || 0;

      const payload = {
        tipo: 'envio_nota_fiscal',
        emails_destinatarios: emailsSelecionados,
        numero_nf: numeroNF,
        tipo_nota: 'faturamento',
        numero_orcamento: orcamento?.numero || '',
        numero_pedido: dadosAprovacao.numeroPedido,
        dias_faturamento: diasFaturamento,
        nota_entrada: orcamento?.numero_nota_entrada || '',
        cliente_nome: orcamento?.cliente_nome || '',
        valor: orcamento?.valor || 0,
        pdf_nota_fiscal_url: pdfUrl,
        equipamento: orcamento?.equipamento || '',
        tipo_ordem: tipoOrdemNome,
        empresa_id: empresaAtual?.id || ''
      };

      const response = await fetch(WEBHOOK_URL_EMAIL_NF, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const sucesso = response.ok;
      if (sucesso) {
        toast({ title: companyUiText("Email enviado!"), description: companyUiFormat("Nota fiscal enviada para {{0}} destinatário(s)", [emailsSelecionados.length]) });
        setMostrarEmailSection(false);
      } else {
        toast({ title: companyUiText("Erro"), description: companyUiText("Falha ao enviar webhook de email"), variant: "destructive" });
      }
    } catch {
      toast({ title: companyUiText("Erro"), description: companyUiText("Erro ao enviar email"), variant: "destructive" });
    } finally {
      setEnviandoEmail(false);
    }
  };

  const handlePrazoDiasChange = (dias: string) => {
    const diasNum = parseInt(dias) || 0;
    setPrazoDias(diasNum);
    
    // Calcular nova data esperada
    const dataBase = lancamentoForm.dataEmissao;
    const novaDataEsperada = new Date(dataBase);
    novaDataEsperada.setDate(novaDataEsperada.getDate() + diasNum);
    setLancamentoForm(prev => ({ ...prev, dataEsperada: novaDataEsperada }));
  };

  // Extrair dados da aprovação
  const extrairDadosAprovacao = (descricao: string) => {
    console.log('Descrição completa:', descricao);
    const numeroPedidoMatch = descricao?.match(/[-\s]*Número do Pedido:\s*([^\n]+)/);
    const prazoPagamentoMatch = descricao?.match(/[-\s]*Prazo de Pagamento:\s*([^\n]+)/);
    const anexoMatch = descricao?.match(/[-\s]*Anexo do Pedido:\s*([^\n]+)/);
    
    console.log('Anexo extraído:', anexoMatch?.[1]?.trim());
    
    return {
      numeroPedido: numeroPedidoMatch?.[1]?.trim() || 'N/A',
      prazoPagamento: prazoPagamentoMatch?.[1]?.trim() || 'A definir',
      anexoUrl: anexoMatch?.[1]?.trim() || null
    };
  };

  const dadosAprovacao = orcamento ? extrairDadosAprovacao(orcamento.descricao || '') : { numeroPedido: 'N/A', prazoPagamento: 'A definir', anexoUrl: null };
  
  // Extrair tipo de ordem das observações - suporta UUID ou texto legado
  const tipoOrdemRaw = orcamento?.observacoes?.match(/Tipo:\s*([^|]+)/i)?.[1]?.trim() || '';
  const tipoOrdemNome = useMemo(() => {
    if (!tipoOrdemRaw) return 'Não especificado';
    // Tentar encontrar por ID (UUID)
    const porId = categorias.find(cat => cat.id === tipoOrdemRaw);
    if (porId) return `${porId.codigo} - ${porId.nome}`;
    // Tentar encontrar por código ou nome (texto legado como "reforma", "manutencao")
    const porNome = categorias.find(cat => 
      cat.nome.toLowerCase().includes(tipoOrdemRaw.toLowerCase()) ||
      cat.codigo.toLowerCase().includes(tipoOrdemRaw.toLowerCase())
    );
    if (porNome) return `${porNome.codigo} - ${porNome.nome}`;
    // Retornar o texto raw capitalizado
    return tipoOrdemRaw.charAt(0).toUpperCase() + tipoOrdemRaw.slice(1);
  }, [tipoOrdemRaw, categorias]);
  
  console.log('URL do anexo final:', dadosAprovacao.anexoUrl);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.type !== 'application/pdf') {
        toast({
          title: companyUiText("Formato inválido"),
          description: companyUiText("Por favor, selecione apenas arquivos PDF"),
          variant: "destructive"
        });
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        // 10MB
        toast({
          title: companyUiText("Arquivo muito grande"),
          description: companyUiText("O arquivo deve ter no máximo 10MB"),
          variant: "destructive"
        });
        return;
      }
      setAnexoNota(file);
    }
  };

  const uploadAnexo = async (): Promise<string | null> => {
    if (!anexoNota || !orcamento) return null;
    try {
      const fileExt = anexoNota.name.split('.').pop();
      const fileName = `nota-fiscal-${orcamento.numero}-${Date.now()}.${fileExt}`;
      const filePath = `notas-fiscais/${fileName}`;
      const {
        error: uploadError
      } = await supabase.storage.from('documentos').upload(filePath, anexoNota);
      if (uploadError) {
        console.error('Erro no upload:', uploadError);
        throw uploadError;
      }
      const {
        data: {
          publicUrl
        }
      } = supabase.storage.from('documentos').getPublicUrl(filePath);
      return publicUrl;
    } catch (error) {
      console.error('Erro ao fazer upload:', error);
      throw error;
    }
  };

  const copiarParaAreaTransferencia = async () => {
    const texto = `I - NF referente ao orçamento ${orcamento.numero}.
II - NF referente ao pedido ${dadosAprovacao.numeroPedido}.
III - Faturamento ${dadosAprovacao.prazoPagamento}.`;
    try {
      await navigator.clipboard.writeText(texto);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({
        title: companyUiText("Copiado!"),
        description: companyUiText("Texto copiado para área de transferência")
      });
    } catch (error) {
      console.error('Erro ao copiar:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro ao copiar para área de transferência"),
        variant: "destructive"
      });
    }
  };

  const handleVisualizarPedido = async () => {
    if (dadosAprovacao.anexoUrl) {
      try {
        // Tentar fazer download direto do arquivo
        const response = await fetch(dadosAprovacao.anexoUrl);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pedido-${orcamento.numero}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        
        toast({
          title: companyUiText("Download iniciado"),
          description: companyUiText("O PDF do pedido está sendo baixado")
        });
      } catch (error) {
        console.error('Erro ao baixar PDF:', error);
        // Fallback: tentar abrir em nova aba
        window.open(dadosAprovacao.anexoUrl, '_blank');
      }
    }
  };

  const handleConfirmarDados = () => {
    setEtapa('nota_fiscal');
  };

  const handleConfirmarNotaFiscal = () => {
    // Validar campos obrigatórios
    if (!numeroNF.trim()) {
      toast({
        title: companyUiText("Número da NF obrigatório"),
        description: companyUiText("Por favor, informe o número da nota fiscal"),
        variant: "destructive"
      });
      return;
    }

    if (!anexoNota) {
      toast({
        title: companyUiText("Arquivo obrigatório"),
        description: companyUiText("Por favor, anexe o PDF da nota fiscal"),
        variant: "destructive"
      });
      return;
    }

    // Extrair categoria do tipo de ordem nas observações
    const tipoOrdemValue = orcamento.observacoes?.match(/Tipo:\s*([^|]+)/i)?.[1]?.trim() || '';
    // Tentar encontrar por ID direto, senão por nome
    const categoriaEncontrada = categorias.find(cat => cat.id === tipoOrdemValue) || 
      categorias.find(cat => cat.nome.toLowerCase().includes(tipoOrdemValue.toLowerCase()));
    const categoriaId = categoriaEncontrada?.id || '';

    // Pré-preencher formulário com dados do orçamento
    const novaDataEsperada = new Date(Date.now() + prazoDias * 24 * 60 * 60 * 1000);
    setLancamentoForm({
      tipo: 'entrada',
      valor: orcamento.valor?.toString() || '',
      descricao: `NF ${numeroNF} - Orçamento ${orcamento.numero} - Pedido ${dadosAprovacao.numeroPedido}`,
      categoria: categoriaId,
      conta: '',
      fornecedor: orcamento.cliente_nome,
      paga: false,
      dataEmissao: new Date(),
      dataEsperada: novaDataEsperada
    });
    setEtapa('contas_receber');
  };

  const handleFechar = () => {
    setEtapa('dados');
    setNumeroNF('');
    setAnexoNota(null);
    setPrazoDias(30);
    setParcelado(false);
    setNumeroParcelas(1);
    setFrequenciaParcelas('mensal');
    setDatasCustomizadas([]);
    setLancamentoForm({
      tipo: 'entrada',
      valor: '',
      descricao: '',
      categoria: '',
      conta: '',
      fornecedor: '',
      paga: false,
      dataEmissao: new Date(),
      dataEsperada: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });
    onOpenChange(false);
  };

  const handleFinalizarLancamento = async () => {
    // Validar campos obrigatórios
    if (!lancamentoForm.valor || !lancamentoForm.descricao || !lancamentoForm.categoria) {
      toast({
        title: companyUiText("Campos obrigatórios"),
        description: companyUiText("Preencha todos os campos obrigatórios"),
        variant: "destructive"
      });
      return;
    }

    if (parcelado && numeroParcelas < 2) {
      toast({
        title: companyUiText("Número de parcelas inválido"),
        description: companyUiText("Para faturamento parcelado, informe pelo menos 2 parcelas"),
        variant: "destructive"
      });
      return;
    }

    setUploading(true);
    try {
      // 1. Upload do PDF
      const urlAnexo = await uploadAnexo();

      const valorTotal = parseFloat(lancamentoForm.valor);
      
      if (parcelado) {
        // Faturamento parcelado
        const valorParcela = valorTotal / numeroParcelas;
        
        // Usar datas customizadas ou gerar novas
        const datasParaUsar = datasCustomizadas.length === numeroParcelas 
          ? datasCustomizadas 
          : gerarDatasParcelamento(
              lancamentoForm.dataEsperada,
              numeroParcelas,
              frequenciaParcelas
            );

        // Criar lançamentos e contas a receber para cada parcela
        for (let i = 0; i < numeroParcelas; i++) {
          const dataVencimento = datasParaUsar[i];
          const descricaoParcela = `${lancamentoForm.descricao} - Parcela ${i + 1}/${numeroParcelas}`;

          // Criar lançamento financeiro para a parcela
          const { error: lancamentoError } = await supabase
            .from('lancamentos_financeiros')
            .insert({
              tipo: lancamentoForm.tipo,
              descricao: descricaoParcela,
              categoria_id: lancamentoForm.categoria,
              valor: valorParcela,
              conta_bancaria: lancamentoForm.conta,
              data_emissao: lancamentoForm.dataEmissao.toISOString(),
              data_esperada: dataVencimento.toISOString(),
              data_realizada: null,
              pago: false,
              fornecedor_cliente: lancamentoForm.fornecedor,
              parcela_numero: i + 1,
              empresa_id: empresaAtual?.id || null
            });

          if (lancamentoError) {
            console.error('Erro ao criar lançamento financeiro:', lancamentoError);
            throw lancamentoError;
          }

          // Criar conta a receber para a parcela
          const { error: contaReceberError } = await supabase
            .from('contas_receber')
            .insert({
              orcamento_id: orcamento.id,
              numero_nf: `${numeroNF} - ${i + 1}/${numeroParcelas}`,
              cliente_nome: orcamento.cliente_nome,
              valor: valorParcela,
              data_emissao: lancamentoForm.dataEmissao.toISOString(),
              data_vencimento: dataVencimento.toISOString().split('T')[0],
              forma_pagamento: lancamentoForm.conta.includes('corrente') ? 'transferencia' : 'boleto',
              observacoes: descricaoParcela,
              status: 'pendente',
              empresa_id: empresaAtual?.id || null
            });

          if (contaReceberError) {
            console.error('Erro ao criar conta a receber:', contaReceberError);
            throw contaReceberError;
          }
        }

        toast({
          title: companyUiText("Nota fiscal emitida!"),
          description: companyUiFormat("Nota fiscal {{0}} emitida com {{1}} parcelas", [numeroNF, numeroParcelas])
        });
      } else {
        // Faturamento à vista (fluxo original)
        // 2. Criar lançamento financeiro
        const { error: lancamentoError } = await supabase
          .from('lancamentos_financeiros')
          .insert({
            tipo: lancamentoForm.tipo,
            descricao: lancamentoForm.descricao,
            categoria_id: lancamentoForm.categoria,
            valor: valorTotal,
            conta_bancaria: lancamentoForm.conta,
            data_emissao: lancamentoForm.dataEmissao.toISOString(),
            data_esperada: lancamentoForm.dataEsperada.toISOString(),
            data_realizada: null,
            pago: false,
            fornecedor_cliente: lancamentoForm.fornecedor,
            empresa_id: empresaAtual?.id || null
          });

        if (lancamentoError) {
          console.error('Erro ao criar lançamento financeiro:', lancamentoError);
          throw lancamentoError;
        }

        // 3. Criar conta a receber
        const { error: contaReceberError } = await supabase
          .from('contas_receber')
          .insert({
            orcamento_id: orcamento.id,
            numero_nf: numeroNF,
            cliente_nome: orcamento.cliente_nome,
            valor: valorTotal,
            data_emissao: lancamentoForm.dataEmissao.toISOString(),
            data_vencimento: lancamentoForm.dataEsperada.toISOString().split('T')[0],
            forma_pagamento: lancamentoForm.conta.includes('corrente') ? 'transferencia' : 'boleto',
            observacoes: lancamentoForm.descricao,
            status: 'pendente',
            empresa_id: empresaAtual?.id || null
          });

        if (contaReceberError) {
          console.error('Erro ao criar conta a receber:', contaReceberError);
          throw contaReceberError;
        }

        toast({
          title: companyUiText("Nota fiscal emitida!"),
          description: companyUiFormat("Nota fiscal {{0}} emitida e lançamento criado com sucesso", [numeroNF])
        });
      }

      // Atualizar orçamento
      await supabase
        .from('orcamentos')
        .update({
          status: 'finalizado',
          numero_nf: numeroNF,
          pdf_nota_fiscal: urlAnexo,
          updated_at: new Date().toISOString()
        })
        .eq('id', orcamento.id);

      // Verificar se há ordens vinculadas a este orçamento e atualizar pdf_nota_fiscal
      const { data: ordensVinculadas } = await supabase
        .from('ordens_servico')
        .select('id')
        .eq('orcamento_id', orcamento.id);

      if (ordensVinculadas && ordensVinculadas.length > 0) {
        await supabase
          .from('ordens_servico')
          .update({ 
            pdf_nota_fiscal: urlAnexo,
            updated_at: new Date().toISOString()
          })
          .eq('orcamento_id', orcamento.id);
      }

      onConfirm();
      onOpenChange(false);

      // Reset
      setEtapa('dados');
      setNumeroNF('');
      setAnexoNota(null);
      setPrazoDias(30);
      setParcelado(false);
      setNumeroParcelas(1);
      setFrequenciaParcelas('mensal');
      setDatasCustomizadas([]);
      setLancamentoForm({
        tipo: 'entrada',
        valor: '',
        descricao: '',
        categoria: '',
        conta: '',
        fornecedor: '',
        paga: false,
        dataEmissao: new Date(),
        dataEsperada: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      });
    } catch (error) {
      console.error('Erro ao finalizar:', error);
      toast({
        title: companyUiText("Erro"),
        description: companyUiText("Erro ao emitir nota fiscal e criar lançamento"),
        variant: "destructive"
      });
    } finally {
      setUploading(false);
    }
  };

  // Calcular datas e valores das parcelas - ANTES do early return
  const parcelasPreview = useMemo(() => {
    if (!parcelado || numeroParcelas < 2 || !lancamentoForm.valor || !lancamentoForm.dataEsperada) {
      return [];
    }

    // Se temos datas customizadas, usar elas
    if (datasCustomizadas.length === numeroParcelas) {
      const valorParcela = parseFloat(lancamentoForm.valor || '0') / numeroParcelas;
      return datasCustomizadas.map((data, index) => ({
        numero: index + 1,
        data,
        valor: valorParcela
      }));
    }

    // Caso contrário, calcular automaticamente
    const datas = gerarDatasParcelamento(
      lancamentoForm.dataEsperada,
      numeroParcelas,
      frequenciaParcelas
    );
    const valorParcela = parseFloat(lancamentoForm.valor || '0') / numeroParcelas;

    // Inicializar datas customizadas com as calculadas
    if (datasCustomizadas.length === 0) {
      setDatasCustomizadas(datas);
    }

    return datas.map((data, index) => ({
      numero: index + 1,
      data,
      valor: valorParcela
    }));
  }, [parcelado, numeroParcelas, frequenciaParcelas, lancamentoForm.dataEsperada, lancamentoForm.valor, datasCustomizadas]);

  // Atualizar datas customizadas quando mudar número de parcelas ou frequência
  const handleNumeroParcelas = (valor: number) => {
    setNumeroParcelas(valor);
    setDatasCustomizadas([]); // Reset para recalcular
  };

  const handleFrequenciaParcelas = (valor: 'mensal' | 'quinzenal') => {
    setFrequenciaParcelas(valor);
    setDatasCustomizadas([]); // Reset para recalcular
  };

  const handleDataParcelaChange = (index: number, novaData: Date) => {
    const novasDatas = [...datasCustomizadas];
    novasDatas[index] = novaData;
    setDatasCustomizadas(novasDatas);
  };

  if (!orcamento) return null;

  const formatarData = (data: string) => {
    return new Date(data).toLocaleDateString('pt-BR');
  };

  const textoNota = `I - NF referente ao orçamento ${orcamento.numero}.
II - NF referente ao pedido ${dadosAprovacao.numeroPedido}.
III - Faturamento ${dadosAprovacao.prazoPagamento}.`;

  return (
    <Dialog open={open} onOpenChange={handleFechar}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {etapa === 'dados' ? (
          <>
            {/* Primeira tela - Dados da Nota */}
            <DialogHeader className="pb-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-red-500" />
                <DialogTitle className="text-lg font-semibold"><CompanyText text={"Emitir Nota de Faturamento"} /></DialogTitle>
              </div>
              <Button variant="ghost" size="sm" className="absolute right-4 top-4 p-0 h-6 w-6" onClick={handleFechar}>
                <X className="h-4 w-4" />
              </Button>
            </DialogHeader>

            <div className="space-y-6">
              {/* Informações principais */}
              <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                <div className="flex items-center gap-3">
                  <CalendarIcon className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground"><CompanyText text={"Data de Entrada"} /></p>
                    <p className="font-semibold">{formatarData(orcamento.data_criacao)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <User className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground"><CompanyText text={"Cliente"} /></p>
                    <p className="font-semibold">{orcamento.cliente_nome}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <FileImage className="h-5 w-5 text-muted-foreground" />
                  <div className="flex-1">
                    <p className="text-sm text-muted-foreground"><CompanyText text={"Nº do Pedido"} /></p>
                    <p className="font-semibold">{dadosAprovacao.numeroPedido}</p>
                  </div>
                  {dadosAprovacao.anexoUrl && (
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={handleVisualizarPedido}
                      className="flex items-center gap-2"
                    >
                      <Download className="h-4 w-4" />
                      
                      <CompanyText text={"Baixar Pedido (PDF)"} />
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <DollarSign className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground"><CompanyText text={"Tipo de Ordem"} /></p>
                    <p className="font-semibold">{tipoOrdemNome}</p>
                  </div>
                </div>
              </div>

              {/* Texto da nota */}
              <div className="space-y-3">
                <Label className="text-base font-semibold"><CompanyText text={"Texto da Nota de Faturamento:"} /></Label>
                <Textarea value={textoNota} readOnly className="min-h-[120px] border-2 border-red-200 bg-red-50/30 resize-none" />
                
                <Button variant="outline" onClick={copiarParaAreaTransferencia} className="w-full flex items-center gap-2">
                  <Copy className="h-4 w-4" />
                  {copied ? companyUiText("Copiado!") : companyUiText("Copiar para Área de Transferência")}
                </Button>
              </div>
            </div>

            <div className="flex gap-3 pt-6">
              <Button variant="outline" onClick={handleFechar} className="flex-1">
                
                <CompanyText text={"Cancelar"} />
              </Button>
              <Button onClick={handleConfirmarDados} className="flex-1 bg-red-500 hover:bg-red-600 text-white">
                
                <CompanyText text={"Continuar"} />
              </Button>
            </div>
          </>
        ) : etapa === 'nota_fiscal' ? (
          <>
            {/* Segunda tela - Nota Fiscal e Anexo */}
            <DialogHeader className="pb-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-red-500" />
                <DialogTitle className="text-lg font-semibold"><CompanyText text={"Dados da Nota Fiscal"} /></DialogTitle>
              </div>
              <DialogDescription>
                
                <CompanyText text={"Informe o número da nota fiscal e anexe o PDF"} />
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="numeroNF" className="text-base font-semibold">
                  
                  <CompanyText text={"Número da Nota Fiscal *"} />
                </Label>
                <Input
                  id="numeroNF"
                  type="text"
                  placeholder="Ex: 12345"
                  value={numeroNF}
                  onChange={(e) => setNumeroNF(e.target.value)}
                  className="text-lg"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="pdf" className="text-base font-semibold">
                  
                  <CompanyText text={"Anexar PDF da Nota Fiscal *"} />
                </Label>
                <div className="flex items-center gap-4">
                  <Input
                    id="pdf"
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileChange}
                    className="flex-1"
                  />
                  {anexoNota && (
                    <div className="flex items-center gap-2 text-sm text-green-600">
                      <Check className="h-4 w-4" />
                      {anexoNota.name}
                    </div>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  
                  <CompanyText text={"Formato: PDF • Tamanho máximo: 10MB"} />
                </p>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <AlertCircle className="h-5 w-5 text-blue-600 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-blue-900"><CompanyText text={"Informações importantes"} /></p>
                    <p className="text-sm text-blue-700">
                      
                      <CompanyText text={"O número da nota fiscal informado será usado na descrição do lançamento financeiro e na conta a receber."} />
                    </p>
                  </div>
                </div>
              </div>
            </div>

              {/* Seção de envio por email */}
              {mostrarEmailSection && (
                <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    
                    <CompanyText text={"Selecionar destinatários"} />
                  </Label>
                  
                  {emailsDisponiveis.length === 0 && !clienteEncontrado && (
                    <p className="text-sm text-muted-foreground">
                      
                      <CompanyText text={"Cliente não encontrado no cadastro. Adicione um email abaixo."} />
                    </p>
                  )}

                  {emailsDisponiveis.length === 0 && clienteEncontrado && (
                    <p className="text-sm text-muted-foreground">
                      
                      <CompanyText text={"Nenhum email cadastrado para este cliente. Adicione abaixo."} />
                    </p>
                  )}

                  <div className="space-y-2">
                    {emailsDisponiveis.map(email => (
                      <div key={email} className="flex items-center gap-2">
                        <Checkbox
                          checked={emailsSelecionados.includes(email)}
                          onCheckedChange={() => handleToggleEmail(email)}
                        />
                        <span className="text-sm">{email}</span>
                      </div>
                    ))}
                  </div>

                  {/* Adicionar novo email */}
                  <div className="flex gap-2">
                    <Input
                      type="email"
                      placeholder="novo@email.com"
                      value={novoEmail}
                      onChange={(e) => setNovoEmail(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAdicionarEmail()}
                      className="flex-1"
                    />
                    <Button variant="outline" size="sm" onClick={handleAdicionarEmail} disabled={!clienteEncontrado}>
                      <Plus className="h-4 w-4 mr-1" />
                      
                      <CompanyText text={"Adicionar"} />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    
                    <CompanyText text={"Emails adicionados serão salvos no cadastro do cliente"} />
                  </p>

                  <Button
                    onClick={handleEnviarPorEmail}
                    disabled={enviandoEmail || emailsSelecionados.length === 0}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {enviandoEmail ? (
                      <>
                        <Send className="h-4 w-4 mr-2 animate-pulse" />
                        
                        <CompanyText text={"Enviando..."} />
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" />
                        
                        <CompanyText text={"Enviar para"} /> {emailsSelecionados.length}  <CompanyText text={"destinatário(s)"} />
                      </>
                    )}
                  </Button>
                </div>
              )}

            <div className="flex gap-3 pt-6">
              <Button 
                variant="outline" 
                onClick={() => setEtapa('dados')} 
                className="flex-1"
              >
                
                <CompanyText text={"Voltar"} />
              </Button>
              <Button
                variant="outline"
                onClick={() => setMostrarEmailSection(!mostrarEmailSection)}
                className="flex items-center gap-2"
              >
                <Mail className="h-4 w-4" />
                
                <CompanyText text={"Enviar por Email"} />
              </Button>
              <Button 
                onClick={handleConfirmarNotaFiscal} 
                className="flex-1 bg-red-500 hover:bg-red-600 text-white"
              >
                
                <CompanyText text={"Criar Lançamento Financeiro"} />
              </Button>
            </div>
          </>
        ) : (
          <>
            {/* Segunda tela - Formulário de Lançamento (igual ao DFC) */}
            <div className={cn(
              "h-4 w-full transition-colors duration-300",
              lancamentoForm.tipo === 'entrada' ? "bg-green-500" : "bg-red-500"
            )} />
            <div className="p-6">
              <DialogHeader>
                <DialogTitle><CompanyText text={"Novo Lançamento"} /></DialogTitle>
                <DialogDescription><CompanyText text={"Adicione um novo lançamento ao extrato bancário"} /></DialogDescription>
              </DialogHeader>
              
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label><CompanyText text={"Tipo de Lançamento"} /></Label>
                    <Input value="Entrada" readOnly className="bg-muted/50" />
                  </div>
                  <div className="space-y-2">
                    <Label><CompanyText text={"Valor"} /></Label>
                    <Input
                      type="number"
                      placeholder="0,00"
                      value={lancamentoForm.valor}
                      onChange={(e) => setLancamentoForm(prev => ({ ...prev, valor: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label><CompanyText text={"Data de Emissão"} /></Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !lancamentoForm.dataEmissao && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {lancamentoForm.dataEmissao ? format(lancamentoForm.dataEmissao, "dd/MM/yyyy") : companyUiText("Selecionar data")}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={lancamentoForm.dataEmissao}
                        onSelect={(date) => date && setLancamentoForm(prev => ({ ...prev, dataEmissao: date }))}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-2">
                  <Label><CompanyText text={"Descrição"} /></Label>
                  <Textarea
                    placeholder={companyUiText("Descrição do lançamento")}
                    value={lancamentoForm.descricao}
                    onChange={(e) => setLancamentoForm(prev => ({ ...prev, descricao: e.target.value }))}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label><CompanyText text={"Categoria"} /></Label>
                    <Select value={lancamentoForm.categoria} onValueChange={(value) => setLancamentoForm(prev => ({ ...prev, categoria: value }))}>
                      <SelectTrigger>
                        <SelectValue placeholder={companyUiText("Selecionar categoria")} />
                      </SelectTrigger>
                      <SelectContent>
                        {getCategoriasForSelect().map(categoria => (
                          <SelectItem key={categoria.value} value={categoria.value}>
                            {categoria.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label><CompanyText text={"Conta Bancária"} /></Label>
                    <Select value={lancamentoForm.conta} onValueChange={(value) => setLancamentoForm(prev => ({ ...prev, conta: value }))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {getContasForSelect.map(conta => (
                          <SelectItem key={conta.value} value={conta.value}>{conta.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label><CompanyText text={"Fornecedor/Cliente"} /></Label>
                  <Input
                    value={lancamentoForm.fornecedor}
                    readOnly
                    className="bg-muted/50"
                  />
                </div>

                {/* Opção de parcelamento */}
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="parcelado" 
                      checked={parcelado}
                      onCheckedChange={(checked) => setParcelado(checked as boolean)}
                    />
                    <Label htmlFor="parcelado" className="cursor-pointer font-semibold">
                      
                      <CompanyText text={"Faturamento Parcelado"} />
                    </Label>
                  </div>

                  {parcelado && (
                    <>
                      <div className="grid grid-cols-2 gap-4 pl-6">
                        <div className="space-y-2">
                          <Label><CompanyText text={"Número de Parcelas"} /></Label>
                          <Input 
                            type="number"
                            min="2"
                            max="12"
                            value={numeroParcelas}
                            onChange={(e) => handleNumeroParcelas(parseInt(e.target.value) || 1)}
                            placeholder="Ex: 3"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label><CompanyText text={"Frequência"} /></Label>
                          <Select value={frequenciaParcelas} onValueChange={handleFrequenciaParcelas}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="mensal"><CompanyText text={"Mensal"} /></SelectItem>
                              <SelectItem value="quinzenal"><CompanyText text={"Quinzenal"} /></SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2 pl-6">
                        <Label><CompanyText text={"Data da 1ª Parcela"} /></Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !lancamentoForm.dataEsperada && "text-muted-foreground")}>
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {lancamentoForm.dataEsperada ? format(lancamentoForm.dataEsperada, "dd/MM/yyyy") : companyUiText("Selecionar data")}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={lancamentoForm.dataEsperada}
                              onSelect={(date) => date && setLancamentoForm(prev => ({ ...prev, dataEsperada: date }))}
                              initialFocus
                              className={cn("p-3 pointer-events-auto")}
                            />
                          </PopoverContent>
                        </Popover>
                      </div>

                      {parcelasPreview.length > 0 && (
                        <div className="pl-6 space-y-2">
                          <Label className="text-sm font-semibold"><CompanyText text={"Previsão das Parcelas:"} /></Label>
                          <div className="space-y-2 max-h-[200px] overflow-y-auto">
                            {parcelasPreview.map((parcela, index) => (
                              <div key={parcela.numero} className="flex items-center justify-between gap-2 p-2 bg-background rounded border text-sm">
                                <span className="font-medium min-w-[80px]"><CompanyText text={"Parcela"} /> {parcela.numero}/{numeroParcelas}</span>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button 
                                      variant="outline" 
                                      size="sm"
                                      className="h-8 justify-start text-left font-normal flex-1"
                                    >
                                      <CalendarIcon className="mr-2 h-3 w-3" />
                                      {format(parcela.data, "dd/MM/yyyy")}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                      mode="single"
                                      selected={parcela.data}
                                      onSelect={(date) => date && handleDataParcelaChange(index, date)}
                                      initialFocus
                                      className={cn("p-3 pointer-events-auto")}
                                    />
                                  </PopoverContent>
                                </Popover>
                                <span className="font-semibold text-green-600 min-w-[90px] text-right">$ {parcela.valor.toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {!parcelado && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label><CompanyText text={"Prazo de Pagamento (dias)"} /></Label>
                      <Input 
                        type="number"
                        min="1"
                        value={prazoDias}
                        onChange={(e) => handlePrazoDiasChange(e.target.value)}
                        placeholder="Ex: 30"
                      />
                      <p className="text-xs text-muted-foreground">
                        {prazoDias} {prazoDias === 1 ? companyUiText("dia") : companyUiText("dias")}  <CompanyText text={"a partir da emissão"} />
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label><CompanyText text={"Data Esperada"} /></Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !lancamentoForm.dataEsperada && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {lancamentoForm.dataEsperada ? format(lancamentoForm.dataEsperada, "dd/MM/yyyy") : companyUiText("Selecionar data")}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={lancamentoForm.dataEsperada}
                            onSelect={(date) => date && setLancamentoForm(prev => ({ ...prev, dataEsperada: date }))}
                            initialFocus
                            className={cn("p-3 pointer-events-auto")}
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEtapa('nota_fiscal')}><CompanyText text={"Voltar"} /></Button>
                <Button 
                  onClick={handleFinalizarLancamento} 
                  disabled={uploading}
                  className="bg-red-500 hover:bg-red-600 text-white"
                >
                  {uploading ? (
                    <>
                      <Upload className="h-4 w-4 mr-2 animate-spin" />
                      
                      <CompanyText text={"Finalizando..."} />
                    </>
                  ) : (
                    "Finalizar Lançamento"
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}