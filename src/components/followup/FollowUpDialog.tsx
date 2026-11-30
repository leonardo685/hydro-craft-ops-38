import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Camera, Image as ImageIcon, Loader2, Mic, Plus, RefreshCw, Send, Sparkles, Square, Trash2, Video, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { recordWav } from "@/lib/wav-recorder";
import { callFollowUp, canRetryNotification, compressPhoto, mediaKind, notificationState } from "@/lib/follow-up";
import { RecipientPicker } from "./RecipientPicker";

const db = supabase as any;

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  empresaId: string;
  ordemId?: string | null;
  recebimentoId?: number | null;
  clienteNome?: string | null;
  numeroOrdem?: string;
}

interface Pending { file: File; kind: "photo" | "video"; preview: string }

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "-");

export function FollowUpDialog({ open, onOpenChange, empresaId, ordemId, recebimentoId, clienteNome, numeroOrdem }: Props) {
  const [loading, setLoading] = useState(true);
  const [fu, setFu] = useState<any>(null);
  const [updates, setUpdates] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [recips, setRecips] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  // editor
  const [editId, setEditId] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [recording, setRecording] = useState(false);
  const recRef = useRef<{ stop: () => Promise<File> } | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const vidRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let recId = recebimentoId ?? null;
    if (ordemId && !recId) recId = (await db.from("ordens_servico").select("recebimento_id").eq("id", ordemId).eq("empresa_id", empresaId).maybeSingle()).data?.recebimento_id ?? null;
    const ors = [ordemId ? `ordem_servico_id.eq.${ordemId}` : "", recId ? `recebimento_id.eq.${recId}` : ""].filter(Boolean).join(",");
    const { data: f } = ors ? await db.from("follow_ups").select("*").eq("empresa_id", empresaId).or(ors).limit(1).maybeSingle() : { data: null };
    setFu(f);
    setRecips(f?.destinatarios || []);
    if (f) {
      const [{ data: u }, { data: n }] = await Promise.all([
        db.from("follow_up_updates").select("*").eq("follow_up_id", f.id).order("created_at", { ascending: false }),
        db.from("follow_up_notifications").select("*").eq("follow_up_id", f.id).order("created_at", { ascending: false }),
      ]);
      setUpdates(u || []);
      setNotifs(n || []);
      const ids = (u || []).map((x: any) => x.id);
      setMedia(ids.length ? (await db.from("follow_up_media").select("*").in("update_id", ids)).data || [] : []);
    }
    setLoading(false);
  }, [empresaId, ordemId, recebimentoId]);

  useEffect(() => { if (open) { load(); resetEditor(); } }, [open, load]);

  const resetEditor = () => { setEditId(null); setTexto(""); setPending([]); };

  const activate = async () => {
    if (!recips.length) return toast.error("Select at least one recipient");
    setBusy("activate");
    try {
      const r = await callFollowUp<any>({ action: "activate", empresaId, ordemId: ordemId || undefined, recebimentoId: recebimentoId ?? undefined, emails: recips });
      r.initial?.status === "sent" ? toast.success("Follow Up enabled and welcome email sent") : toast.warning("Follow Up enabled, but the welcome email failed. You can resend it below.");
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const saveSettings = async (ativo: boolean) => {
    setBusy("settings");
    try {
      await callFollowUp({ action: "settings", followUpId: fu.id, emails: recips, ativo });
      toast.success(ativo ? "Follow Up settings saved" : "Follow Up disabled. Published history is kept.");
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const addFiles = (files: FileList | null) => {
    const list = Array.from(files || []).flatMap((file) => {
      const kind = mediaKind(file);
      return kind ? [{ file, kind, preview: URL.createObjectURL(file) }] : [];
    });
    setPending((p) => [...p, ...list]);
  };

  const organize = async (audio?: File) => {
    setBusy("ai");
    try {
      const form = new FormData();
      form.append("mode", "followup");
      form.append("text", texto);
      form.append("language", "en");
      if (audio) form.append("file", audio, audio.name);
      const { data, error } = await supabase.functions.invoke("laudo-tecnico-voz", { body: form });
      if (error || !(data as any)?.laudo) throw new Error((data as any)?.error || "Could not process the notes");
      setTexto((data as any).laudo);
      toast.success("Text organized. Please review before publishing.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const toggleRecord = async () => {
    if (recording) {
      const r = recRef.current; recRef.current = null; setRecording(false);
      if (r) await organize(await r.stop());
      return;
    }
    try { recRef.current = await recordWav(); setRecording(true); } catch { toast.error("Could not access the microphone"); }
  };

  /** Saves the draft (text + new media). Returns its id. */
  const saveDraft = async (): Promise<string> => {
    if (!texto.trim()) throw new Error("Write or dictate the update first");
    let id = editId;
    if (id) {
      const { error } = await db.from("follow_up_updates").update({ texto }).eq("id", id).eq("status", "draft");
      if (error) throw error;
    } else {
      const { data: auth } = await supabase.auth.getUser();
      const { data, error } = await db.from("follow_up_updates").insert({ follow_up_id: fu.id, empresa_id: empresaId, texto, created_by: auth.user?.id }).select("id").single();
      if (error) throw error;
      id = data.id as string;
      setEditId(id);
    }
    for (const p of pending) {
      const body = p.kind === "photo" ? await compressPhoto(p.file) : p.file;
      const ext = p.kind === "photo" ? "jpg" : (p.file.name.split(".").pop() || "mp4").toLowerCase();
      const path = `${empresaId}/${id}/${crypto.randomUUID()}.${ext}`;
      const { error: up } = await supabase.storage.from("follow-up-media").upload(path, body, { contentType: p.kind === "photo" ? "image/jpeg" : p.file.type });
      if (up) throw new Error(`Upload failed (${p.file.name}): ${up.message}`);
      const { error: me } = await db.from("follow_up_media").insert({ update_id: id, empresa_id: empresaId, storage_path: path, tipo: p.kind, nome_arquivo: p.file.name });
      if (me) throw me;
    }
    setPending([]);
    return id!;
  };

  const onSaveDraft = async () => {
    setBusy("draft");
    try { await saveDraft(); toast.success("Draft saved"); resetEditor(); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const onPublish = async () => {
    if (busy) return;
    setBusy("publish");
    try {
      const saved = [...(fu?.destinatarios || [])].sort().join(",");
      if (fu && recips.length && [...recips].sort().join(",") !== saved) {
        await callFollowUp({ action: "settings", followUpId: fu.id, emails: recips, ativo: fu.ativo });
      }
      const id = await saveDraft();
      const r = await callFollowUp<any>({ action: "publish", updateId: id });
      if (!r.notification) toast.success("Update published (no email: Follow Up inactive or no recipients)");
      else if (r.notification.status === "sent") toast.success("Update published and customers notified");
      else toast.warning("Update published, but the email failed. You can resend it below.");
      resetEditor();
      await load();
    } catch (e) { toast.error((e as Error).message); await load(); } finally { setBusy(null); }
  };

  const editDraft = (u: any) => { setEditId(u.id); setTexto(u.texto); setPending([]); };

  const deleteDraft = async (u: any) => {
    const paths = media.filter((m) => m.update_id === u.id).map((m) => m.storage_path);
    if (paths.length) await supabase.storage.from("follow-up-media").remove(paths);
    await db.from("follow_up_updates").delete().eq("id", u.id).eq("status", "draft");
    if (editId === u.id) resetEditor();
    load();
  };

  const resend = async (n: any) => {
    setBusy(n.id);
    try {
      const r = await callFollowUp<any>({ action: "resend", notificationId: n.id });
      r.status === "sent" ? toast.success("Email sent") : toast.error(r.error || "Email failed again");
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const published = updates.filter((u) => u.status === "published");
  const drafts = updates.filter((u) => u.status === "draft");
  const notifBadge = (n: any) => {
    const s = notificationState(n);
    const map: Record<string, string> = { sent: "Sent", failed: "Failed", pending: "Pending", sending: "Sending", uncertain: "Delivery unknown" };
    return <Badge variant={s === "sent" ? "secondary" : s === "failed" || s === "uncertain" ? "destructive" : "outline"}>{map[s]}</Badge>;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Follow Up {numeroOrdem ? `– ${numeroOrdem}` : ""}</DialogTitle>
          <DialogDescription>{clienteNome}</DialogDescription>
        </DialogHeader>

        {loading ? <div className="py-10 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div> : !fu ? (
          <div className="space-y-4">
            <p className="text-sm">Follow Up is not enabled for this service. Select recipients to enable it and send the welcome email with the QR Code.</p>
            <RecipientPicker clienteNome={clienteNome} selected={recips} onChange={setRecips} />
            <Button onClick={activate} disabled={!!busy || !recips.length} className="w-full">
              {busy === "activate" && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Enable Follow Up
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Badge variant={fu.ativo ? "default" : "outline"}>{fu.ativo ? "Active" : "Inactive"}</Badge>
              <span className="text-muted-foreground">{published.length} published · {drafts.length} drafts · Last update: {fmt(published[0]?.published_at)}</span>
            </div>

            {/* Editor */}
            <div className="space-y-3 rounded-lg border p-3">
              <p className="font-medium">{editId ? "Edit draft" : "New update"}</p>
              <Textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)}
                placeholder="Type or dictate what was done (Portuguese or English). AI will turn it into a technical update in English." />
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                <Button type="button" variant={recording ? "destructive" : "outline"} onClick={toggleRecord} disabled={busy === "ai"}>
                  {recording ? <Square className="h-4 w-4 mr-2" /> : <Mic className="h-4 w-4 mr-2" />}{recording ? "Stop" : "Dictate"}
                </Button>
                <Button type="button" variant="outline" onClick={() => organize()} disabled={!!busy || !texto.trim()}>
                  {busy === "ai" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}Organize with AI
                </Button>
                <Button type="button" variant="outline" onClick={() => camRef.current?.click()}><Camera className="h-4 w-4 mr-2" />Photo</Button>
                <Button type="button" variant="outline" onClick={() => vidRef.current?.click()}><Video className="h-4 w-4 mr-2" />Video</Button>
                <Button type="button" variant="outline" onClick={() => galRef.current?.click()}><ImageIcon className="h-4 w-4 mr-2" />Gallery</Button>
              </div>
              <input ref={camRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              <input ref={vidRef} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              <input ref={galRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              {(pending.length > 0 || (editId && media.some((m) => m.update_id === editId))) && (
                <div className="flex flex-wrap gap-2">
                  {editId && media.filter((m) => m.update_id === editId).map((m) => (
                    <Badge key={m.id} variant="secondary">{m.tipo === "video" ? "Video" : "Photo"} saved</Badge>
                  ))}
                  {pending.map((p, i) => (
                    <div key={i} className="relative h-16 w-16 rounded overflow-hidden bg-muted">
                      {p.kind === "photo" ? <img src={p.preview} alt="" className="h-full w-full object-cover" /> : <video src={p.preview} className="h-full w-full object-cover" />}
                      <button type="button" className="absolute top-0 right-0 bg-background/80 rounded-bl p-0.5" onClick={() => setPending((l) => l.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
                {editId && <Button variant="ghost" onClick={resetEditor} disabled={!!busy}>Cancel edit</Button>}
                <Button variant="outline" onClick={onSaveDraft} disabled={!!busy || !texto.trim()}>
                  {busy === "draft" && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save as Draft
                </Button>
                <Button onClick={onPublish} disabled={!!busy || !texto.trim()}>
                  {busy === "publish" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}Approve & Publish
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Drafts stay internal. Publishing shows the update on the QR page and emails the recipients.</p>
            </div>

            {/* Updates */}
            {updates.length > 0 && (
              <div className="space-y-2">
                <p className="font-medium">Updates</p>
                {updates.map((u) => (
                  <div key={u.id} className="rounded border p-3 text-sm space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={u.status === "published" ? "default" : "outline"}>{u.status === "published" ? "Published" : "Draft"}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {u.status === "published" ? `${fmt(u.published_at)}${u.published_by_nome ? ` · ${u.published_by_nome}` : ""}` : `Created ${fmt(u.created_at)}`}
                      </span>
                    </div>
                    <p className="whitespace-pre-line line-clamp-4">{u.texto}</p>
                    <p className="text-xs text-muted-foreground">{media.filter((m) => m.update_id === u.id).length} media file(s)</p>
                    {u.status === "draft" && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => editDraft(u)}>Edit</Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteDraft(u)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <Separator />
            {/* Recipients & status */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-medium">Recipients</p>
                <label className="flex items-center gap-2 text-sm">Active
                  <Switch checked={fu.ativo} disabled={!!busy} onCheckedChange={(v) => saveSettings(v)} />
                </label>
              </div>
              <RecipientPicker clienteId={fu.cliente_id} clienteNome={clienteNome} selected={recips} onChange={setRecips} />
              <Button variant="outline" size="sm" onClick={() => saveSettings(fu.ativo)} disabled={!!busy || (fu.ativo && !recips.length)}>
                <Plus className="h-4 w-4 mr-2" />Save recipients
              </Button>
            </div>

            {/* Email history */}
            <div className="space-y-2">
              <p className="font-medium">Email history</p>
              {notifs.length === 0 && <p className="text-sm text-muted-foreground">No emails yet.</p>}
              {notifs.map((n) => (
                <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-sm">
                  <div>
                    <p>{n.tipo === "initial" ? "Welcome email" : "Update notification"} · {fmt(n.sent_at || n.created_at)}</p>
                    <p className="text-xs text-muted-foreground">{n.destinatarios.join(", ")}</p>
                    {n.erro && <p className="text-xs text-destructive">{n.erro}</p>}
                    {notificationState(n) === "uncertain" && <p className="text-xs text-destructive">The send was interrupted; the customer may already have received it.</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {notifBadge(n)}
                    {canRetryNotification(n) && (
                      <Button size="sm" variant="outline" disabled={!!busy} onClick={() => resend(n)}>
                        {busy === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}Resend
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
