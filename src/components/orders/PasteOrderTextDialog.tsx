import { useMemo, useState } from "react";
import { ClipboardPaste, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useOptionalLanguage } from "@/contexts/LanguageContext";
import { hasOrderText, parseOrderText, type OrderText } from "@/lib/order-text";

const MAX = 12000;

/** English companies store order text in English: descriptions are translated, codes and measures kept. */
async function toEnglish(result: OrderText): Promise<OrderText> {
  const empresaId = localStorage.getItem("empresa_atual_id");
  if (!empresaId) throw new Error("No company");
  const one = async (text: string, field: string) => {
    if (!/\p{L}{2}/u.test(text)) return text;
    const { data, error } = await supabase.functions.invoke("translate-company-text", { body: { empresa_id: empresaId, text, field } });
    if (error || typeof data?.text !== "string" || !data.text.trim()) throw new Error("Translation failed");
    return data.text as string;
  };
  // One request per list keeps a long document from firing dozens of calls; fall back to one per line if the lines do not come back one-to-one.
  const many = async (texts: string[], field: string) => {
    if (texts.length < 2) return Promise.all(texts.map(t => one(t, field)));
    const joined = texts.join("\n");
    if (joined.length <= MAX && !texts.some(t => t.includes("\n"))) {
      const lines = (await one(joined, `${field} (one item per line, keep the same number of lines)`)).split("\n").map(l => l.trim()).filter(Boolean);
      if (lines.length === texts.length) return lines;
    }
    return Promise.all(texts.map(t => one(t, field)));
  };
  const [pecaTexts, usinagemTexts, servicoTexts, observacoes, ignoradas, tipoEquipamento] = await Promise.all([
    many(result.pecas.map(p => p.peca), "part description"),
    many(result.usinagem.map(u => u.nome), "machining service description"),
    many(result.servicos.map(u => u.nome), "service description"),
    one(result.observacoes, "observations notes"),
    many(result.ignoradas, "observations notes"),
    one(result.tipoEquipamento, "equipment type"),
  ]);
  const pecas = result.pecas.map((p, i) => ({ ...p, peca: pecaTexts[i] }));
  const usinagem = result.usinagem.map((u, i) => ({ ...u, nome: usinagemTexts[i] }));
  const servicos = result.servicos.map((u, i) => ({ ...u, nome: servicoTexts[i] }));
  if (localStorage.getItem("empresa_atual_id") !== empresaId) throw new Error("Company changed");
  return { ...result, tipoEquipamento, pecas, usinagem, servicos, observacoes, ignoradas };
}

