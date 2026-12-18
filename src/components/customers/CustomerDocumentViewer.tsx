import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';
import type { CustomerFile } from '@/lib/customer-orders';

export function CustomerDocumentViewer({file}:{file:CustomerFile}) {
  const extension=file.name.split('.').pop()?.toLowerCase();
  const image=file.type.startsWith('image')||['png','jpg','jpeg','gif','webp','svg'].includes(extension||'');
  const video=file.type.startsWith('video')||['mp4','webm','mov'].includes(extension||'');
  const pdf=file.type.toLowerCase().includes('pdf')||extension==='pdf';
  return <section className="space-y-4">
    <div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-xl font-semibold break-all">{file.name}</h2><Button asChild variant="outline"><a href={file.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4 mr-2"/>Open / Download in new tab</a></Button></div>
    {image?<img src={file.url} alt={file.name} className="w-full max-h-[75vh] object-contain rounded-md border"/>:video?<video src={file.url} aria-label={file.name} controls playsInline className="w-full max-h-[75vh] rounded-md border"/>:pdf?<object data={file.url} type="application/pdf" aria-label={file.name} className="w-full h-[75vh] border rounded-md"><p>Preview unavailable on this device. Use Open / Download in new tab; your dashboard will remain open.</p></object>:<p className="rounded-md border p-5 text-muted-foreground">This file needs a compatible viewer. Use Open / Download in new tab; your dashboard will remain open.</p>}
  </section>;
}