import { companyUiText, companyUiFormat } from "@/components/CompanyText";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { planPOUpdate, poAttachmentCandidates } from "@/lib/po-groups";

const RE_ANEXO = /\n?[-\s]*Anexo do Pedido:\s*[^\n]*/;
const RE_NUM = /(Número do Pedido:\s*)[^\n]*/;

/** Replaces or removes the P.O. attachment line in an approved quote description. */
export function atualizarDescricaoPO(descricao: string, numero: string, anexoUrl: string | null) {
  let d = String(descricao || "").replace(RE_ANEXO, "");
  if (RE_NUM.test(d)) d = d.replace(RE_NUM, `$1${numero}`);
  if (anexoUrl) {
    d = RE_NUM.test(d)
      ? d.replace(/(Número do Pedido:[^\n]*)/, `$1\n- Anexo do Pedido: ${anexoUrl}`)
      : `${d.trim()}\n- Anexo do Pedido: ${anexoUrl}`;
  }
  return d.trim();
}

export function lerAnexoPO(descricao: string) {
  return String(descricao || "").match(/Anexo do Pedido:\s*(\S+)/)?.[1] || null;
}

export function EditarPOModal({ open, onOpenChange, orcamento, empresaId, language, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; orcamento: any; empresaId?: string; language: string; onSaved: () => void;
}) {
  const en = language === "en";
  const { toast } = useToast();
  const [numero, setNumero] = useState("");
  const [anexoAtual, setAnexoAtual] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [candidatos, setCandidatos] = useState<any[]>([]);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [escopo, setEscopo] = useState<'all' | 'single'>('all');

  const anexados = orcamento?.po_grupo_id ? candidatos.filter(item => item.po_grupo_id === orcamento.po_grupo_id) : [];

  useEffect(() => {
    let active = true;
    if (!open || !orcamento || !empresaId) return;
    setNumero(orcamento.numero_pedido || "");
    setAnexoAtual(lerAnexoPO(orcamento.descricao));
    setArquivo(null);
    setEscopo('all');
    setCandidatos([]);
    setSelecionados([]);
    setCarregando(true);
    supabase.from("orcamentos")
      .select("id, numero, descricao, status, empresa_id, cliente_id, cliente_nome, numero_pedido, po_grupo_id")
      .eq("empresa_id", empresaId)
      .in("status", ["aprovado", "faturamento", "finalizado"])
      .order("numero", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        setCarregando(false);
        if (error) {
          toast({ title: en ? "Could not load P.O. quotes" : "Erro ao carregar orçamentos do P.O.", description: error.message, variant: "destructive" });
          return;
        }
        const options = poAttachmentCandidates(orcamento, data || [], empresaId);
        setCandidatos(options);
        setSelecionados(orcamento.po_grupo_id ? options.filter(item => item.po_grupo_id === orcamento.po_grupo_id).map(item => item.id) : []);
      });
    return () => { active = false; };
  }, [open, orcamento?.id, empresaId]);

  const salvar = async () => {
    if (!orcamento || !empresaId) return;
    setSalvando(true);
    try {
      let url = anexoAtual;
      if (arquivo) {
        const path = `pedidos/${Date.now()}_${arquivo.name}`;
        const up = await supabase.storage.from("equipamentos").upload(path, arquivo);
        if (up.error) throw up.error;
        url = supabase.storage.from("equipamentos").getPublicUrl(path).data.publicUrl;
      }
      const plan = planPOUpdate(orcamento, candidatos, selecionados, escopo);
      for (const alvo of plan.targets) {
        const { error } = await supabase.from("orcamentos").update({
          numero_pedido: numero.trim() || null,
          descricao: atualizarDescricaoPO(alvo.descricao, numero.trim(), url),
          po_grupo_id: alvo.po_grupo_id,
        }).eq("id", alvo.id).eq("empresa_id", empresaId);
        if (error) throw error;
      }
      for (const alvo of plan.quotesToDetach) {
        const { error } = await supabase.from("orcamentos").update({ po_grupo_id: null })
          .eq("id", alvo.id).eq("empresa_id", empresaId);
        if (error) throw error;
      }
      toast({
        title: en ? "P.O. updated" : "P.O. atualizado",
        description: escopo === 'single' && plan.detached
          ? (en ? "Updated only this quote and detached it from the other orders." : "Atualizado somente neste orçamento e desanexado das outras ordens.")
          : plan.targets.length > 1
            ? (en ? `Applied to ${plan.targets.length} explicitly attached quotes.` : `Aplicado a ${plan.targets.length} orçamentos anexados manualmente.`)
            : undefined,
      });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: en ? "Could not update P.O." : "Erro ao atualizar P.O.", description: e?.message, variant: "destructive" });
    } finally { setSalvando(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{en ? "Edit P.O." : companyUiText("Editar P.O.")} — {orcamento?.numero}</DialogTitle>
          <DialogDescription>{en ? "Quotes are combined only when you explicitly attach them." : companyUiText("Os orçamentos só são combinados quando você os anexa explicitamente.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{en ? "P.O. number" : companyUiText("Número do pedido")}</Label>
            <Input value={numero} onChange={e => setNumero(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{en ? "P.O. file" : companyUiText("Arquivo do P.O.")}</Label>
            {arquivo ? (
              <div className="flex items-center justify-between rounded border p-2 text-sm">
                <span className="truncate">{arquivo.name}</span>
                <Button variant="ghost" size="sm" onClick={() => setArquivo(null)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ) : anexoAtual ? (
              <div className="flex items-center justify-between rounded border p-2 text-sm">
                <a href={anexoAtual} target="_blank" rel="noreferrer" className="flex items-center gap-2 truncate text-primary underline">
                  <FileText className="h-4 w-4" />{en ? "Current file" : companyUiText("Arquivo atual")}
                </a>
                <Button variant="ghost" size="sm" onClick={() => setAnexoAtual(null)} title={en ? "Remove file" : companyUiText("Remover arquivo")}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            ) : <p className="text-sm text-muted-foreground">{en ? "No file attached" : companyUiText("Nenhum arquivo")}</p>}
            <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed p-3 text-sm text-muted-foreground hover:bg-muted">
              <Upload className="h-4 w-4" />{en ? "Upload new PDF (replaces current)" : companyUiText("Enviar novo PDF (substitui o atual)")}
              <input type="file" accept="application/pdf" className="hidden" onChange={e => setArquivo(e.target.files?.[0] || null)} />
            </label>
          </div>

          {carregando && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{en ? "Loading quotes…" : companyUiText("Carregando orçamentos…")}</div>}
          {anexados.length > 0 && <div className="space-y-2 rounded-md border p-3">
            <Label>{en ? "Apply this change to:" : companyUiText("Aplicar esta alteração em:")}</Label>
            <label className="flex items-start gap-2 text-sm"><input type="radio" className="mt-1" checked={escopo === 'all'} onChange={() => setEscopo('all')} />{en ? `All ${anexados.length + 1} attached orders` : companyUiFormat("Todas as {{0}} ordens anexadas", [anexados.length + 1])}</label>
            <label className="flex items-start gap-2 text-sm"><input type="radio" className="mt-1" checked={escopo === 'single'} onChange={() => setEscopo('single')} />{en ? "Only this order — detach it from the others" : companyUiText("Somente esta ordem — desanexar das outras")}</label>
          </div>}

          {!carregando && candidatos.length > 0 && escopo === 'all' && <div className="space-y-2">
            <Label>{en ? "Attach quotes to this P.O." : companyUiText("Anexar orçamentos a este P.O.")}</Label>
            <p className="text-xs text-muted-foreground">{en ? "Matching or verbal P.O. text does not attach anything automatically. Select only the quotes you want." : companyUiText("Texto de P.O. igual ou verbal não anexa nada automaticamente. Selecione somente os orçamentos desejados.")}</p>
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-md border p-2">
              {candidatos.map(item => <label key={item.id} className="flex cursor-pointer items-start gap-2 rounded p-1.5 text-sm hover:bg-muted">
                <input type="checkbox" className="mt-1" checked={selecionados.includes(item.id)} onChange={event => setSelecionados(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} />
                <span className="min-w-0"><span className="font-medium">{item.numero}</span><span className="block text-xs text-muted-foreground">{item.cliente_nome} · {item.numero_pedido}</span></span>
              </label>)}
            </div>
          </div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{en ? "Cancel" : companyUiText("Cancelar")}</Button>
          <Button onClick={salvar} disabled={salvando || carregando}>{salvando ? (en ? "Saving..." : companyUiText("Salvando...")) : (en ? "Save" : companyUiText("Salvar"))}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