export function PasteOrderTextDialog({ onApply }: { onApply: (result: OrderText) => void }) {
  const en = useOptionalLanguage()?.language === "en";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const parsed = useMemo(() => parseOrderText(text), [text]);
  const found = hasOrderText(parsed);

  const apply = async () => {
    if (!found || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = en ? await toEnglish(parsed) : parsed;
      // Prices go to the order's observations as suggested prices, never into the part descriptions.
      const prices = result.precos.length ? `${en ? "Suggested prices" : "Preços sugeridos"}:\n${result.precos.map(p => `- ${p}`).join("\n")}` : "";
      onApply({ ...result, observacoes: [result.observacoes, prices].filter(Boolean).join("\n") });
      toast.success(en ? "Order filled from the pasted text. Review before saving." : "Ordem preenchida com o texto colado. Confira antes de salvar.");
      setText("");
      setOpen(false);
    } catch {
      setError(en ? "The text could not be translated to English, so nothing was filled in. Try again." : "Não foi possível preencher a ordem. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const dims = [
    [en ? "Equipment type" : "Tipo de equipamento", parsed.tipoEquipamento],
    [en ? "Working pressure" : "Pressão de trabalho", parsed.pressao],
    [en ? "Bore" : "Camisa", parsed.camisa],
    [en ? "Rod" : "Haste", parsed.haste],
    [en ? "Stroke" : "Curso", parsed.curso],
  ].filter(([, v]) => v);

  return (
    <>
      <Button type="button" variant="outline" className="gap-2" onClick={() => setOpen(true)}>
        <ClipboardPaste className="h-4 w-4" />
        {en ? "Paste text" : "Colar texto"}
      </Button>
      <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{en ? "Fill the order from pasted text" : "Preencher a ordem com texto colado"}</DialogTitle>
            <DialogDescription>
              {en
                ? "Paste the seal list, machining and dimensions. Check what was found, then fill the order. Nothing is saved until you save the order."
                : "Cole a lista de vedações, a usinagem e as medidas. Confira o que foi encontrado e preencha a ordem. Nada é salvo até você salvar a ordem."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="order-paste-text">{en ? "Text" : "Texto"}</Label>
            <Textarea id="order-paste-text" translate="no" rows={9} maxLength={MAX} value={text} disabled={busy}
              onChange={(e) => { setText(e.target.value); setError(""); }}
              placeholder={en ? "Paste the text here…" : "Cole o texto aqui…"} />
          </div>

          {text.trim() && !found && (
            <p role="alert" className="text-sm text-destructive">
              {en ? "Nothing recognizable was found. Number the parts (1. 2. 3.) and write Bore, Rod and Stroke before their values." : "Não encontrei nada para preencher. Numere as peças (1. 2. 3.) e escreva Camisa, Haste e Curso antes das medidas."}
            </p>
          )}

          {found && (
            <div className="space-y-4 rounded-lg border bg-muted/30 p-4 text-sm" aria-label={en ? "Found in the text" : "Encontrado no texto"}>
              {dims.length > 0 && (
                <div>
                  <p className="font-semibold">{en ? "Technical data" : "Dados técnicos"}</p>
                  <ul className="mt-1 space-y-1">{dims.map(([label, value]) => <li key={label}>{label}: <span className="font-medium">{value}</span></li>)}</ul>
                </div>
              )}
              {parsed.pecas.length > 0 && (
                <div>
                  <p className="font-semibold">{en ? `Parts (${parsed.pecas.length})` : `Peças (${parsed.pecas.length})`}</p>
                  <ul className="mt-1 space-y-1">{parsed.pecas.map((p, i) => <li key={i} className="break-words"><span className="font-medium">{p.quantidade}×</span> {p.peca}</li>)}</ul>
                </div>
              )}
              {parsed.usinagem.length > 0 && (
                <div>
                  <p className="font-semibold">{en ? "Machining" : "Usinagem"}</p>
                  <ul className="mt-1 space-y-1">{parsed.usinagem.map((u, i) => <li key={i} className="break-words"><span className="font-medium">{u.quantidade}×</span> {u.nome}</li>)}</ul>
                </div>
              )}
              {parsed.servicos.length > 0 && (
                <div>
                  <p className="font-semibold">{en ? `Services (${parsed.servicos.length})` : `Serviços (${parsed.servicos.length})`}</p>
                  <ul className="mt-1 space-y-1">{parsed.servicos.map((u, i) => <li key={i} className="break-words">{u.nome}</li>)}</ul>
                </div>
              )}
              {parsed.observacoes && (
                <div>
                  <p className="font-semibold">{en ? "Observations" : "Observações"}</p>
                  <p className="mt-1 whitespace-pre-line break-words">{parsed.observacoes}</p>
                </div>
              )}
              {parsed.ignoradas.length > 0 && (
                <div className="text-muted-foreground">
                  <p className="font-semibold">{en ? "Also kept in observations" : "Também guardado nas observações"}</p>
                  <ul className="mt-1 space-y-1">{parsed.ignoradas.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
                </div>
              )}
              {parsed.precos.length > 0 && (
                <div>
                  <p className="font-semibold">{en ? "Suggested prices (added to observations)" : "Preços sugeridos (vão para as observações)"}</p>
                  <ul className="mt-1 space-y-1">{parsed.precos.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
                </div>
              )}
              <p className="text-xs text-muted-foreground">{en ? "Found dimensions replace the corresponding fields. Parts, services and machining are added; existing items are kept. Check quantities before saving. Descriptions are translated to English; codes and measures stay as written." : "As medidas encontradas substituem os campos correspondentes. Peças, serviços e usinagem são adicionados, mantendo os itens existentes. Confira as quantidades antes de salvar."}</p>
            </div>
          )}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>{en ? "Cancel" : "Cancelar"}</Button>
            <Button type="button" onClick={() => void apply()} disabled={!found || busy} className="gap-2">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {en ? "Fill order" : "Preencher ordem"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
