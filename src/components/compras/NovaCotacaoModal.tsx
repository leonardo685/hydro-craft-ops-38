import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { toast } from "sonner";
import { hasFiscalBilling } from "@/lib/company-features";
import { hasPendingEnglishTranslation, hasFailedEnglishTranslation } from "@/lib/automatic-english";
import { toggleAllSelection } from "@/lib/purchasing-selection";
import { Plus, Trash2, Search } from "lucide-react";

interface Props {
  cotacaoId?: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: () => void;
}

interface ItemForm {
  id?: string;
  descricao: string;
  quantidade: number;
  unidade: string;
  ordem_servico_id?: string | null;
}

interface FornecedorRow {
  id: string;
  nome: string;
  email_cotacao: string | null;
  email: string | null;
  whatsapp: string | null;
  telefone: string | null;
  prazo_pagamento_padrao_dias: number | null;
}

interface OrdemRow {
  id: string;
  numero_ordem: string;
  cliente_nome: string | null;
  equipamento: string | null;
  pecas: { descricao: string; quantidade: number; unidade: string }[];
}

export function NovaCotacaoModal({ open, onOpenChange, onCreated, cotacaoId }: Props) {
  const { empresaAtual } = useEmpresa();
  const en = !hasFiscalBilling(empresaAtual?.nome);
  const text = (english: string, portuguese: string) => en ? english : portuguese;
  const [observacoes, setObservacoes] = useState("");
  const [prazoResposta, setPrazoResposta] = useState("");
  const [itens, setItens] = useState<ItemForm[]>([]);
  const [fornecedores, setFornecedores] = useState<FornecedorRow[]>([]);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [filtroForn, setFiltroForn] = useState("");
  const [ordens, setOrdens] = useState<OrdemRow[]>([]);
  const [ordemSelecionada, setOrdemSelecionada] = useState<string>("");
  const [itensCotados, setItensCotados] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !empresaAtual?.id) return;
    reset();
    (async () => {
      const [forn, comp, cotados] = await Promise.all([
        supabase
          .from("fornecedores")
          .select("id, nome, email_cotacao, email, whatsapp, telefone, prazo_pagamento_padrao_dias")
          .eq("empresa_id", empresaAtual.id)
          .order("nome"),
        supabase
          .from("compras")
          .select("ordens_servico!inner(id, numero_ordem, cliente_nome, equipamento, status, pecas_necessarias, usinagem_necessaria)")
          .eq("empresa_id", empresaAtual.id)
          .in("status", ["aprovado", "cotando"]),
        supabase
          .from("cotacao_itens")
          .select("ordem_servico_id, descricao, cotacoes!inner(empresa_id)")
          .eq("cotacoes.empresa_id", empresaAtual.id)
          .not("ordem_servico_id", "is", null),
      ]);
      setFornecedores((forn.data as any) || []);
      const cotadosSet = new Set<string>();
      ((cotados.data as any[]) || []).forEach((ci) => {
        if (ci.ordem_servico_id && ci.descricao) {
          cotadosSet.add(`${ci.ordem_servico_id}|${ci.descricao.trim().toLowerCase()}`);
        }
      });
      setItensCotados(cotadosSet);
      const ords: OrdemRow[] = [];
      ((comp.data as any[]) || []).forEach((c) => {
        const os = c.ordens_servico;
        if (!os) return;
        const pecas: { descricao: string; quantidade: number; unidade: string }[] = [];
        (os.pecas_necessarias || []).forEach((p: any) => {
          pecas.push({
            descricao: p.peca || p.descricao || p.nome || "Peça",
            quantidade: Number(p.quantidade || 1),
            unidade: p.unidade || "un",
          });
        });
        ords.push({
          id: os.id,
          numero_ordem: os.numero_ordem,
          cliente_nome: os.cliente_nome,
          equipamento: os.equipamento,
          pecas,
        });
      });
      ords.sort((a, b) => a.numero_ordem.localeCompare(b.numero_ordem));
      setOrdens(ords);
      if (cotacaoId) {
        const { data: cot, error } = await supabase.from("cotacoes").select("id,observacoes,prazo_resposta,cotacao_itens(*),cotacao_fornecedores!cotacao_fornecedores_cotacao_id_fkey(fornecedor_id)").eq("empresa_id", empresaAtual.id).eq("id", cotacaoId).single();
        if (error || !cot) { toast.error(text("Unable to load quotation", "Não foi possível carregar cotação")); onOpenChange(false); return; }
        setObservacoes(cot.observacoes || "");
        setPrazoResposta(cot.prazo_resposta?.slice(0,10) || "");
        setItens(cot.cotacao_itens as ItemForm[]);
        setSelecionados(new Set(cot.cotacao_fornecedores.map(f => f.fornecedor_id).filter(Boolean)));
      }
    })();
  }, [open, empresaAtual?.id, cotacaoId]);

  const reset = () => {
    setObservacoes("");
    setPrazoResposta("");
    setItens([]);
    setSelecionados(new Set());
    setFiltroForn("");
    setOrdemSelecionada("");
  };

  const addItem = (i: Partial<ItemForm>) => {
    setItens((prev) => [
      ...prev,
      {
        descricao: i.descricao || "",
        quantidade: i.quantidade || 1,
        unidade: i.unidade || "un",
        ordem_servico_id: i.ordem_servico_id || null,
      },
    ]);
  };

  const selecionarOrdem = (ordemId: string) => {
    setOrdemSelecionada(ordemId);
    const ord = ordens.find((o) => o.id === ordemId);
    if (!ord) {
      setItens([]);
      return;
    }
    setItens(
      ord.pecas.map((p) => ({
        descricao: p.descricao,
        quantidade: p.quantidade,
        unidade: p.unidade,
        ordem_servico_id: ordemId,
      })),
    );
  };

  const isPecaSelecionada = (ordemId: string, descricao: string) =>
    itens.some((i) => i.ordem_servico_id === ordemId && i.descricao === descricao);

  const togglePeca = (ordemId: string, p: { descricao: string; quantidade: number; unidade: string }) => {
    setItens((prev) => {
      const exists = prev.some((i) => i.ordem_servico_id === ordemId && i.descricao === p.descricao);
      if (exists) {
        return prev.filter((i) => !(i.ordem_servico_id === ordemId && i.descricao === p.descricao));
      }
      return [...prev, { descricao: p.descricao, quantidade: p.quantidade, unidade: p.unidade, ordem_servico_id: ordemId }];
    });
  };

  const removeItem = (idx: number) => setItens((prev) => prev.filter((_, i) => i !== idx));

  const toggleForn = (id: string) => {
    setSelecionados((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const handleSalvar = async () => {
    if (!empresaAtual?.id) return;
    if (hasPendingEnglishTranslation() || hasFailedEnglishTranslation()) return toast.error(text("Wait for text translation to finish or retry the field", "Aguarde a tradução ou tente novamente"));
    if (itens.some(i => !Number.isFinite(i.quantidade) || i.quantidade <= 0)) return toast.error(text("Quantities must be greater than zero", "As quantidades devem ser maiores que zero"));
    if (itens.length === 0) return toast.error(companyUiText("Adicione pelo menos um item"));
    if (selecionados.size > 30 || itens.length > 200) return toast.error(text("Choose up to 30 suppliers and 200 items", "Escolha até 30 fornecedores e 200 itens"));
    if (selecionados.size === 0) return toast.error(companyUiText("Selecione pelo menos um fornecedor"));
    if (itens.some((i) => !i.descricao.trim())) return toast.error(companyUiText("Preencha a descrição de todos os itens"));

    setSaving(true);
    try {
      const { error } = await supabase.rpc("salvar_cotacao_compra", {
        p_empresa_id: empresaAtual.id, p_id: cotacaoId || null,
        p_observacoes: observacoes || null, p_prazo: prazoResposta || null,
        p_itens: itens.map(i => ({ ...i })) as any, p_fornecedores: [...selecionados],
      });
      if (error) throw error;
      toast.success(text(cotacaoId ? "Quotation saved" : "Quotation created", cotacaoId ? "Cotação salva" : "Cotação criada"));
      reset();
      onOpenChange(false);
      onCreated?.();
    } catch (err: any) {
      toast.error(text("Unable to save quotation: ", "Erro ao salvar cotação: ") + err.message);
    } finally {
      setSaving(false);
    }
  };

  const fornFiltrados = fornecedores.filter((f) =>
    f.nome.toLowerCase().includes(filtroForn.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{text(cotacaoId ? "Edit quotation" : "New quotation", cotacaoId ? "Editar cotação" : "Nova Cotação")}</DialogTitle>
          {cotacaoId && <p className="text-sm text-muted-foreground">{text("Edits do not email suppliers or change service orders. Removing an item or supplier removes its responses. Send the updated request separately.", "Editar não envia e-mails nem altera ordens. Remover item ou fornecedor remove suas respostas. Envie o pedido atualizado separadamente.")}</p>}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-4 -mr-2">
          <div className="space-y-6">
            {/* Dados básicos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label><CompanyText text={"Prazo para resposta"} /></Label>
                <Input type="date" value={prazoResposta} onChange={(e) => setPrazoResposta(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label><CompanyText text={"Observações"} /></Label>
                <Textarea
                  maxLength={3000}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder={companyUiText("Informações adicionais ao fornecedor (entrega, qualidade, etc.)")}
                  rows={2}
                />
              </div>
            </div>

            {/* Itens */}
            <div>
              <div className="mb-3">
                <Label className="text-base"><CompanyText text={"Ordem de serviço"} /></Label>
                <Select value={ordemSelecionada} onValueChange={selecionarOrdem}>
                  <SelectTrigger>
                    <SelectValue placeholder={ordens.length === 0 ? companyUiText("Nenhuma ordem em aberto") : companyUiText("Selecione uma ordem")} />
                  </SelectTrigger>
                  <SelectContent>
                    {ordens.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.numero_ordem} — {o.cliente_nome || "Sem cliente"} ({o.pecas.length}  <CompanyText text={"itens)"} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {ordemSelecionada && <Button size="sm" variant="outline" className="mt-2" onClick={() => {
                  const parts = ordens.find(o => o.id === ordemSelecionada)?.pecas || [];
                  const all = parts.every(p => isPecaSelecionada(ordemSelecionada, p.descricao));
                  setItens(prev => all ? prev.filter(i => i.ordem_servico_id !== ordemSelecionada) : [...prev, ...parts.filter(p => !isPecaSelecionada(ordemSelecionada,p.descricao)).map(p => ({...p,ordem_servico_id:ordemSelecionada}))]);
                }}>{text("Select all parts / clear", "Selecionar todas as peças / limpar")}</Button>}
                {ordemSelecionada && (
                  <div className="mt-3 border rounded-md divide-y">
                    {(ordens.find((o) => o.id === ordemSelecionada)?.pecas || []).length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        
                        <CompanyText text={"Esta ordem não tem itens. Adicione manualmente abaixo."} />
                      </p>
                    ) : (
                      (ordens.find((o) => o.id === ordemSelecionada)?.pecas || []).map((p, i) => {
                        const cotado = itensCotados.has(`${ordemSelecionada}|${p.descricao.trim().toLowerCase()}`);
                        const selecionado = isPecaSelecionada(ordemSelecionada, p.descricao);
                        return (
                          <label
                            key={i}
                            className="flex items-center gap-3 px-3 py-2 hover:bg-muted cursor-pointer"
                          >
                            <Checkbox
                              checked={selecionado}
                              onCheckedChange={() => togglePeca(ordemSelecionada, p)}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm flex items-center gap-2 flex-wrap">
                                <span className="truncate">{p.descricao}</span>
                                {cotado && (
                                  <Badge variant="secondary" className="text-[10px]">
                                    
                                    <CompanyText text={"já cotado"} />
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {p.quantidade} {p.unidade}
                              </div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between mb-2">
                <Label className="text-base"><CompanyText text={"Itens da cotação ("} />{itens.length})</Label>
                <Button size="sm" variant="outline" onClick={() => addItem({ ordem_servico_id: ordemSelecionada || null })}>
                  <Plus className="h-4 w-4 mr-1" />  <CompanyText text={"Item manual"} />
                </Button>
              </div>

              <div className="space-y-2">
                {itens.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-6 border rounded-md">
                    
                    <CompanyText text={"Selecione uma ordem acima para carregar seus itens, ou adicione um item manual."} />
                  </p>
                )}
                {itens.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-end border rounded-md p-2">
                    <div className="col-span-7">
                      <Label className="text-xs"><CompanyText text={"Descrição"} /></Label>
                      <Input
                        aria-label={text("Item description", "Descrição do item")}
                        maxLength={2000}
                        value={it.descricao}
                        onChange={(e) => {
                          const v = e.target.value;
                          setItens((prev) => prev.map((p, i) => (i === idx ? { ...p, descricao: v } : p)));
                        }}
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs"><CompanyText text={"Qtd"} /></Label>
                      <Input
                        type="number"
                        min={0}
                        value={it.quantidade}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setItens((prev) => prev.map((p, i) => (i === idx ? { ...p, quantidade: v } : p)));
                        }}
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs"><CompanyText text={"Unid."} /></Label>
                      <Input
                        value={it.unidade}
                        onChange={(e) => {
                          const v = e.target.value;
                          setItens((prev) => prev.map((p, i) => (i === idx ? { ...p, unidade: v } : p)));
                        }}
                      />
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => removeItem(idx)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Fornecedores */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label className="text-base"><CompanyText text={"Fornecedores ("} />{selecionados.size}  <CompanyText text={"selecionados)"} /></Label>
                <Button size="sm" variant="outline" disabled={!fornFiltrados.length} onClick={() => setSelecionados(prev => toggleAllSelection(prev, fornFiltrados.map(f => f.id)))}>{text("Select all suppliers / clear", "Selecionar todos os fornecedores / limpar")}</Button>
                <div className="relative w-56">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder={companyUiText("Buscar fornecedor")}
                    value={filtroForn}
                    onChange={(e) => setFiltroForn(e.target.value)}
                  />
                </div>
              </div>
              <div className="border rounded-md max-h-64 overflow-y-auto">
                {fornFiltrados.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    
                    <CompanyText text={"Nenhum fornecedor cadastrado."} />
                  </p>
                ) : (
                  fornFiltrados.map((f) => (
                    <label
                      key={f.id}
                      className="flex items-center gap-3 px-3 py-2 hover:bg-muted cursor-pointer border-b last:border-b-0"
                    >
                      <Checkbox
                        checked={selecionados.has(f.id)}
                        onCheckedChange={() => toggleForn(f.id)}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm truncate">{f.nome}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {(f.email_cotacao || f.email || "sem email")} ·{" "}
                          {(f.whatsapp || f.telefone || "sem whatsapp")} ·{" "}
                          {f.prazo_pagamento_padrao_dias || 28}ddl
                        </div>
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            
            <CompanyText text={"Cancelar"} />
          </Button>
          <Button onClick={handleSalvar} disabled={saving}>
            {saving ? text("Saving…", "Salvando…") : text(cotacaoId ? "Save quotation" : "Create quotation", cotacaoId ? "Salvar cotação" : "Criar cotação")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}