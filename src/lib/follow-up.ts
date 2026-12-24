import { supabase } from "@/integrations/supabase/client";
import { supportsFollowUp } from "@/lib/company-features";

export type FollowUpAction =
  | { action: "activate"; empresaId: string; ordemId?: string; recebimentoId?: number; emails: string[] }
  | { action: "settings"; followUpId: string; emails: string[]; ativo: boolean }
  | { action: "publish"; updateId: string }
  | { action: "resend"; notificationId: string }
  | { action: "key"; empresaId: string; numeroOrdem: string };

export async function callFollowUp<T = any>(body: FollowUpAction): Promise<T> {
  const { data, error } = await supabase.functions.invoke("follow-up", {
    body: { ...body, origin: window.location.origin },
  });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context?.json())?.error || msg; } catch { /* keep */ }
    throw new Error(msg);
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as T;
}

/** Query string of the public order pages: company plus the Follow Up access key carried by the customer's link. */
export function publicOrderQuery(empresaId?: string | null, key?: string | null): string {
  const q = new URLSearchParams();
  if (empresaId) q.set("e", empresaId);
  if (key) q.set("k", key);
  const text = q.toString();
  return text ? `?${text}` : "";
}

const keys = new Map<string, Promise<string | null>>();
/** Access key for one order's public page; only company members can obtain it. Null when unavailable. */
export function followUpKey(empresaId: string, numeroOrdem: string): Promise<string | null> {
  const id = `${empresaId}:${numeroOrdem}`;
  if (!keys.has(id)) {
    keys.set(id, callFollowUp<{ key?: string }>({ action: "key", empresaId, numeroOrdem })
      .then((r) => r?.key || null)
      .catch(() => { keys.delete(id); return null; }));
  }
  return keys.get(id)!;
}

/** Link printed on labels, QR codes and emails. MEC HYDRO links carry the key that opens Service Updates. */
export async function publicOrderLink(empresa: { id: string; nome?: string | null } | null | undefined, numeroOrdem: string): Promise<string> {
  const key = empresa?.id && supportsFollowUp(empresa.nome) ? await followUpKey(empresa.id, numeroOrdem) : null;
  return `${window.location.origin}/ordem/${encodeURIComponent(numeroOrdem)}${publicOrderQuery(empresa?.id, key)}`;
}

/** Reserve a tab before fetching the key, avoiding popup blocking after an async request. */
export async function openPublicReport(empresa: { id: string; nome?: string | null } | null | undefined, numeroOrdem: string, ordemId?: string | null): Promise<void> {
  const tab = window.open('about:blank', '_blank');
  if (!tab) throw new Error('Allow pop-ups to open the technical report.');
  tab.opener = null;
  try {
    if (!empresa?.id) throw new Error('Select the company before opening the technical report.');
    const required = supportsFollowUp(empresa.nome);
    const key = required ? await followUpKey(empresa.id, numeroOrdem) : null;
    if (required && !key) throw new Error('Unable to open Service Updates. Please retry.');
    const query = new URLSearchParams(publicOrderQuery(empresa.id, key));
    if (ordemId) query.set('ordemId', ordemId);
    tab.location.href = `${window.location.origin}/laudo-publico/${encodeURIComponent(numeroOrdem)}?${query}`;
  } catch (error) {
    tab.close();
    throw error;
  }
}

/** Notification state shown to staff; "sending" for over 10 minutes means delivery is unknown. */
export function notificationState(n: { status: string; sending_started_at?: string | null }, now = Date.now()) {
  if (n.status === "sending" && n.sending_started_at && now - Date.parse(n.sending_started_at) > 600_000) return "uncertain";
  return n.status as "pending" | "sending" | "sent" | "failed";
}

export const canRetryNotification = (n: { status: string; sending_started_at?: string | null }, now = Date.now()) =>
  ["failed", "uncertain"].includes(notificationState(n, now));

export const mediaKind = (file: File): "photo" | "video" | null =>
  file.type.startsWith("image/") ? "photo" : file.type.startsWith("video/") ? "video" : null;

/** Downscale photos for mobile loading (max 1600px, JPEG). Videos are uploaded as-is. */
export async function compressPhoto(file: File, max = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b || file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}
