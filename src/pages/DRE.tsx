import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState, useMemo, useCallback } from "react";
import { useLancamentosFinanceiros } from "@/hooks/use-lancamentos-financeiros";
import { useCategoriasFinanceiras } from "@/hooks/use-categorias-financeiras";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DetalhesCategoriaDREModal } from "@/components/DetalhesCategoriaDREModal";
import { RefreshButton } from "@/components/RefreshButton";

interface DREItem {
  codigo?: string;
  conta: string;
  valor: number;
  percentual: number;
  tipo: 'categoria_mae' | 'categoria_filha' | 'calculo';
  nivel: number;
  codigoMae?: string;
  categoriaId?: string;
}

export default function DRE() {
  const { lancamentos, loading, refetch: refetchLancamentos } = useLancamentosFinanceiros();
  const { categorias, refetch: refetchCategorias } = useCategoriasFinanceiras();
  
  const [filtrosDRE, setFiltrosDRE] = useState<{
    ano: string;
    meses: string[];
    clientes: string[];
    fornecedores: string[];
  }>({
    ano: new Date().getFullYear().toString(),
    meses: [(new Date().getMonth() + 1).toString().padStart(2, '0')],
    clientes: [],
    fornecedores: [],
  });
  const [buscaCliente, setBuscaCliente] = useState("");
  const [buscaFornecedor, setBuscaFornecedor] = useState("");

  const MESES = [
    { v: "01", l: "Janeiro" }, { v: "02", l: "Fevereiro" }, { v: "03", l: "Março" },
    { v: "04", l: "Abril" }, { v: "05", l: "Maio" }, { v: "06", l: "Junho" },
    { v: "07", l: "Julho" }, { v: "08", l: "Agosto" }, { v: "09", l: "Setembro" },
    { v: "10", l: "Outubro" }, { v: "11", l: "Novembro" }, { v: "12", l: "Dezembro" },
  ];

  const toggleFiltroLista = (chave: 'meses' | 'clientes' | 'fornecedores', valor: string) => {
    setFiltrosDRE(prev => ({
      ...prev,
      [chave]: prev[chave].includes(valor)
        ? prev[chave].filter(v => v !== valor)
        : [...prev[chave], valor],
    }));
  };

  // Listas de clientes e fornecedores derivadas dos lançamentos
  const listaClientes = useMemo(() => {
    const set = new Set<string>();
    lancamentos.forEach(l => {
      if (l.tipo === 'entrada' && l.fornecedorCliente) set.add(l.fornecedorCliente);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lancamentos]);

  const listaFornecedores = useMemo(() => {
    const set = new Set<string>();
    lancamentos.forEach(l => {
      if (l.tipo === 'saida' && l.fornecedorCliente) set.add(l.fornecedorCliente);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lancamentos]);

  const [categoriasExpandidas, setCategoriasExpandidas] = useState<Set<string>>(new Set());
  const [modalDetalhes, setModalDetalhes] = useState<{
    open: boolean;
    categoria: { codigo?: string; nome: string; valor: number } | null;
    categoriaIds: string[];
  }>({ open: false, categoria: null, categoriaIds: [] });

  const toggleCategoria = (codigo: string) => {
    setCategoriasExpandidas(prev => {
      const newSet = new Set(prev);
      if (newSet.has(codigo)) {
        newSet.delete(codigo);
      } else {
        newSet.add(codigo);
      }
      return newSet;
    });
  };

  // Calcular DRE hierárquico baseado nas categorias cadastradas
  const dreData = useMemo(() => {
    const resultado: DREItem[] = [];

    console.log('🔍 DRE Debug - Total de lançamentos:', lancamentos.length);
    console.log('🔍 DRE Debug - Filtros:', filtrosDRE);
    console.log('🔍 DRE Debug - Categorias disponíveis:', categorias);

    // Filtrar lançamentos usando lógica híbrida de competência:
    // - Recorrências: usa data_esperada (quando a despesa/receita deve ser reconhecida)
    // - Lançamentos simples: usa data_emissao (quando foi efetivamente registrada)
    const lancamentosFiltrados = lancamentos.filter(l => {
      // Excluir transferências entre contas do DRE
      if (l.tipo === 'transferencia') return false;
      
      // Excluir parcelas (lançamentos com lancamentoPaiId preenchido)
      if (l.lancamentoPaiId) return false;
      
      // Determinar qual data usar baseado se é recorrência
      const ehRecorrencia = !!l.frequenciaRepeticao;
      const dataReferencia = ehRecorrencia ? l.dataEsperada : l.dataEmissao;
      
      // Validar se a data de referência existe
      if (!dataReferencia) return false;
      
      const data = new Date(dataReferencia);
      const ano = data.getFullYear().toString();
      const mes = (data.getMonth() + 1).toString().padStart(2, '0');
      if (ano !== filtrosDRE.ano) return false;
      if (filtrosDRE.meses.length > 0 && !filtrosDRE.meses.includes(mes)) return false;
      // Filtros de cliente/fornecedor
      if (l.tipo === 'entrada' && filtrosDRE.clientes.length > 0) {
        if (!l.fornecedorCliente || !filtrosDRE.clientes.includes(l.fornecedorCliente)) return false;
      }
      if (l.tipo === 'saida' && filtrosDRE.fornecedores.length > 0) {
        if (!l.fornecedorCliente || !filtrosDRE.fornecedores.includes(l.fornecedorCliente)) return false;
      }
      return true;
    });

    console.log('✅ DRE Debug - Lançamentos filtrados:', lancamentosFiltrados.length);
    console.log('✅ DRE Debug - Lançamentos filtrados detalhes:', lancamentosFiltrados);

    // Calcular total de receitas (para base do percentual)
    const totalReceitas = lancamentosFiltrados
      .filter(l => l.tipo === 'entrada')
      .reduce((acc, l) => acc + l.valor, 0);

    // Função para obter categoria por ID
    const getCategoriaById = (id: string) => categorias.find(c => c.id === id);

    // Função para calcular valor de uma categoria
    // O sinal segue o TIPO do lançamento (entrada/saída), não a categoria,
    // evitando que um lançamento alterado de entrada para saída continue somando no sentido antigo.
    const calcularValorCategoria = (categoriaId: string, natureza: 'entrada' | 'saida'): number => {
      return lancamentosFiltrados
        .filter(l => l.categoriaId === categoriaId)
        .reduce((acc, l) => acc + (l.tipo === natureza ? l.valor : -l.valor), 0);
    };

    // Função auxiliar para adicionar categoria mãe por código (SEMPRE adiciona, mesmo com valor zero)
    const adicionarCategoriaPorCodigo = (codigo: string): number => {
      const natureza: 'entrada' | 'saida' = codigo === '1' || codigo === '5' ? 'entrada' : 'saida';
      const categoriaMae = categorias.find(c => c.tipo === 'mae' && c.codigo === codigo);
      if (!categoriaMae) return 0;

      const categoriasFilhas = categorias.filter(c => c.tipo === 'filha' && c.categoriaMaeId === categoriaMae.id);
      let totalMae = 0;

      // Calcular valor dos lançamentos diretos na categoria mãe
      const valorDiretoMae = calcularValorCategoria(categoriaMae.id, natureza);
      totalMae += valorDiretoMae;

      // Sempre adicionar a categoria mãe primeiro
      const indexMae = resultado.length;
      resultado.push({
        codigo: categoriaMae.codigo,
        conta: categoriaMae.nome,
        valor: 0, // Será atualizado depois
        percentual: 0,
        tipo: 'categoria_mae',
        nivel: 1,
        categoriaId: categoriaMae.id
      });

      // Adicionar todas as filhas (mesmo com valor zero)
      categoriasFilhas.forEach(filha => {
        const valorFilha = calcularValorCategoria(filha.id, natureza);
        totalMae += valorFilha;
        
        resultado.push({
          codigo: filha.codigo,
          conta: filha.nome,
          valor: valorFilha,
          percentual: totalReceitas > 0 ? (valorFilha / totalReceitas) * 100 : 0,
          tipo: 'categoria_filha',
          nivel: 2,
          codigoMae: categoriaMae.codigo,
          categoriaId: filha.id
        });
      });

      // Se houver lançamentos diretos na categoria mãe (sem subcategoria), adicionar linha
      if (valorDiretoMae !== 0) {
        resultado.push({
          codigo: `${categoriaMae.codigo}.0`,
          conta: `Outros - ${categoriaMae.nome}`,
          valor: valorDiretoMae,
          percentual: totalReceitas > 0 ? (valorDiretoMae / totalReceitas) * 100 : 0,
          tipo: 'categoria_filha',
          nivel: 2,
          codigoMae: categoriaMae.codigo,
          categoriaId: categoriaMae.id
        });
      }

      // Atualizar valor da categoria mãe
      resultado[indexMae].valor = totalMae;
      resultado[indexMae].percentual = totalReceitas > 0 ? (totalMae / totalReceitas) * 100 : 0;

      return totalMae;
    };

    // 1. RECEITAS OPERACIONAIS (Código 1)
    const receitasOperacionais = adicionarCategoriaPorCodigo('1');

    // 2. CUSTOS VARIÁVEIS (Código 2)
    const custosVariaveis = adicionarCategoriaPorCodigo('2');

    // 3. MARGEM DE CONTRIBUIÇÃO
    const margemContribuicao = receitasOperacionais - custosVariaveis;
    resultado.push({
      conta: '(=) MARGEM DE CONTRIBUIÇÃO',
      valor: margemContribuicao,
      percentual: totalReceitas > 0 ? (margemContribuicao / totalReceitas) * 100 : 0,
      tipo: 'calculo',
      nivel: 0
    });

    // 4. DESPESAS FIXAS (Código 3)
    const despesasFixas = adicionarCategoriaPorCodigo('3');

    // 5. LUCRO ANTES DOS INVESTIMENTOS
    const lucroAntesInvestimentos = margemContribuicao - despesasFixas;
    resultado.push({
      conta: '(=) LUCRO ANTES DOS INVESTIMENTOS',
      valor: lucroAntesInvestimentos,
      percentual: totalReceitas > 0 ? (lucroAntesInvestimentos / totalReceitas) * 100 : 0,
      tipo: 'calculo',
      nivel: 0
    });

    // 6. INVESTIMENTOS (Código 4)
    const investimentos = adicionarCategoriaPorCodigo('4');

    // 7. LUCRO OPERACIONAL
    const lucroOperacional = lucroAntesInvestimentos - investimentos;
    resultado.push({
      conta: '(=) LUCRO OPERACIONAL',
      valor: lucroOperacional,
      percentual: totalReceitas > 0 ? (lucroOperacional / totalReceitas) * 100 : 0,
      tipo: 'calculo',
      nivel: 0
    });

    // 8. RECEITAS NÃO OPERACIONAIS (Código 5)
    const receitasNaoOperacionais = adicionarCategoriaPorCodigo('5');

    // 9. SAÍDAS NÃO OPERACIONAIS (Código 6)
    const saidasNaoOperacionais = adicionarCategoriaPorCodigo('6');

    // 10. LUCRO LÍQUIDO
    const lucroLiquido = lucroOperacional + receitasNaoOperacionais - saidasNaoOperacionais;
    resultado.push({
      conta: '(=) LUCRO LÍQUIDO',
      valor: lucroLiquido,
      percentual: totalReceitas > 0 ? (lucroLiquido / totalReceitas) * 100 : 0,
      tipo: 'calculo',
      nivel: 0
    });

    return resultado;
  }, [lancamentos, filtrosDRE, categorias]);

  const dreDataFiltrado = useMemo(() => {
    return dreData.filter(item => {
      // Sempre mostrar cálculos e categorias mães
      if (item.tipo === 'calculo' || item.tipo === 'categoria_mae') {
        return true;
      }
      
      // Mostrar filhas apenas se a mãe estiver expandida
      if (item.tipo === 'categoria_filha' && item.codigoMae) {
        return categoriasExpandidas.has(item.codigoMae);
      }
      
      return true;
    });
  }, [dreData, categoriasExpandidas]);

  const totalReceitas = useMemo(() => {
    const lancamentosFiltrados = lancamentos.filter(l => {
      if (l.tipo !== 'entrada') return false;
      const ehRecorrencia = !!l.frequenciaRepeticao;
      const dataReferencia = ehRecorrencia ? l.dataEsperada : l.dataEmissao;
      if (!dataReferencia) return false;
      const data = new Date(dataReferencia);
      const ano = data.getFullYear().toString();
      const mes = (data.getMonth() + 1).toString().padStart(2, '0');
      if (ano !== filtrosDRE.ano) return false;
      if (filtrosDRE.meses.length > 0 && !filtrosDRE.meses.includes(mes)) return false;
      if (filtrosDRE.clientes.length > 0) {
        if (!l.fornecedorCliente || !filtrosDRE.clientes.includes(l.fornecedorCliente)) return false;
      }
      return true;
    });
    return lancamentosFiltrados.reduce((acc, l) => acc + l.valor, 0);
  }, [lancamentos, filtrosDRE]);

  const margemContribuicao = dreData.find(d => d.conta === "(=) MARGEM DE CONTRIBUIÇÃO")?.valor || 0;
  const lucroAntesInvestimentos = dreData.find(d => d.conta === "(=) LUCRO ANTES DOS INVESTIMENTOS")?.valor || 0;
  const lucroOperacional = dreData.find(d => d.conta === "(=) LUCRO OPERACIONAL")?.valor || 0;
  const lucroLiquido = dreData.find(d => d.conta === "(=) LUCRO LÍQUIDO")?.valor || 0;

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { 
      style: 'currency', 
      currency: 'BRL' 
    });
  };

  const getDreRowStyle = (tipo: string) => {
    switch (tipo) {
      case 'categoria_mae':
        return "font-semibold bg-muted/50";
      case 'calculo':
        return "font-bold bg-primary/10 text-primary";
      case 'categoria_filha':
        return "";
      default:
        return "";
    }
  };

  const getDreValueStyle = (value: number, tipo: string) => {
    if (tipo === 'calculo') return "text-primary font-bold";
    if (tipo === 'categoria_mae') return "font-semibold";
    return "";
  };

  // Função para obter lançamentos filtrados do período
  const lancamentosFiltradosPeriodo = useMemo(() => {
    return lancamentos.filter(l => {
      if (l.tipo === 'transferencia') return false;
      if (l.lancamentoPaiId) return false;
      
      const ehRecorrencia = !!l.frequenciaRepeticao;
      const dataReferencia = ehRecorrencia ? l.dataEsperada : l.dataEmissao;
      
      if (!dataReferencia) return false;
      
      const data = new Date(dataReferencia);
      const ano = data.getFullYear().toString();
      const mes = (data.getMonth() + 1).toString().padStart(2, '0');
      if (ano !== filtrosDRE.ano) return false;
      if (filtrosDRE.meses.length > 0 && !filtrosDRE.meses.includes(mes)) return false;
      if (l.tipo === 'entrada' && filtrosDRE.clientes.length > 0) {
        if (!l.fornecedorCliente || !filtrosDRE.clientes.includes(l.fornecedorCliente)) return false;
      }
      if (l.tipo === 'saida' && filtrosDRE.fornecedores.length > 0) {
        if (!l.fornecedorCliente || !filtrosDRE.fornecedores.includes(l.fornecedorCliente)) return false;
      }
      return true;
    });
  }, [lancamentos, filtrosDRE]);

  // Função para abrir modal com detalhes da categoria
  const handleClickValor = useCallback((item: DREItem) => {
    if (item.tipo === 'calculo' || !item.categoriaId) return;

    // Se for categoria mãe, incluir todas as filhas
    let categoriaIds: string[] = [];
    if (item.tipo === 'categoria_mae') {
      const categoriaMae = categorias.find(c => c.id === item.categoriaId);
      if (categoriaMae) {
        const filhas = categorias
          .filter(c => c.categoriaMaeId === categoriaMae.id)
          .map(c => c.id);
        categoriaIds = [categoriaMae.id, ...filhas];
      }
    } else {
      categoriaIds = [item.categoriaId];
    }

    setModalDetalhes({
      open: true,
      categoria: {
        codigo: item.codigo,
        nome: item.conta,
        valor: item.valor
      },
      categoriaIds
    });
  }, [categorias]);

  // Lançamentos para o modal de detalhes
  const lancamentosModal = useMemo(() => {
    if (!modalDetalhes.open || modalDetalhes.categoriaIds.length === 0) return [];
    
    return lancamentosFiltradosPeriodo
      .filter(l => l.categoriaId && modalDetalhes.categoriaIds.includes(l.categoriaId))
      .map(l => {
        const dataRef = l.frequenciaRepeticao ? l.dataEsperada : l.dataEmissao;
        return {
          id: l.id,
          descricao: l.descricao,
          valor: l.valor,
          data: dataRef instanceof Date ? dataRef.toISOString() : String(dataRef),
          fornecedorCliente: l.fornecedorCliente,
          contaBancaria: l.contaBancaria,
          pago: l.pago
        };
      });
  }, [lancamentosFiltradosPeriodo, modalDetalhes]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground"><CompanyText text={"DRE"} /></h1>
            <p className="text-muted-foreground"><CompanyText text={"Demonstração do Resultado do Exercício"} /></p>
          </div>
          <RefreshButton onRefresh={async () => { await Promise.all([refetchLancamentos(), refetchCategorias()]); }} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base"><CompanyText text={"Filtros"} /></CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium"><CompanyText text={"Ano"} /></label>
                <Select value={filtrosDRE.ano} onValueChange={(value) => setFiltrosDRE({ ...filtrosDRE, ano: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2023">2023</SelectItem>
                    <SelectItem value="2024">2024</SelectItem>
                    <SelectItem value="2025">2025</SelectItem>
                    <SelectItem value="2026">2026</SelectItem>
                    <SelectItem value="2027">2027</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium"><CompanyText text={"Meses"} /></label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-between">
                      <span className="truncate">
                        {filtrosDRE.meses.length === 0
                          ? companyUiText("Todos os meses")
                          : filtrosDRE.meses.length === 12
                            ? companyUiText("Todos os meses")
                            : filtrosDRE.meses
                                .slice()
                                .sort()
                                .map(m => MESES.find(x => x.v === m)?.l)
                                .join(", ")}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50 ml-2 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-2" align="start">
                    <div className="flex justify-between mb-2 gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setFiltrosDRE(p => ({ ...p, meses: MESES.map(m => m.v) }))}><CompanyText text={"Todos"} /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setFiltrosDRE(p => ({ ...p, meses: [] }))}><CompanyText text={"Limpar"} /></Button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 max-h-64 overflow-y-auto">
                      {MESES.map(m => (
                        <label key={m.v} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-accent cursor-pointer">
                          <Checkbox
                            checked={filtrosDRE.meses.includes(m.v)}
                            onCheckedChange={() => toggleFiltroLista('meses', m.v)}
                          />
                          <span className="text-sm">{m.l}</span>
                        </label>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium"><CompanyText text={"Clientes"} /></label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-between">
                      <span className="truncate">
                        {filtrosDRE.clientes.length === 0
                          ? companyUiText("Todos os clientes")
                          : companyUiFormat("{{0}} selecionado(s)", [filtrosDRE.clientes.length])}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50 ml-2 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-2" align="start">
                    <Input
                      placeholder={companyUiText("Buscar cliente...")}
                      value={buscaCliente}
                      onChange={e => setBuscaCliente(e.target.value)}
                      className="mb-2"
                    />
                    <div className="flex justify-between mb-2 gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setFiltrosDRE(p => ({ ...p, clientes: listaClientes }))}><CompanyText text={"Todos"} /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setFiltrosDRE(p => ({ ...p, clientes: [] }))}><CompanyText text={"Limpar"} /></Button>
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-1">
                      {listaClientes
                        .filter(c => c.toLowerCase().includes(buscaCliente.toLowerCase()))
                        .map(c => (
                          <label key={c} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-accent cursor-pointer">
                            <Checkbox
                              checked={filtrosDRE.clientes.includes(c)}
                              onCheckedChange={() => toggleFiltroLista('clientes', c)}
                            />
                            <span className="text-sm truncate">{c}</span>
                          </label>
                        ))}
                      {listaClientes.length === 0 && (
                        <p className="text-xs text-muted-foreground p-2"><CompanyText text={"Nenhum cliente encontrado"} /></p>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium"><CompanyText text={"Fornecedores"} /></label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-between">
                      <span className="truncate">
                        {filtrosDRE.fornecedores.length === 0
                          ? companyUiText("Todos os fornecedores")
                          : companyUiFormat("{{0}} selecionado(s)", [filtrosDRE.fornecedores.length])}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50 ml-2 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-2" align="start">
                    <Input
                      placeholder={companyUiText("Buscar fornecedor...")}
                      value={buscaFornecedor}
                      onChange={e => setBuscaFornecedor(e.target.value)}
                      className="mb-2"
                    />
                    <div className="flex justify-between mb-2 gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setFiltrosDRE(p => ({ ...p, fornecedores: listaFornecedores }))}><CompanyText text={"Todos"} /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setFiltrosDRE(p => ({ ...p, fornecedores: [] }))}><CompanyText text={"Limpar"} /></Button>
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-1">
                      {listaFornecedores
                        .filter(f => f.toLowerCase().includes(buscaFornecedor.toLowerCase()))
                        .map(f => (
                          <label key={f} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-accent cursor-pointer">
                            <Checkbox
                              checked={filtrosDRE.fornecedores.includes(f)}
                              onCheckedChange={() => toggleFiltroLista('fornecedores', f)}
                            />
                            <span className="text-sm truncate">{f}</span>
                          </label>
                        ))}
                      {listaFornecedores.length === 0 && (
                        <p className="text-xs text-muted-foreground p-2"><CompanyText text={"Nenhum fornecedor encontrado"} /></p>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium"><CompanyText text={"Total Receitas"} /></CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-sm text-muted-foreground"><CompanyText text={"Carregando..."} /></div>
              ) : (
                <>
                  <div className="text-2xl font-bold text-green-600">
                    {formatCurrency(totalReceitas)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    {filtrosDRE.meses.length === 0 || filtrosDRE.meses.length === 12
                      ? filtrosDRE.ano
                      : `${filtrosDRE.meses.slice().sort().join(",")}/${filtrosDRE.ano}`}
                  </Badge>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium"><CompanyText text={"Margem de Contribuição"} /></CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-sm text-muted-foreground"><CompanyText text={"Carregando..."} /></div>
              ) : (
                <>
                  <div className="text-2xl font-bold">
                    {formatCurrency(margemContribuicao)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Margem:"} /> {totalReceitas > 0 ? ((margemContribuicao / totalReceitas) * 100).toFixed(1) : 0}%
                  </Badge>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium"><CompanyText text={"Lucro Líquido"} /></CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-sm text-muted-foreground"><CompanyText text={"Carregando..."} /></div>
              ) : (
                <>
                  <div className="text-2xl font-bold text-primary">
                    {formatCurrency(lucroLiquido)}
                  </div>
                  <Badge variant="outline" className="text-xs mt-1">
                    
                    <CompanyText text={"Margem:"} /> {totalReceitas > 0 ? ((lucroLiquido / totalReceitas) * 100).toFixed(1) : 0}%
                  </Badge>
                </>
              )}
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
                  <TableHead><CompanyText text={"Código"} /></TableHead>
                  <TableHead><CompanyText text={"Conta"} /></TableHead>
                  <TableHead className="text-right"><CompanyText text={"Valor"} /></TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      
                      <CompanyText text={"Carregando dados..."} />
                    </TableCell>
                  </TableRow>
                ) : (
                  dreDataFiltrado.map((item, index) => (
                    <TableRow key={index} className={getDreRowStyle(item.tipo)}>
                      <TableCell className="font-mono text-sm">
                        {item.codigo || ''}
                      </TableCell>
                      <TableCell>
                        <div 
                          className={cn(
                            "flex items-center gap-2",
                            item.nivel === 0 && "font-bold",
                            item.nivel === 1 && "pl-6 font-semibold cursor-pointer hover:opacity-70",
                            item.nivel === 2 && "pl-12"
                          )}
                          onClick={() => item.tipo === 'categoria_mae' && item.codigo && toggleCategoria(item.codigo)}
                        >
                          {item.tipo === 'categoria_mae' && item.codigo && (
                            categoriasExpandidas.has(item.codigo) 
                              ? <ChevronDown className="h-4 w-4" />
                              : <ChevronRight className="h-4 w-4" />
                          )}
                          <span>{item.conta}</span>
                        </div>
                      </TableCell>
                      <TableCell className={cn("text-right", getDreValueStyle(item.valor, item.tipo))}>
                        <span 
                          className={cn(
                            item.tipo !== 'calculo' && item.categoriaId && "cursor-pointer hover:underline hover:text-primary"
                          )}
                          onClick={() => handleClickValor(item)}
                        >
                          {formatCurrency(item.valor)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {item.percentual.toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <DetalhesCategoriaDREModal
        open={modalDetalhes.open}
        onOpenChange={(open) => setModalDetalhes(prev => ({ ...prev, open }))}
        categoria={modalDetalhes.categoria}
        lancamentos={lancamentosModal}
      />
    </AppLayout>
  );
}
