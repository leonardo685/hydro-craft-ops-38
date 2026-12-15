import { companyUiText } from "@/components/CompanyText";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Minus, Wrench, AlertTriangle } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { supabasePublico as supabase, setOrdemPublica } from "@/integrations/supabase/ordemPublicaClient";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, RadarChart, PolarAngleAxis, PolarGrid, Radar } from "recharts";
import { format, differenceInDays, parseISO } from "date-fns";
import { ptBR, enUS } from "date-fns/locale";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateTerm } from "@/i18n/dynamicTerms";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

// Mapeamento das chaves de motivo de falha para tradução
const FAILURE_REASONS = {
  revisao_completa: { 
    ptBR: "Revisão Completa", 
    en: "Complete Revision",
    matches: ["revisao_completa", "Revisão Completa", "Complete Revision", "REVISÃO COMPLETA"]
  },
  haste_quebrada: { 
    ptBR: "Haste Quebrada", 
    en: "Broken Rod",
    matches: ["haste_quebrada", "Haste Quebrada", "Broken Rod", "HASTE QUEBRADA"]
  },
  vazamento_vedacoes: { 
    ptBR: "Vazamento nas Vedações", 
    en: "Seal Leakage",
    matches: ["vazamento_vedacoes", "Vazamento nas Vedações", "Seal Leakage", "VAZAMENTO NAS VEDAÇÕES", "TROCA DE VEDAÇÕES"]
  },
  outros: { 
    ptBR: "Outros", 
    en: "Others",
    matches: ["outros", "Outros", "Others", "OUTROS"]
  },
};

// Função para encontrar a chave do motivo de falha baseado no texto
const findFailureReasonKey = (motivo: string | null): string => {
  if (!motivo) return 'outros';
  
  const motivoLower = motivo.toLowerCase().trim();
  
  for (const [key, config] of Object.entries(FAILURE_REASONS)) {
    if (config.matches.some(m => m.toLowerCase() === motivoLower)) {
      return key;
    }
  }
  
  return 'outros';
};

interface HistoricoManutencaoPublicoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  numeroOrdem: string;
  ordemId?: string;
}

interface ManutencaoHistorico {
  id: string;
  numero_ordem: string;
  cliente_nome: string;
  equipamento: string;
  data_entrada: string;
  data_finalizacao: string | null;
  motivo_falha: string | null;
  status: string;
  ordem_anterior: string | null;
  dias_no_servico: number | null;
  dias_desde_ultima: number | null;
}

