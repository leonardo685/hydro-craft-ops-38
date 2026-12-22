import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabasePublico } from "@/integrations/supabase/ordemPublicaClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";

interface Update { id: string; titulo: string | null; texto: string; published_at: string; media: { tipo: string; url: string }[] }

/** Published Follow Up timeline for the public QR pages (newest first). Renders nothing when empty. */
export function ServiceUpdates({ numeroOrdem, empresaId }: { numeroOrdem?: string; empresaId?: string | null }) {
  const [updates, setUpdates] = useState<Update[]>([]);
  const [photos, setPhotos] = useState<{ url: string; legenda: string | null }[]>([]);
  const [zoom, setZoom] = useState<string | null>(null);
  // The customer's own link carries the key; without it the server returns nothing.
  const key = useSearchParams()[0].get("k");

  useEffect(() => {
    if (!numeroOrdem) return;
    supabasePublico.functions.invoke("follow-up", { body: { action: "public", numeroOrdem, empresaId: empresaId || null, key } })
      .then(({ data }) => { setUpdates((data as any)?.updates || []); setPhotos((data as any)?.photos || []); })
      .catch(() => { setUpdates([]); setPhotos([]); });
  }, [numeroOrdem, empresaId, key]);

  if (!updates.length && !photos.length) return null;
  return (
    <Card className="shadow-lg">
      <CardHeader><CardTitle>Service Updates</CardTitle></CardHeader>
      <CardContent>
        <ol className="relative border-l-2 border-primary/30 ml-2 space-y-8">
          {updates.map((u) => {
            const [first, ...rest] = u.texto.split("\n");
            const titulo = u.titulo || (rest.length && first.length <= 60 ? first : null);
            const corpo = titulo && !u.titulo ? rest.join("\n").trim() : u.texto;
            return (
              <li key={u.id} className="pl-6 relative">
                <span className="absolute -left-[9px] top-1 h-4 w-4 rounded-full bg-primary" />
                <p className="text-xs text-muted-foreground">
                  {new Date(u.published_at).toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                </p>
                {titulo && <p className="font-semibold mt-1">{titulo}</p>}
                <p className="text-sm mt-1 whitespace-pre-line">{corpo}</p>
                {u.media.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
                    {u.media.map((m, i) => m.tipo === "video" ? (
                      <video key={i} src={m.url} controls playsInline preload="metadata" className="w-full rounded-md col-span-2 sm:col-span-3 bg-muted" />
                    ) : (
                      <button key={i} type="button" onClick={() => setZoom(m.url)} className="block">
                        <img src={m.url} alt="Service update" loading="lazy" className="w-full aspect-square object-cover rounded-md" />
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {photos.length > 0 && (
          <div className={updates.length ? "mt-8 pt-6 border-t" : ""}>
            <p className="font-semibold mb-3">Service Order Photos</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <button key={i} type="button" onClick={() => setZoom(p.url)} className="block text-left">
                  <img src={p.url} alt={p.legenda || "Service order photo"} loading="lazy" className="w-full aspect-square object-cover rounded-md" />
                  {p.legenda && <span className="text-xs text-muted-foreground line-clamp-2 mt-1 block">{p.legenda}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-4xl p-2">{zoom && <img src={zoom} alt="Service update" className="w-full h-auto rounded" />}</DialogContent>
      </Dialog>
    </Card>
  );
}
