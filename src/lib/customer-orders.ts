export interface CustomerIdentity { id: string; nome: string; empresa_id?: string | null }
export interface CustomerFile { key:string; name:string; url:string; type:string }
/** Resolve only files already included in the verified customer's order report. */
export function customerOrderFiles(order:CustomerOrder):CustomerFile[] {
  const files:CustomerFile[]=[];
  for(const doc of order.documents||[])if(doc.url)files.push({key:`document:${doc.id}`,name:doc.name,url:doc.url,type:doc.type});
  (order.media||[]).forEach((m,i)=>files.push({key:`media:${i}`,name:m.caption||(m.kind==='photo'?'Equipment photo':'Equipment video'),url:m.url,type:m.kind==='photo'?'image':'video'}));
  if(order.delivery?.photo_url)files.push({key:'delivery-photo',name:'Delivery photo',url:order.delivery.photo_url,type:'image'});
  if(order.delivery?.signature_url)files.push({key:'signature',name:'Customer signature',url:order.delivery.signature_url,type:'image'});
  return files;
}
export interface CustomerComment { id: string; body: string; author_email: string; created_at: string; from_staff?: boolean }
export interface CustomerOrder {
  id: string; numero_ordem: string; equipamento: string; status: string;
  quote_id?: string | null; work_order_id?: string | null;
  cliente_id?: string | null; cliente_nome?: string; receipt_customer_id?: string | null;
  quote_customer_id?: string | null; quote_status?: string | null; quote_numero?: string | null;
  numero_pedido?: string | null; numero_serie?: string | null; data_entrada?: string | null;
  data_analise?: string | null; data_finalizacao?: string | null; data_documento_entrega?: string | null;
  data_assinatura_entrega?: string | null; tempo_estimado?: string | null; delivery_method?: string | null;
  laudo_tecnico?: string | null; laudo_tecnico_en?: string | null; descricao_problema?: string | null;
  solucao_proposta?: string | null; empresa_id?: string | null;
  media?: {kind:'photo'|'video';url:string;caption:string;source:string}[];
  comments?: CustomerComment[];
  documents?: {id:string;name:string;type:string;size:number|null;url:string|null}[];
  delivery?: {photo_url:string|null;signature_url:string|null;signed_at:string|null;delivered_at:string|null};
  /** Price-free work scope of the order, built server-side for the customer dashboard. */
  scope?: {bore:string;rod:string;stroke:string;pressure:string;parts:CustomerScopeItem[];services:CustomerScopeItem[];machining:CustomerScopeItem[];notes:string};
}
export interface CustomerScopeItem { name:string; qty:number }
/** The order's measurements, seals, services, machining and notes, as titled lists for the dashboard and its PDF. */
export function customerScopeSections(o:CustomerOrder,english=true):{title:string;lines:string[]}[] {
  const s=o.scope; if(!s)return [];
  const list=(items:CustomerScopeItem[])=>(items||[]).map(i=>i.qty>1?`${i.qty} x ${i.name}`:i.name);
  const specs=[[english?'Barrel':'Camisa',s.bore],[english?'Rod':'Haste',s.rod],[english?'Stroke':'Curso',s.stroke],[english?'Working pressure':'Pressão de trabalho',s.pressure]].filter(([,v])=>v).map(([k,v])=>`${k}: ${v}`);
  return [
    {title:english?'Specifications':'Dados técnicos',lines:specs},
    {title:english?'Seals and Parts':'Vedações e peças',lines:list(s.parts)},
    {title:english?'Services':'Serviços',lines:list(s.services)},
    {title:english?'Machining':'Usinagem',lines:list(s.machining)},
    {title:english?'Technical Notes':'Observações técnicas',lines:(s.notes||'').split('\n').map(l=>l.trim()).filter(Boolean)},
  ].filter(section=>section.lines.length);
}
/** Customers know their work by the quote number; the order number is internal and shown to staff only. */
export function customerOrderTitle(o: CustomerOrder, english = true, internal = false): string {
  if (internal && o.work_order_id !== null) return !o.numero_ordem || o.numero_ordem.startsWith('OS-') ? '—' : o.numero_ordem;
  return o.quote_numero ? `${english ? 'Quote' : 'Orçamento'} ${o.quote_numero}` : english ? 'Quote not issued yet' : 'Orçamento ainda não emitido';
}
/** A customer may approve only a quote that exists and is still waiting for their answer. */
export function customerCanApprove(o: CustomerOrder): boolean {
  return !!o.quote_numero && o.quote_status === 'pendente' && customerOrderStatus(o) === 'awaiting_approval';
}
export const CUSTOMER_STATUSES = ['in_progress','awaiting_approval','waiting_delivery','waiting_shipping','waiting_pickup','delivered','rejected'] as const;
export type CustomerStatus = typeof CUSTOMER_STATUSES[number];
export function customerOrderStatus(o: CustomerOrder): CustomerStatus {
  // Signatures may be saved before approval; they alone are not proof of completed delivery.
  if (o.data_documento_entrega || o.status === 'entregue') return 'delivered';
  if (['reprovada','reprovado'].includes(o.status) || ['reprovado','reprovada'].includes(o.quote_status || '')) return 'rejected';
  if (['finalizada','finalizado','faturado','concluida','concluido','aguardando_retorno','aguardando_faturamento_sem_retorno'].includes(o.status)) {
    return o.delivery_method === 'shipping' ? 'waiting_shipping' : o.delivery_method === 'pickup' ? 'waiting_pickup' : 'waiting_delivery';
  }
  if (o.quote_status === 'pendente' || ['aguardando_aprovacao','orcamento'].includes(o.status)) return 'awaiting_approval';
  return 'in_progress';
}
export function belongsToCustomer(o: CustomerOrder, customer: CustomerIdentity, customers: CustomerIdentity[]): boolean {
  if (o.empresa_id !== customer.empresa_id) return false;
  const owner = o.cliente_id || o.receipt_customer_id || o.quote_customer_id;
  if (owner) return owner === customer.id;
  const matches = customers.filter(c => c.empresa_id === customer.empresa_id && c.nome.trim().toLowerCase() === o.cliente_nome?.trim().toLowerCase());
  return matches.length === 1 && matches[0]?.id === customer.id;
}
export const customerStatusLabels: Record<CustomerStatus, string> = {
  in_progress: 'In Progress', awaiting_approval: 'Awaiting Approval', waiting_delivery: 'Waiting Delivery',
  waiting_shipping: 'Waiting to Ship', waiting_pickup: 'Waiting to Be Picked Up', delivered: 'Delivered', rejected: 'Rejected',
};
export const customerStatusLabelsPt: Record<CustomerStatus, string> = {
  in_progress: 'Em andamento', awaiting_approval: 'Aguardando aprovação', waiting_delivery: 'Aguardando entrega',
  waiting_shipping: 'Aguardando envio', waiting_pickup: 'Aguardando retirada', delivered: 'Entregue', rejected: 'Reprovada',
};
export function customerDate(value?: string | null, english = true): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(english ? 'en-US' : 'pt-BR');
}