export function HistoricoManutencaoPublicoModal({ open, onOpenChange, numeroOrdem, ordemId }: HistoricoManutencaoPublicoModalProps) {
  const { t, language } = useLanguage();
  const tr = (v: string | null | undefined) => translateTerm(v, language);
  const dateLocale = language === 'pt-BR' ? ptBR : enUS;
  const [loading, setLoading] = useState(false);
  const [historico, setHistorico] = useState<ManutencaoHistorico[]>([]);

  useEffect(() => {
    if (open && numeroOrdem) {
      buscarHistorico();
    }
  }, [open, numeroOrdem, ordemId]);

  const buscarHistorico = async () => {
    if (!numeroOrdem) return;

    setOrdemPublica(numeroOrdem);
    setLoading(true);

    try {
      let ordemInicial;

      // Se temos o ID da ordem, buscar diretamente por ele (evita ambiguidade com duplicatas)
      if (ordemId) {
        const { data, error } = await supabase
          .from('ordens_servico')
          .select(`
            id,
            numero_ordem,
            cliente_nome,
            equipamento,
            data_entrada,
            data_finalizacao,
            motivo_falha,
            status,
            recebimento_id,
            empresa_id
          `)
          .eq('id', ordemId)
          .maybeSingle();
        
        if (error) throw error;
        ordemInicial = data;
      } else {
        // Fallback: buscar por numero_ordem (comportamento antigo)
        const { data, error } = await supabase
          .from('ordens_servico')
          .select(`
            id,
            numero_ordem,
            cliente_nome,
            equipamento,
            data_entrada,
            data_finalizacao,
            motivo_falha,
            status,
            recebimento_id,
            empresa_id
          `)
          .eq('numero_ordem', numeroOrdem)
          .maybeSingle();
        
        if (error) throw error;
        ordemInicial = data;
      }

      if (!ordemInicial) {
        setHistorico([]);
        setLoading(false);
        return;
      }

      const empresaId = ordemInicial.empresa_id;

      // Buscar ordem_anterior do recebimento
      let ordemAnterior: string | null = null;
      if (ordemInicial.recebimento_id) {
        const { data: recebimento } = await supabase
          .from('recebimentos')
          .select('ordem_anterior')
          .eq('id', ordemInicial.recebimento_id)
          .maybeSingle();
        ordemAnterior = recebimento?.ordem_anterior || null;
      }

      // Montar cadeia de manutenções
      const historicoCompleto: ManutencaoHistorico[] = [];
      const ordensProcessadas = new Set<string>();

      // Função recursiva para buscar ordens anteriores - FILTRAR POR EMPRESA
      const buscarAnterior = async (numOrdem: string): Promise<void> => {
        if (ordensProcessadas.has(numOrdem)) return;

        const query = supabase
          .from('ordens_servico')
          .select(`
            id,
            numero_ordem,
            cliente_nome,
            equipamento,
            data_entrada,
            data_finalizacao,
            motivo_falha,
            status,
            recebimento_id
          `)
          .ilike('numero_ordem', numOrdem);
        
        // Filtrar por empresa se disponível
        if (empresaId) {
          query.eq('empresa_id', empresaId);
        }

        const { data: ordem } = await query.maybeSingle();

        if (ordem) {
          ordensProcessadas.add(ordem.numero_ordem);

          let ordemAnteriorDaOrdem: string | null = null;
          if (ordem.recebimento_id) {
            const { data: rec } = await supabase
              .from('recebimentos')
              .select('ordem_anterior')
              .eq('id', ordem.recebimento_id)
              .maybeSingle();
            ordemAnteriorDaOrdem = rec?.ordem_anterior || null;
          }

          historicoCompleto.push({
            id: ordem.id,
            numero_ordem: ordem.numero_ordem,
            cliente_nome: ordem.cliente_nome,
            equipamento: ordem.equipamento,
            data_entrada: ordem.data_entrada,
            data_finalizacao: ordem.data_finalizacao,
            motivo_falha: ordem.motivo_falha,
            status: ordem.status,
            ordem_anterior: ordemAnteriorDaOrdem,
            dias_no_servico: null,
            dias_desde_ultima: null,
          });

          if (ordemAnteriorDaOrdem) {
            await buscarAnterior(ordemAnteriorDaOrdem);
          }
        }
      };

      // Função para buscar ordens posteriores - FILTRAR POR EMPRESA
      const buscarPosteriores = async (numOrdem: string): Promise<void> => {
        const recQuery = supabase
          .from('recebimentos')
          .select('id, ordem_anterior, numero_ordem')
          .ilike('ordem_anterior', numOrdem);
        
        if (empresaId) {
          recQuery.eq('empresa_id', empresaId);
        }

        const { data: recebimentos } = await recQuery;

        if (recebimentos && recebimentos.length > 0) {
          for (const rec of recebimentos) {
            if (!ordensProcessadas.has(rec.numero_ordem)) {
              const osQuery = supabase
                .from('ordens_servico')
                .select(`
                  id,
                  numero_ordem,
                  cliente_nome,
                  equipamento,
                  data_entrada,
                  data_finalizacao,
                  motivo_falha,
                  status,
                  recebimento_id
                `)
                .eq('recebimento_id', rec.id);
              
              if (empresaId) {
                osQuery.eq('empresa_id', empresaId);
              }

              const { data: ordem } = await osQuery.maybeSingle();

              if (ordem && !ordensProcessadas.has(ordem.numero_ordem)) {
                ordensProcessadas.add(ordem.numero_ordem);
                historicoCompleto.push({
                  id: ordem.id,
                  numero_ordem: ordem.numero_ordem,
                  cliente_nome: ordem.cliente_nome,
                  equipamento: ordem.equipamento,
                  data_entrada: ordem.data_entrada,
                  data_finalizacao: ordem.data_finalizacao,
                  motivo_falha: ordem.motivo_falha,
                  status: ordem.status,
                  ordem_anterior: rec.ordem_anterior,
                  dias_no_servico: null,
                  dias_desde_ultima: null,
                });

                await buscarPosteriores(ordem.numero_ordem);
              }
            }
          }
        }
      };

      // Adicionar ordem inicial
      historicoCompleto.push({
        id: ordemInicial.id,
        numero_ordem: ordemInicial.numero_ordem,
        cliente_nome: ordemInicial.cliente_nome,
        equipamento: ordemInicial.equipamento,
        data_entrada: ordemInicial.data_entrada,
        data_finalizacao: ordemInicial.data_finalizacao,
        motivo_falha: ordemInicial.motivo_falha,
        status: ordemInicial.status,
        ordem_anterior: ordemAnterior,
        dias_no_servico: null,
        dias_desde_ultima: null,
      });
      ordensProcessadas.add(ordemInicial.numero_ordem);

      // Buscar anteriores
      if (ordemAnterior) {
        await buscarAnterior(ordemAnterior);
      }

      // Buscar posteriores
      await buscarPosteriores(ordemInicial.numero_ordem);

      // Ordenar por data de entrada (mais antiga primeiro)
      historicoCompleto.sort((a, b) => 
        new Date(a.data_entrada).getTime() - new Date(b.data_entrada).getTime()
      );

      // Calcular dias no serviço e dias desde última manutenção
      historicoCompleto.forEach((item, index) => {
        if (item.data_finalizacao) {
          item.dias_no_servico = differenceInDays(
            parseISO(item.data_finalizacao),
            parseISO(item.data_entrada)
          );
        }

        if (index > 0) {
          const ordemAnteriorItem = historicoCompleto[index - 1];
          const dataAnterior = ordemAnteriorItem.data_finalizacao || ordemAnteriorItem.data_entrada;
          item.dias_desde_ultima = differenceInDays(
            parseISO(item.data_entrada),
            parseISO(dataAnterior)
          );
        }
      });

      setHistorico(historicoCompleto);
    } catch (error) {
      console.error('Erro ao buscar histórico:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
      recebido: { label: t('historicoManutencao.received'), variant: "secondary" },
      em_andamento: { label: t('historicoManutencao.inProgress'), variant: "default" },
      aguardando_orcamento: { label: t('historicoManutencao.awaitingQuote'), variant: "outline" },
      aguardando_aprovacao: { label: t('historicoManutencao.awaitingApproval'), variant: "outline" },
      aprovada: { label: t('historicoManutencao.approved'), variant: "default" },
      em_producao: { label: t('historicoManutencao.inProduction'), variant: "default" },
      finalizada: { label: t('historicoManutencao.finished'), variant: "secondary" },
      aguardando_retorno: { label: t('historicoManutencao.awaitingReturn'), variant: "secondary" },
      faturado: { label: t('historicoManutencao.billed'), variant: "secondary" },
      reprovada: { label: t('historicoManutencao.rejected'), variant: "destructive" },
    };
    
    const config = statusMap[status] || { label: status, variant: "outline" as const };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  const getTendencia = () => {
    if (historico.length < 2) return null;
    
    const temposEntreManutenções = historico
      .filter(h => h.dias_desde_ultima !== null)
      .map(h => h.dias_desde_ultima as number);
    
    if (temposEntreManutenções.length < 2) return null;
    
    const ultimo = temposEntreManutenções[temposEntreManutenções.length - 1];
    const penultimo = temposEntreManutenções[temposEntreManutenções.length - 2];
    
    if (ultimo > penultimo) return "aumentando";
    if (ultimo < penultimo) return "diminuindo";
    return "estavel";
  };

  const tendencia = getTendencia();

  // Dados para o gráfico
  const dadosGrafico = historico.map((item) => ({
    name: item.numero_ordem,
    diasEntreManutencoes: item.dias_desde_ultima || 0,
    diasNoServico: item.dias_no_servico || 0,
  }));

  // Dados para o gráfico de motivos de falha
  const failureReasonData = useMemo(() => {
    const counts: Record<string, number> = {};
    
    historico.forEach((item) => {
      const key = findFailureReasonKey(item.motivo_falha);
      counts[key] = (counts[key] || 0) + 1;
    });
    
    return Object.entries(FAILURE_REASONS).map(([key, labels]) => ({
      reason: language === 'pt-BR' ? labels.ptBR : labels.en,
      count: counts[key] || 0,
    }));
  }, [historico, language]);

  const totalWithFailureReason = failureReasonData.reduce((acc, item) => acc + item.count, 0);

  const failureChartConfig: ChartConfig = {
    count: {
      label: language === 'pt-BR' ? "Quantidade" : "Count",
      color: "hsl(var(--primary))",
    },
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wrench className="h-5 w-5" />
            {t('historicoManutencao.title')} - {numeroOrdem}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {loading && (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          )}

          {!loading && historico.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center">
                <AlertTriangle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">{t('historicoManutencao.noHistoryFound')}</p>
              </CardContent>
            </Card>
          )}

          {!loading && historico.length > 0 && (
            <>
              {/* Resumo */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardContent className="pt-4">
                    <div className="text-2xl font-bold">{historico.length}</div>
                    <p className="text-sm text-muted-foreground">{t('historicoManutencao.registeredMaintenances')}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4">
                    <div className="text-2xl font-bold truncate">
                      {historico[0]?.cliente_nome || "-"}
                    </div>
                    <p className="text-sm text-muted-foreground">{t('historicoManutencao.client')}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4">
                    <div className="flex items-center gap-2">
                      {tendencia === "aumentando" && (
                        <>
                          <TrendingUp className="h-6 w-6 text-green-500" />
                          <span className="text-lg font-medium text-green-600">{t('historicoManutencao.timeIncreasing')}</span>
                        </>
                      )}
                      {tendencia === "diminuindo" && (
                        <>
                          <TrendingDown className="h-6 w-6 text-red-500" />
                          <span className="text-lg font-medium text-red-600">{t('historicoManutencao.timeDecreasing')}</span>
                        </>
                      )}
                      {tendencia === "estavel" && (
                        <>
                          <Minus className="h-6 w-6 text-yellow-500" />
                          <span className="text-lg font-medium text-yellow-600">{t('historicoManutencao.timeStable')}</span>
                        </>
                      )}
                      {!tendencia && (
                        <span className="text-lg font-medium text-muted-foreground">-</span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">{t('historicoManutencao.trendBetweenReforms')}</p>
                  </CardContent>
                </Card>
              </div>

              {/* Gráfico */}
              {historico.length > 1 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">{t('historicoManutencao.timeBetweenMaintenances')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={dadosGrafico}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" fontSize={12} />
                        <YAxis fontSize={12} />
                        <Tooltip />
                        <Legend />
                        <Bar 
                          dataKey="diasEntreManutencoes" 
                          name={t('historicoManutencao.daysToReturn')}
                          fill="hsl(var(--primary))"
                        />
                        <Bar 
                          dataKey="diasNoServico" 
                          name={t('historicoManutencao.daysInService')}
                          fill="hsl(var(--muted-foreground))"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}

              {/* Timeline */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">{t('historicoManutencao.maintenanceTimeline')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {historico.map((item) => (
                      <div key={item.id} className="relative pl-6 pb-4 border-l-2 border-muted last:border-l-0">
                        <div className="absolute -left-2 top-0 w-4 h-4 rounded-full bg-primary" />
                        
                        <div className="bg-muted/30 rounded-lg p-4 ml-2">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-bold text-primary">{item.numero_ordem}</span>
                            {getStatusBadge(item.status)}
                          </div>
                          
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                            <div>
                              <span className="text-muted-foreground">{t('historicoManutencao.entry')}:</span>
                              <p className="font-medium">
                                {format(parseISO(item.data_entrada), "dd/MM/yyyy", { locale: dateLocale })}
                              </p>
                            </div>
                            <div>
                              <span className="text-muted-foreground">{t('historicoManutencao.exit')}:</span>
                              <p className="font-medium">
                                {item.data_finalizacao 
                                  ? format(parseISO(item.data_finalizacao), "dd/MM/yyyy", { locale: dateLocale })
                                  : "-"
                                }
                              </p>
                            </div>
                            <div>
                              <span className="text-muted-foreground">{t('historicoManutencao.daysInService')}:</span>
                              <p className="font-medium">
                                {item.dias_no_servico !== null ? `${item.dias_no_servico} ${t('historicoManutencao.days')}` : "-"}
                              </p>
                            </div>
                            <div>
                              <span className="text-muted-foreground">{t('historicoManutencao.daysSinceLast')}:</span>
                              <p className="font-medium">
                                {item.dias_desde_ultima !== null ? `${item.dias_desde_ultima} ${t('historicoManutencao.days')}` : "-"}
                              </p>
                            </div>
                          </div>
                          
                          {item.ordem_anterior && (
                            <p className="text-xs text-muted-foreground mt-2">
                              {t('historicoManutencao.previousOrder')}: {item.ordem_anterior}
                            </p>
                          )}
                          
                          {item.motivo_falha && (
                            <div className="mt-2 p-2 bg-amber-100 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-800">
                              <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">{t('historicoManutencao.failureReason')}:</span>
                              <p className="text-sm text-foreground">{tr(item.motivo_falha)}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Gráfico de Motivos de Falha (Radar) */}
              {totalWithFailureReason > 0 && (
                <Card>
                  <CardHeader className="items-center pb-4">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      {language === 'pt-BR' ? companyUiText("Motivos de Falha") : 'Failure Reasons'}
                      <Badge
                        variant="outline"
                        className="text-primary bg-primary/10 border-none ml-2"
                      >
                        <span>{totalWithFailureReason} {language === 'pt-BR' ? companyUiText("registros") : 'records'}</span>
                      </Badge>
                    </CardTitle>
                    <CardDescription>
                      {language === 'pt-BR' 
                        ? companyUiText("Distribuição dos motivos de falha no histórico") 
                        : 'Distribution of failure reasons in history'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pb-0">
                    <ChartContainer
                      config={failureChartConfig}
                      className="mx-auto aspect-square max-h-[220px]"
                    >
                      <RadarChart data={failureReasonData}>
                        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                        <PolarAngleAxis 
                          dataKey="reason" 
                          tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                        />
                        <PolarGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <Radar
                          stroke="hsl(var(--primary))"
                          dataKey="count"
                          fill="hsl(var(--primary))"
                          fillOpacity={0.3}
                          filter="url(#stroke-line-glow-public)"
                        />
                        <defs>
                          <filter
                            id="stroke-line-glow-public"
                            x="-20%"
                            y="-20%"
                            width="140%"
                            height="140%"
                          >
                            <feGaussianBlur stdDeviation="6" result="blur" />
                            <feComposite in="SourceGraphic" in2="blur" operator="over" />
                          </filter>
                        </defs>
                      </RadarChart>
                    </ChartContainer>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
