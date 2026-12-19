import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { storagePath, supportsPortalDocuments, type PortalAccount } from './media.ts';

function stampDelivery(order:PortalAccount['orders'][number],delivered:string) {
  const delivery=order.delivery as {delivered_at?:string|null}|undefined;
  if(delivery&&!delivery.delivered_at)order.delivery={...delivery,delivered_at:delivered};
}
/** Expand only company/customer accounts already authorized by the verified report. */
export async function includeCustomerQuotes(admin:SupabaseClient,accounts:PortalAccount[],base:string) {
  for(const account of accounts) {
    const customerId=(account.customer as {id?:string}|undefined)?.id;
    if(!customerId||!supportsPortalDocuments(account.company?.nome))continue;
    const companyId=account.company.id,quotes:Record<string,any>[]=[];
    for(let offset=0;;offset+=500) {
      const {data,error}=await admin.from('orcamentos')
        .select('id,empresa_id,cliente_id,ordem_servico_id,numero,numero_pedido,status,created_at,assunto_proposta,data_documento_entrega,data_assinatura_entrega,data_entrega,documento_entrega_url,assinatura_entrega_path')
        .eq('empresa_id',companyId).eq('cliente_id',customerId).order('created_at',{ascending:false}).order('id').range(offset,offset+499);
      if(error)throw error;
      quotes.push(...(data||[]));if(!data||data.length<500)break;
    }
    for(const q of quotes) {
      if(q.empresa_id!==companyId||q.cliente_id!==customerId)continue;
      // A delivery date saved on the invoice is delivery evidence too, so a dated quote never reads as undelivered.
      const delivered=q.data_documento_entrega||(q.data_entrega?`${String(q.data_entrega).slice(0,10)}T12:00:00`:null);
      const own=account.orders.find(o=>o.quote_id===q.id);
      if(own){if(delivered&&!own.data_documento_entrega){own.data_documento_entrega=delivered;stampDelivery(own,delivered);}continue;}
      const linked=account.orders.find(o=>o.id===q.ordem_servico_id);
      const card:PortalAccount['orders'][number]={...(linked||{}),id:q.id,work_order_id:linked?.id||null,quote_id:q.id,numero_ordem:linked?.numero_ordem||'',
        equipamento:q.assunto_proposta||linked?.equipamento||'Quote',status:linked?.status||q.status,
        quote_numero:q.numero,quote_status:q.status,numero_pedido:q.numero_pedido,data_entrada:linked?.data_entrada||q.created_at,
        ...(!linked?{documents:[],media:[],data_assinatura_entrega:q.data_assinatura_entrega}:{}),
        data_documento_entrega:linked?.data_documento_entrega||delivered,
      };
      if(linked&&delivered)stampDelivery(card,delivered);
      if(!linked) {
        const sign=async(bucket:string,path:string|null)=>{
          if(!path)return null;
          const {data,error}=await admin.storage.from(bucket).createSignedUrl(path,3600);
          return error?null:data?.signedUrl||null;
        };
        const photo=storagePath(q.documento_entrega_url,'equipamentos',base),signature=q.assinatura_entrega_path;
        card.delivery={
          photo_url:await sign('equipamentos',photo?.startsWith(`entregas/quote-${String(q.numero).replace(/[^A-Za-z0-9]+/g,'-')}_`)?photo:null),
          signature_url:await sign('delivery-signatures',signature?.startsWith(`${companyId}/${q.id}/`)&&!signature.split('/').includes('..')?signature:null),
          signed_at:q.data_assinatura_entrega,delivered_at:delivered,
        };
      }
      account.orders.push(card);
    }
    account.orders.sort((a,b)=>String(b.data_entrada||'').localeCompare(String(a.data_entrada||'')));
  }
  return accounts;
}
