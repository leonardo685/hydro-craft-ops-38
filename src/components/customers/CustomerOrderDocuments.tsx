import { FileText, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CustomerOrder } from '@/lib/customer-orders';

export function CustomerOrderDocuments({order,onOpenFile}:{order:CustomerOrder;onOpenFile?:(key:string)=>void}) {
  const documents=order.documents;
  return <section className="space-y-3">
    <h3 className="font-semibold">Technical Drawings &amp; Documents{documents&&` (${documents.length})`}</h3>
    {!documents?<p className="text-sm text-muted-foreground">Documents could not be loaded. Use Refresh orders to try again.</p>:!documents.length?<p className="text-sm text-muted-foreground">No technical documents available yet.</p>:<ul className="space-y-2">{documents.map(doc=><li key={doc.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-background p-3">
      <FileText className="h-5 w-5 shrink-0 text-primary"/>
      <div className="min-w-0 flex-1"><p className="font-medium break-words">{doc.name}</p><p className="text-xs text-muted-foreground">{doc.type}{doc.size!=null&&` · ${(doc.size/1024).toLocaleString('en-US',{maximumFractionDigits:1})} KB`}</p></div>
      {doc.url?(onOpenFile?<Button variant="outline" size="sm" aria-label={`Open document ${doc.name}`} onClick={()=>onOpenFile(`document:${doc.id}`)}><ExternalLink className="mr-2 h-4 w-4"/>Open / Download</Button>:<Button asChild variant="outline" size="sm"><a href={doc.url} target="_blank" rel="noopener noreferrer" aria-label={`Open document ${doc.name}`}><ExternalLink className="mr-2 h-4 w-4"/>Open / Download</a></Button>):<p className="w-full text-sm text-muted-foreground">File unavailable. Use Refresh orders to try again.</p>}
    </li>)}</ul>}
  </section>;
}