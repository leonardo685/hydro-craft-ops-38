import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Bot, Check, Loader2, Plus, RotateCcw, Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getSealProfileImage } from "@/lib/seal-profile";

export type SealItem = { part_number: string; quantity: number; role: string; style: string; page: number; id: number | null; od: number | null; height: number | null; image: string | null; price?: number | null };
const usd = (v: number) => "$" + v.toFixed(2);
const kitTotal = (items: SealItem[]) => items.reduce((t, i) => t + (i.price ?? 0) * i.quantity, 0);
type Card = { title: string; final_kit: boolean; items: SealItem[] };
type Msg = { role: "user" | "assistant"; content: string; cards?: Card[] };

const dims = (i: SealItem) => [i.id, i.od, i.height].map((v) => (v == null ? "?" : v)).join(" × ");

type Props = { empresaId: string; onAdd: (items: SealItem[]) => void; historyKey?: string | null; bore?: string; rod?: string };

export function SealAssistantDialog({ empresaId, onAdd, historyKey, bore, rod }: Props) {
  const storageKey = historyKey ? `seal-chat:${empresaId}:${historyKey}` : null;
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  useEffect(() => {
    if (!storageKey) { setMsgs([]); return; }
    try { setMsgs(JSON.parse(localStorage.getItem(storageKey) || "[]")); } catch { setMsgs([]); }
  }, [storageKey]);
  useEffect(() => {
    if (!storageKey) return;
    if (msgs.length) localStorage.setItem(storageKey, JSON.stringify(msgs)); else localStorage.removeItem(storageKey);
  }, [msgs, storageKey]);
  const boreV = bore?.trim(); const rodV = rod?.trim();
  const hasDims = !!(boreV || rodV);
  const dimsText = [boreV && `bore Ø ${boreV}`, rodV && `rod Ø ${rodV}`].filter(Boolean).join(" and ");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [msgs, loading]);

  const send = async (override?: string) => {
    const t = (override ?? text).trim();
    if (!t || loading) return;
    const next = [...msgs, { role: "user" as const, content: t }];
    setMsgs(next); setText(""); setLoading(true);
    try {
      const history = next.map((m) => ({
        role: m.role,
        content: m.content + (m.cards?.length ? "\n[Shown options: " + m.cards.flatMap((c) => c.items.map((i) => `${i.quantity}x ${i.part_number} (${i.role})`)).join(", ") + "]" : ""),
      }));
      const { data, error } = await supabase.functions.invoke("vedacoes-chat", { body: { empresa_id: empresaId, messages: history.slice(-30) } });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      setMsgs([...next, { role: "assistant", content: data.text || "", cards: data.cards || [] }]);
    } catch (e) {
      toast.error("Seal assistant failed: " + (e as Error).message);
      setMsgs(next);
      setText(t);
    } finally { setLoading(false); }
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)} title="Choose seals from the Hercules catalog with AI">
        <Sparkles className="h-4 w-4 mr-2" /> Seal Assistant (AI)
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl h-[85vh] flex flex-col">
          <DialogHeader><DialogTitle className="flex items-center gap-2 pr-6"><Bot className="h-5 w-5" /> Seal Assistant — Hercules 2026 catalog
            {msgs.length > 0 && <Button size="sm" variant="ghost" className="ml-auto h-7" disabled={loading} onClick={() => setMsgs([])} title="Clear history and start a new conversation"><RotateCcw className="h-3 w-3 mr-1" /> New chat</Button>}
          </DialogTitle></DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {msgs.length === 0 && hasDims && (
              <div className="rounded-lg px-3 py-2 text-sm bg-muted space-y-2">
                <p>This service order has {dimsText}. Do you want to select seals for these diameters?</p>
                <div className="flex gap-2 flex-wrap">
                  <Button size="sm" disabled={loading} onClick={() => send(`Yes. Cylinder with ${dimsText} (from the service order). Start selecting the seal kit for these diameters.`)}><Check className="h-4 w-4 mr-1" /> Yes, use these diameters</Button>
                </div>
              </div>
            )}
            {msgs.length === 0 && <p className="text-sm text-muted-foreground">Describe the cylinder and seals you need: rod/bore diameter, groove size, pressure, inch or metric. Ex.: “Rod seal for a 2 in rod, 2.5 in groove, 3000 psi”.</p>}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={`rounded-lg px-3 py-2 text-sm whitespace-pre-wrap max-w-[90%] ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {m.content}
                  {m.cards?.map((c, ci) => (
                    <div key={ci} className="mt-3 rounded-md border bg-background p-2 text-foreground">
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <span className="font-medium">{c.title}</span>
                        {c.final_kit && <Badge>Kit</Badge>}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {c.items.map((it) => (
                          <div key={it.part_number} className="flex gap-2 rounded border p-2">
                            {getSealProfileImage(it.style, it.page) && <img src={getSealProfileImage(it.style, it.page) ?? undefined} alt={`Profile — ${it.style}`} title={`Profile — ${it.style}`} className="h-24 w-24 shrink-0 object-contain rounded border bg-background" />}
                            <div className="text-xs min-w-0">
                              <div className="font-semibold text-sm">{it.quantity}× {it.part_number}</div>
                              <div>{it.role}</div>
                              <div className="text-muted-foreground">{it.style}</div>
                              <div className="text-muted-foreground">ID × OD × H: {dims(it)} · p.{it.page}</div>
                              <div className="text-amber-700 dark:text-amber-400" title="Internal cost — not shown on quotes">{it.price != null ? `Cost: ${usd(it.price)} un · ${usd(it.price * it.quantity)}` : "Cost: not in catalog"}</div>
                              {!c.final_kit && (
                                <Button size="sm" variant="ghost" className="h-6 px-1 mt-1" onClick={() => { onAdd([it]); toast.success(`${it.part_number} added`); }}>
                                  <Plus className="h-3 w-3 mr-1" /> Add
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      {c.items.length > 1 && (
                        <div className="mt-2 rounded bg-amber-50 dark:bg-amber-950/40 px-2 py-1 text-xs text-amber-800 dark:text-amber-300" title="Internal cost — not shown on quotes">
                          Internal kit cost (list price): <b>{usd(kitTotal(c.items))}</b>{c.items.some((i) => i.price == null) ? " · some items without price" : ""}
                        </div>
                      )}
                      {c.final_kit && c.items.length > 0 && (
                        <Button size="sm" className="mt-2 w-full" onClick={() => { onAdd(c.items); toast.success("Kit added to the service order parts"); setOpen(false); }}>
                          <Plus className="h-4 w-4 mr-1" /> Add to service order
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {loading && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Searching the catalog…</div>}
            <div ref={end} />
          </div>
          <div className="flex gap-2 pt-2 border-t">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Type your message…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <Button type="button" onClick={() => send()} disabled={loading || !text.trim()} title="Send"><Send className="h-4 w-4" /></Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
