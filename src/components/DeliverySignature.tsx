import { useEffect, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import { Button } from '@/components/ui/button';
import { Eraser, Save, Loader2, Mail } from 'lucide-react';

interface Props {
  onSave: (image: Blob) => Promise<void>;
  busy: boolean;
  onEmail?: () => void;
  emailBusy?: boolean;
}

export function DeliverySignature({ onSave, busy, onEmail, emailBusy = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<SignaturePad | null>(null);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const color = getComputedStyle(node).color;
    const instance = new SignaturePad(node, { penColor: color });
    pad.current = instance;
    const resize = () => {
      const strokes = instance.toData();
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      node.width = Math.round(node.clientWidth * ratio);
      node.height = Math.round(node.clientHeight * ratio);
      node.getContext('2d')?.scale(ratio, ratio);
      instance.clear();
      instance.fromData(strokes);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    instance.addEventListener('endStroke', () => setEmpty(instance.isEmpty()));
    return () => { observer.disconnect(); instance.off(); pad.current = null; };
  }, []);
  return <div className="space-y-3">
    <canvas ref={canvas} width={900} height={360} aria-label="Customer signature" className="w-full aspect-[5/2] touch-none border rounded-md bg-[hsl(var(--signature-paper))] text-[hsl(var(--signature-ink))]" />
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" disabled={busy || emailBusy} title="Clear signature" onClick={() => { pad.current?.clear(); setEmpty(true); }}><Eraser className="h-4 w-4 mr-2" />Clear</Button>
      <div className="flex items-center gap-2">
        <Button size="icon" disabled={busy || emailBusy || empty} title="Save signature" aria-label="Save signature" onClick={() => canvas.current?.toBlob(blob => { if (blob) void onSave(blob); }, 'image/png')}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
        </Button>
        {onEmail && <Button size="icon" variant="outline" disabled={busy || emailBusy} title="Email signature link" aria-label="Email signature link" onClick={onEmail}>
          {emailBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />}
        </Button>}
      </div>
    </div>
  </div>;
}