/** A delivery date saved on the invoice is delivery evidence too, so a dated quote can never read as undelivered. */
export function quoteDeliveredAt(q:{data_documento_entrega?:string|null;data_entrega?:string|null}):string|null {
  return q.data_documento_entrega||(q.data_entrega?`${q.data_entrega.slice(0,10)}T12:00:00`:null);
}
/** Append every missing quote; resolve links only against customer/company-owned orders. */
export function includeStaffCustomerQuotes(orders:CustomerOrder[],quotes:{id:string;empresa_id:string;cliente_id:string|null;ordem_servico_id:string|null;numero:string;numero_pedido:string|null;status:string;created_at:string|null;assunto_proposta?:string|null;data_documento_entrega?:string|null;data_assinatura_entrega?:string|null;data_entrega?:string|null}[],customers:CustomerIdentity[]):CustomerOrder[] {
  const result=[...orders];
  for(const q of quotes) {
    if(!q.cliente_id)continue;
    const customer=customers.find(c=>c.id===q.cliente_id&&c.empresa_id===q.empresa_id);
    if(!customer)continue;
    const delivered=quoteDeliveredAt(q);
    const own=result.findIndex(o=>o.quote_id===q.id&&belongsToCustomer(o,customer,customers));
    if(own>=0){if(delivered&&!result[own].data_documento_entrega)result[own]={...result[own],data_documento_entrega:delivered};continue;}
    const linked=orders.find(o=>o.id===q.ordem_servico_id&&belongsToCustomer(o,customer,customers));
    result.push({...linked,id:q.id,empresa_id:q.empresa_id,cliente_id:q.cliente_id,work_order_id:linked?.id||null,quote_id:q.id,
      numero_ordem:linked?.numero_ordem||'',equipamento:q.assunto_proposta||linked?.equipamento||'Quote',status:linked?.status||q.status,
      quote_customer_id:q.cliente_id,quote_numero:q.numero,quote_status:q.status,numero_pedido:q.numero_pedido,data_entrada:linked?.data_entrada||q.created_at,
      ...(!linked?{documents:[],media:[],data_assinatura_entrega:q.data_assinatura_entrega}:{}),
      data_documento_entrega:linked?.data_documento_entrega||delivered,
    });
  }
  return result.sort((a,b)=>(b.data_entrada||'').localeCompare(a.data_entrada||''));
}
