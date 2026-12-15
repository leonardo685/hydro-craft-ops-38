import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { X, Plus, Minus, FileDown, Upload, Image, Trash2, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useEmpresa } from "@/contexts/EmpresaContext";
import {
  calcularImpostos,
  calcularComissao,
  calcularTotalCustosVariaveis,
  calcularMargemContribuicao,
  calcularPercentualMargem,
  formatarMoeda,
  formatarPercentual,
  gerarPDFPrecificacao,
  type CustoVariavel,
  type ItemCilindro,
  calcularTotalCilindros,
  type PrecificacaoLucroReal,
  LUCRO_REAL_PADRAO,
} from "@/lib/precificacao-utils";
import { CustosCilindrosForm } from "@/components/CustosCilindrosForm";
import { PrecificacaoLucroRealForm } from "@/components/PrecificacaoLucroRealForm";


interface PrecificacaoModalProps {
  open: boolean;
  onClose: () => void;
  orcamento: any;
  onSave?: () => void;
  /** Precificação avulsa: sem orçamento salvo, sem fotos/histórico/salvar */
  standalone?: boolean;
}

export function PrecificacaoModal({ open, onClose, orcamento, onSave, standalone = false }: PrecificacaoModalProps) {
  const { empresaAtual } = useEmpresa();
  const [precoDesejado, setPrecoDesejado] = useState(0);
  const [descontoPercentual, setDescontoPercentual] = useState(0);
  const [impostosPercentual, setImpostosPercentual] = useState(16);
  const [comissaoPercentual, setComissaoPercentual] = useState(0);
  const [percentuaisCustomizados, setPercentuaisCustomizados] = useState<CustoVariavel[]>([]);
  const [custosVariaveis, setCustosVariaveis] = useState<CustoVariavel[]>([]);
  const [custosCilindros, setCustosCilindros] = useState<ItemCilindro[]>([]);
  const [regime, setRegime] = useState<"simples" | "lucro_real">("simples");
  const [lucroReal, setLucroReal] = useState<PrecificacaoLucroReal>(LUCRO_REAL_PADRAO);

  const [salvando, setSalvando] = useState(false);
  const [historicoPrecificacao, setHistoricoPrecificacao] = useState<any[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [fotosPrecificacao, setFotosPrecificacao] = useState<any[]>([]);
  const [carregandoFotos, setCarregandoFotos] = useState(false);
  const [fazendoUpload, setFazendoUpload] = useState(false);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);

  const carregarHistorico = async () => {
    if (!orcamento?.id) return;
    
    setCarregandoHistorico(true);
    try {
      const { data, error } = await supabase
        .from('historico_precificacao')
        .select('*')
        .eq('orcamento_id', orcamento.id)
        .order('numero_revisao', { ascending: false });
      
      if (error) throw error;
      setHistoricoPrecificacao(data || []);
    } catch (error) {
      console.error('Erro ao carregar histórico:', error);
    } finally {
      setCarregandoHistorico(false);
    }
  };

  const carregarFotos = async () => {
    if (!orcamento?.id) return;
    
    setCarregandoFotos(true);
    try {
      const { data, error } = await supabase
        .from('fotos_orcamento')
        .select('*')
        .eq('orcamento_id', orcamento.id)
        .eq('tipo', 'precificacao')
        .order('created_at', { ascending: true });
      
      if (error) throw error;
      setFotosPrecificacao(data || []);
    } catch (error) {
      console.error('Erro ao carregar fotos:', error);
    } finally {
      setCarregandoFotos(false);
    }
  };

  useEffect(() => {
    if (orcamento) {
      setPrecoDesejado(orcamento.preco_desejado || 0);
      setDescontoPercentual(orcamento.desconto_percentual || 0);
      setImpostosPercentual(orcamento.impostos_percentual || 16);
      setComissaoPercentual(orcamento.comissao_percentual || 0);
      setPercentuaisCustomizados(orcamento.percentuais_customizados || []);
      setCustosVariaveis(orcamento.custos_variaveis || []);
      setCustosCilindros(orcamento.custos_cilindros || []);
      const lr = (orcamento as any).precificacao_lucro_real;
      if (lr && typeof lr === "object" && Object.keys(lr).length > 0) {
        setLucroReal({ ...LUCRO_REAL_PADRAO, ...lr });
        setRegime(lr.regime === "lucro_real" ? "lucro_real" : "simples");
      } else {
        setLucroReal({ ...LUCRO_REAL_PADRAO, precoBase: orcamento.preco_desejado || 0 });
        setRegime("simples");
      }
    }

  }, [orcamento]);

  useEffect(() => {
    if (orcamento?.id) {
      carregarHistorico();
      carregarFotos();
    }
  }, [orcamento?.id]);

  const precoBase = precoDesejado / (1 - descontoPercentual / 100);
  const impostosValor = calcularImpostos(precoDesejado, impostosPercentual);
  const comissaoValor = calcularComissao(precoDesejado, comissaoPercentual);
  const totalPercentuaisCustomizados = calcularTotalCustosVariaveis(percentuaisCustomizados);
  const valoresPercentuaisCustomizados = (precoDesejado * totalPercentuaisCustomizados) / 100;
  const totalCustosVariaveis = calcularTotalCustosVariaveis(custosVariaveis);
  const totalCustosCilindros = calcularTotalCilindros(custosCilindros);
  const totalCustos = impostosValor + comissaoValor + valoresPercentuaisCustomizados + totalCustosVariaveis + totalCustosCilindros;
  const margemContribuicao = calcularMargemContribuicao(precoDesejado, totalCustos);
  const percentualMargem = calcularPercentualMargem(margemContribuicao, precoDesejado);

  const aplicarDesconto = (incremento: number) => {
    const novoDesconto = Math.max(0, Math.min(100, descontoPercentual + incremento));
    setDescontoPercentual(novoDesconto);
    if (novoDesconto > 0) {
      const novoPreco = precoBase * (1 - novoDesconto / 100);
      setPrecoDesejado(Number(novoPreco.toFixed(2)));
    }
  };

  const adicionarPercentualCustomizado = () => {
    setPercentuaisCustomizados([...percentuaisCustomizados, { descricao: "", valor: 0 }]);
  };

  const removerPercentualCustomizado = (index: number) => {
    setPercentuaisCustomizados(percentuaisCustomizados.filter((_, i) => i !== index));
  };

  const atualizarPercentualCustomizado = (index: number, campo: keyof CustoVariavel, valor: any) => {
    const novos = [...percentuaisCustomizados];
    novos[index] = { ...novos[index], [campo]: valor };
    setPercentuaisCustomizados(novos);
  };

  const adicionarCustoVariavel = () => {
    setCustosVariaveis([...custosVariaveis, { descricao: "", valor: 0 }]);
  };

  const removerCustoVariavel = (index: number) => {
    setCustosVariaveis(custosVariaveis.filter((_, i) => i !== index));
  };

  const atualizarCustoVariavel = (index: number, campo: keyof CustoVariavel, valor: any) => {
    const novos = [...custosVariaveis];
    novos[index] = { ...novos[index], [campo]: valor };
    setCustosVariaveis(novos);
  };

  const handleUploadFoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !orcamento?.id) return;

    setFazendoUpload(true);
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) {
          toast.error(companyUiFormat("{{0}} não é uma imagem válida", [file.name]));
          continue;
        }

        const fileExt = file.name.split('.').pop();
        const fileName = `${orcamento.id}/precificacao/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
        
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('documentos')
          .upload(fileName, file, {
            cacheControl: '3600',
            upsert: false
          });

        if (uploadError) throw uploadError;

        const { error: dbError } = await supabase
          .from('fotos_orcamento')
          .insert({
            orcamento_id: orcamento.id,
            arquivo_url: uploadData.path,
            nome_arquivo: file.name,
            tipo: 'precificacao',
            apresentar_orcamento: false,
            empresa_id: empresaAtual?.id
          });

        if (dbError) throw dbError;
      }

      toast.success(companyUiFormat("{{0}} foto(s) enviada(s) com sucesso!", [files.length]));
      await carregarFotos();
      event.target.value = '';
    } catch (error) {
      console.error('Erro ao fazer upload:', error);
      toast.error(companyUiText("Erro ao fazer upload das fotos"));
    } finally {
      setFazendoUpload(false);
    }
  };

  const handleRemoverFoto = async (foto: any) => {
    try {
      const { error: storageError } = await supabase.storage
        .from('documentos')
        .remove([foto.arquivo_url]);

      if (storageError) throw storageError;

      const { error: dbError } = await supabase
        .from('fotos_orcamento')
        .delete()
        .eq('id', foto.id);

      if (dbError) throw dbError;

      toast.success(companyUiText("Foto removida com sucesso!"));
      await carregarFotos();
    } catch (error) {
      console.error('Erro ao remover foto:', error);
      toast.error(companyUiText("Erro ao remover foto"));
    }
  };

  const handleVisualizarFoto = async (foto: any) => {
    try {
      const { data, error } = await supabase.storage
        .from('documentos')
        .createSignedUrl(foto.arquivo_url, 60);

      if (error) throw error;
      
      if (data?.signedUrl) {
        setFotoPreview(data.signedUrl);
      }
    } catch (error) {
      console.error('Erro ao visualizar foto:', error);
      toast.error(companyUiText("Erro ao carregar foto"));
    }
  };

  const precoEfetivo = regime === "lucro_real" ? Number(lucroReal?.precoBase) || 0 : precoDesejado;

  const handleSalvar = async () => {
    const precoDesejado = precoEfetivo;
    if (precoDesejado <= 0) {
      toast.error(companyUiText("Preço desejado deve ser maior que zero"));
      return;
    }

    setSalvando(true);
    try {
      // 1. Verificar se já existe precificação (para criar histórico)
      const { data: orcamentoAtual } = await supabase
        .from("orcamentos")
        .select("preco_desejado, desconto_percentual, impostos_percentual, impostos_valor, comissao_percentual, comissao_valor, percentuais_customizados, custos_variaveis, total_custos_variaveis, custos_cilindros, total_custos_cilindros, margem_contribuicao, percentual_margem")
        .eq("id", orcamento.id)
        .maybeSingle();

      // 2. Se já existe precificação anterior, salvar no histórico
      if (orcamentoAtual && orcamentoAtual.preco_desejado > 0) {
        // Buscar o número da última revisão
        const { data: ultimaRevisao } = await supabase
          .from('historico_precificacao')
          .select('numero_revisao')
          .eq('orcamento_id', orcamento.id)
          .order('numero_revisao', { ascending: false })
          .limit(1)
          .maybeSingle();
        
        const proximaRevisao = (ultimaRevisao?.numero_revisao || 0) + 1;
        
        // Salvar a versão anterior no histórico
        const { error: errorHistorico } = await supabase
          .from('historico_precificacao')
          .insert({
            orcamento_id: orcamento.id,
            numero_revisao: proximaRevisao,
            preco_desejado: orcamentoAtual.preco_desejado,
            desconto_percentual: orcamentoAtual.desconto_percentual,
            impostos_percentual: orcamentoAtual.impostos_percentual,
            impostos_valor: orcamentoAtual.impostos_valor,
            comissao_percentual: orcamentoAtual.comissao_percentual,
            comissao_valor: orcamentoAtual.comissao_valor,
            percentuais_customizados: orcamentoAtual.percentuais_customizados,
            custos_variaveis: orcamentoAtual.custos_variaveis,
            total_custos_variaveis: orcamentoAtual.total_custos_variaveis,
            custos_cilindros: (orcamentoAtual as any).custos_cilindros ?? [],
            total_custos_cilindros: (orcamentoAtual as any).total_custos_cilindros ?? 0,
            margem_contribuicao: orcamentoAtual.margem_contribuicao,
            percentual_margem: orcamentoAtual.percentual_margem,
            empresa_id: empresaAtual?.id
          } as any);
        
        if (errorHistorico) {
          console.error('Erro ao salvar histórico:', errorHistorico);
          // Não bloqueia o salvamento se der erro no histórico
        }
      }

      // 3. Atualizar orçamento com novos valores
      const { error } = await supabase
        .from("orcamentos")
        .update({
          preco_desejado: precoDesejado,
          desconto_percentual: descontoPercentual,
          impostos_percentual: impostosPercentual,
          impostos_valor: impostosValor,
          comissao_percentual: comissaoPercentual,
          comissao_valor: comissaoValor,
          percentuais_customizados: percentuaisCustomizados,
          custos_variaveis: custosVariaveis,
          total_custos_variaveis: totalCustosVariaveis,
          custos_cilindros: custosCilindros,
          total_custos_cilindros: totalCustosCilindros,
          margem_contribuicao: margemContribuicao,
          percentual_margem: percentualMargem,
          precificacao_lucro_real: { ...lucroReal, regime },

        } as any)
        .eq("id", orcamento.id);

      if (error) throw error;

      toast.success(companyUiText("Precificação salva com sucesso!"));
      
      // Recarregar histórico
      await carregarHistorico();
      
      onSave?.();
      onClose();
    } catch (error) {
      console.error("Erro ao salvar precificação:", error);
      toast.error(companyUiText("Erro ao salvar precificação"));
    } finally {
      setSalvando(false);
    }
  };

  const handleSalvarStandalone = async () => {
    const precoDesejado = precoEfetivo;
    if (precoDesejado <= 0) {
      toast.error(companyUiText("Preço desejado deve ser maior que zero"));
      return;
    }
    if (!empresaAtual?.id) {
      toast.error(companyUiText("Empresa não identificada"));
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        empresa_id: empresaAtual.id,
        cliente_nome: orcamento?.cliente_nome || "",
        produto: orcamento?.equipamento || "",
        descricao: orcamento?.descricao || "",
        preco_desejado: precoDesejado,
        desconto_percentual: descontoPercentual,
        impostos_percentual: impostosPercentual,
        impostos_valor: impostosValor,
        comissao_percentual: comissaoPercentual,
        comissao_valor: comissaoValor,
        percentuais_customizados: percentuaisCustomizados,
        custos_variaveis: custosVariaveis,
        total_custos_variaveis: totalCustosVariaveis,
        custos_cilindros: custosCilindros,
        total_custos_cilindros: totalCustosCilindros,
        margem_contribuicao: margemContribuicao,
        percentual_margem: percentualMargem,
        precificacao_lucro_real: { ...lucroReal, regime },
      };

      const query = orcamento?.id
        ? supabase.from("precificacoes").update(payload as any).eq("id", orcamento.id)
        : supabase.from("precificacoes").insert(payload as any);

      const { error } = await query;
      if (error) throw error;

      toast.success(companyUiText("Precificação salva com sucesso!"));
      onSave?.();
      onClose();
    } catch (error) {
      console.error("Erro ao salvar precificação:", error);
      toast.error(companyUiText("Erro ao salvar precificação"));
    } finally {
      setSalvando(false);
    }
  };

  const handleExportarPDF = async () => {
    const dadosAtualizados = {
      ...orcamento,
      preco_desejado: precoEfetivo,
      desconto_percentual: descontoPercentual,
      impostos_percentual: impostosPercentual,
      impostos_valor: impostosValor,
      comissao_percentual: comissaoPercentual,
      comissao_valor: comissaoValor,
      percentuais_customizados: percentuaisCustomizados,
      custos_variaveis: custosVariaveis,
      total_custos_variaveis: totalCustosVariaveis,
      margem_contribuicao: margemContribuicao,
      percentual_margem: percentualMargem,
    };

    if (standalone) {
      (dadosAtualizados as any).numero = orcamento?.numero || "Estimativa";
      (dadosAtualizados as any).custos_cilindros = custosCilindros;
      (dadosAtualizados as any).total_custos_cilindros = totalCustosCilindros;
    }
    const sucesso = await gerarPDFPrecificacao(dadosAtualizados);
    if (sucesso) {
      toast.success(companyUiText("PDF gerado com sucesso!"));
    } else {
      toast.error(companyUiText("Erro ao gerar PDF"));
    }
  };

  const handleBaixarPDFRevisao = async (revisao: any) => {
    const dadosRevisao = {
      ...orcamento,
      preco_desejado: revisao.preco_desejado,
      desconto_percentual: revisao.desconto_percentual,
      impostos_percentual: revisao.impostos_percentual,
      impostos_valor: revisao.impostos_valor,
      comissao_percentual: revisao.comissao_percentual,
      comissao_valor: revisao.comissao_valor,
      percentuais_customizados: revisao.percentuais_customizados,
      custos_variaveis: revisao.custos_variaveis,
      total_custos_variaveis: revisao.total_custos_variaveis,
      margem_contribuicao: revisao.margem_contribuicao,
      percentual_margem: revisao.percentual_margem,
      numero_revisao: revisao.numero_revisao,
    };

    const sucesso = await gerarPDFPrecificacao(dadosRevisao);
    if (sucesso) {
      toast.success(companyUiFormat("PDF da REV {{0}} gerado com sucesso!", [revisao.numero_revisao]));
    } else {
      toast.error(companyUiText("Erro ao gerar PDF"));
    }
  };

  const getCorMargem = () => {
    if (percentualMargem >= 45) return "bg-accent/10 text-accent border-accent";
    if (percentualMargem >= 40) return "bg-warning/10 text-warning border-warning";
    return "bg-destructive/10 text-destructive border-destructive";
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">{standalone ? companyUiText("Precificação") : companyUiText("Precificação do Orçamento")}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {standalone
              ? `${orcamento?.cliente_nome || ""}${orcamento?.equipamento ? ` - ${orcamento.equipamento}` : ""}`
              : companyUiFormat("Orçamento #{{0}} - {{1}}", [orcamento?.numero, orcamento?.cliente_nome])}
          </p>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Seletor de regime tributário */}
          <div className="flex gap-2">
            <Button
              variant={regime === "simples" ? "default" : "outline"}
              className="flex-1"
              onClick={() => setRegime("simples")}
            >
              Simples Nacional
            </Button>
            <Button
              variant={regime === "lucro_real" ? "default" : "outline"}
              className="flex-1"
              onClick={() => setRegime("lucro_real")}
            >
              
              <CompanyText text={"Lucro Real"} />
            </Button>
          </div>

          {regime === "lucro_real" && (
            <PrecificacaoLucroRealForm dados={lucroReal} onChange={setLucroReal} />
          )}

          {regime === "simples" && (<>
          {/* Preço Desejado e Margem */}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-primary/5 border-primary">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg"><CompanyText text={"💰 Preço Desejado"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold">$</span>
                  <Input
                    type="number"
                    value={precoDesejado}
                    onChange={(e) => setPrecoDesejado(Number(e.target.value))}
                    onBlur={(e) => setPrecoDesejado(Number(Number(e.target.value).toFixed(2)))}
                    className="text-2xl font-bold h-14"
                    placeholder="0,00"
                    step="0.01"
                    min="0"
                  />
                </div>
              </CardContent>
            </Card>

            <Card className={`border-2 ${getCorMargem()}`}>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg"><CompanyText text={"✨ Margem de Contribuição"} /></CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center gap-4">
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground mb-1"><CompanyText text={"Valor"} /></p>
                    <p className="text-2xl font-bold">{formatarMoeda(margemContribuicao)}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground mb-1">Percentual</p>
                    <p className="text-2xl font-bold">{formatarPercentual(percentualMargem)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Controle de Desconto */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg"><CompanyText text={"🏷️ Desconto"} /></CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => aplicarDesconto(-0.5)}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <div className="flex-1 text-center">
                  <p className="text-2xl font-bold">{formatarPercentual(descontoPercentual)}</p>
                  {descontoPercentual > 0 && (
                    <p className="text-sm text-muted-foreground">
                      
                      <CompanyText text={"Preço original:"} /> {formatarMoeda(precoBase)}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => aplicarDesconto(0.5)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Impostos e Comissão */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg"><CompanyText text={"📊 Impostos e Comissão"} /></CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label><CompanyText text={"Impostos (%)"} /></Label>
                  <Input
                    type="number"
                    value={impostosPercentual}
                    onChange={(e) => setImpostosPercentual(Number(e.target.value))}
                    min="0"
                    max="100"
                    step="0.01"
                  />
                </div>
                <div className="space-y-2">
                  <Label><CompanyText text={"Valor Impostos"} /></Label>
                  <Input value={formatarMoeda(impostosValor)} disabled className="bg-muted" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label><CompanyText text={"Comissão (%)"} /></Label>
                  <Input
                    type="number"
                    value={comissaoPercentual}
                    onChange={(e) => setComissaoPercentual(Number(e.target.value))}
                    min="0"
                    max="100"
                    step="0.01"
                  />
                </div>
                <div className="space-y-2">
                  <Label><CompanyText text={"Valor Comissão"} /></Label>
                  <Input value={formatarMoeda(comissaoValor)} disabled className="bg-muted" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Percentuais Customizados */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg"><CompanyText text={"📈 Outros Percentuais"} /></CardTitle>
                <Button size="sm" variant="outline" onClick={adicionarPercentualCustomizado}>
                  <Plus className="h-4 w-4 mr-1" />
                  
                  <CompanyText text={"Adicionar"} />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {percentuaisCustomizados.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  
                  <CompanyText text={"Nenhum percentual adicional"} />
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {percentuaisCustomizados.map((item, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        placeholder={companyUiText("Descrição")}
                        value={item.descricao}
                        onChange={(e) => atualizarPercentualCustomizado(index, "descricao", e.target.value)}
                        className="flex-1"
                      />
                      <Input
                        type="number"
                        placeholder="%"
                        value={item.valor}
                        onChange={(e) => atualizarPercentualCustomizado(index, "valor", Number(e.target.value))}
                        className="w-24"
                        step="0.01"
                        min="0"
                        max="100"
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => removerPercentualCustomizado(index)}
                        className="text-destructive hover:text-destructive"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {percentuaisCustomizados.length > 0 && (
                <div className="pt-3 border-t">
                  <div className="flex justify-between items-center font-semibold">
                    <span>Total (%):</span>
                    <span>{formatarPercentual(totalPercentuaisCustomizados)}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm text-muted-foreground mt-1">
                    <span><CompanyText text={"Valor equivalente:"} /></span>
                    <span>{formatarMoeda(valoresPercentuaisCustomizados)}</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Custos Variáveis */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg"><CompanyText text={"📦 Custos Variáveis"} /></CardTitle>
                <Button size="sm" variant="outline" onClick={adicionarCustoVariavel}>
                  <Plus className="h-4 w-4 mr-1" />
                  
                  <CompanyText text={"Adicionar"} />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {custosVariaveis.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  
                  <CompanyText text={"Nenhum custo variável adicionado"} />
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {custosVariaveis.map((custo, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        placeholder={companyUiText("Descrição")}
                        value={custo.descricao}
                        onChange={(e) => atualizarCustoVariavel(index, "descricao", e.target.value)}
                        className="flex-1"
                      />
                      <Input
                        type="number"
                        placeholder={companyUiText("Valor")}
                        value={custo.valor}
                        onChange={(e) => atualizarCustoVariavel(index, "valor", Number(e.target.value))}
                        className="w-32"
                        step="0.01"
                        min="0"
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => removerCustoVariavel(index)}
                        className="text-destructive hover:text-destructive"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-3 border-t">
                <div className="flex justify-between items-center font-semibold">
                  <span><CompanyText text={"Total Custos Variáveis:"} /></span>
                  <span>{formatarMoeda(totalCustosVariaveis)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Custos Cilindros Hidráulicos */}
          <CustosCilindrosForm
            itens={custosCilindros}
            onChange={setCustosCilindros}
          />

          {!standalone && (<>
          {/* Upload de Fotos para Precificação */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg"><CompanyText text={"📷 Fotos da Precificação"} /></CardTitle>
                <Button 
                  size="sm" 
                  variant="outline" 
                  disabled={fazendoUpload}
                  onClick={() => document.getElementById('upload-fotos-precificacao')?.click()}
                >
                  <Upload className="h-4 w-4 mr-1" />
                  {fazendoUpload ? companyUiText("Enviando...") : companyUiText("Adicionar Fotos")}
                </Button>
                <input
                  id="upload-fotos-precificacao"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadFoto}
                />
              </div>
            </CardHeader>
            <CardContent>
              {carregandoFotos ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  
                  <CompanyText text={"Carregando fotos..."} />
                </p>
              ) : fotosPrecificacao.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  
                  <CompanyText text={"Nenhuma foto adicionada. Clique em \"Adicionar Fotos\" para enviar imagens."} />
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {fotosPrecificacao.map((foto) => (
                    <div
                      key={foto.id}
                      className="flex items-center justify-between p-2 bg-muted/30 rounded border"
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <Image className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        <span className="text-sm truncate">
                          {foto.nome_arquivo}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleVisualizarFoto(foto)}
                          className="h-8 w-8 p-0"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRemoverFoto(foto)}
                          className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Histórico de Precificação */}
          {historicoPrecificacao.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg"><CompanyText text={"📚 Histórico de Revisões"} /></CardTitle>
              </CardHeader>
              <CardContent>
                {carregandoHistorico ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    
                    <CompanyText text={"Carregando histórico..."} />
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {historicoPrecificacao.map((revisao) => (
                      <div
                        key={revisao.id}
                        className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="font-mono">
                              REV {revisao.numero_revisao}
                            </Badge>
                            <span className="text-sm text-muted-foreground">
                              {new Date(revisao.created_at).toLocaleString("pt-BR")}
                            </span>
                          </div>
                          <div className="mt-1 text-sm">
                            <span className="font-medium"><CompanyText text={"Preço:"} /></span> {formatarMoeda(revisao.preco_desejado)}
                            <span className="mx-2">•</span>
                            <span className="font-medium"><CompanyText text={"Margem:"} /></span> {formatarPercentual(revisao.percentual_margem)}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleBaixarPDFRevisao(revisao)}
                        >
                          <FileDown className="h-4 w-4 mr-1" />
                          
                          <CompanyText text={"Baixar PDF"} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
          </>)}
          </>)}
        </div>


        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            
            <CompanyText text={"Cancelar"} />
          </Button>
          <Button variant="outline" onClick={handleExportarPDF}>
            <FileDown className="h-4 w-4 mr-2" />
            
            <CompanyText text={"Exportar PDF"} />
          </Button>
          <Button onClick={standalone ? handleSalvarStandalone : handleSalvar} disabled={salvando}>
            {salvando ? companyUiText("Salvando...") : companyUiText("Salvar")}
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* Modal de Preview de Foto */}
      <Dialog open={!!fotoPreview} onOpenChange={() => setFotoPreview(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle><CompanyText text={"Visualizar Foto"} /></DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-center p-4 bg-muted/30 rounded-lg">
            {fotoPreview && (
              <img 
                src={fotoPreview} 
                alt="Preview" 
                className="max-w-full max-h-[70vh] object-contain rounded"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
