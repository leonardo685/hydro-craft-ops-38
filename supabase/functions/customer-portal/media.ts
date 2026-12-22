import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
type Media={kind:'photo'|'video';url:string;caption:string;source:string};
type PortalOrder={id:string;[key:string]:unknown};
export type PortalAccount={company:{id:string;nome?:string};orders:PortalOrder[];[key:string]:unknown};
/** Turns an authorized bucket/path into the address the dashboard may use; see files.ts. */
export type FileLink=(bucket:string,path:string|null,account:PortalAccount)=>Promise<string|null>;
export function supportsPortalDocuments(name:string|undefined){return !!name?.trim().toUpperCase().includes('MEC HYDRO');}
export function documentPath(value:string,orderId:string,companyId:string,base:string){
  const path=storagePath(value,'documentos-tecnicos',base);
  return path&&(path.startsWith(`${orderId}_`)||path.startsWith(`${companyId}/${orderId}/`))?path:null;
}
export function storagePath(value:string|null|undefined,bucket:string,base:string):string|null{
  if(!value)return null;
  try{
    const url=new URL(value);if(url.origin!==new URL(base).origin)return null;
    const prefix=`/storage/v1/object/`;if(!url.pathname.startsWith(prefix))return null;
    const rest=url.pathname.slice(prefix.length).replace(/^(public|sign|authenticated)\//,'');
    if(!rest.startsWith(`${bucket}/`))return null;
    const path=decodeURIComponent(rest.slice(bucket.length+1));
    return path&&!path.split('/').some(p=>p==='..'||p==='.')?path:null;
  }catch{return null;}
}
export function photoBelongsToOrder(photo:{ordem_servico_id:string|null;recebimento_id:number|null},order:{id:string;recebimento_id:number|null}){
  return photo.ordem_servico_id?photo.ordem_servico_id===order.id:!!order.recebimento_id&&photo.recebimento_id===order.recebimento_id;
}
async function allRows<T>(query:(offset:number)=>PromiseLike<{data:T[]|null;error:unknown}>):Promise<T[]>{
  const rows:T[]=[];for(let offset=0;;offset+=500){const {data,error}=await query(offset);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<500)return rows;}
}
/** Start only with orders from the verified-email report. No caller-supplied scope is used. */
export async function enrichPortalMedia(admin:SupabaseClient,accounts:PortalAccount[],base:string,link:FileLink){
  for(const account of accounts){
    if(!account.company?.id||!account.orders?.length)continue;
    const companyId=account.company.id,ids=account.orders.map(o=>o.id);
    // Bound every batch to avoid oversized query URLs while preserving all authorized orders.
    for(let start=0;start<ids.length;start+=50){
      const batch=ids.slice(start,start+50);
      const {data:orders,error}=await admin.from('ordens_servico').select('id,recebimento_id,documento_entrega_url,assinatura_entrega_path,data_assinatura_entrega,data_documento_entrega').eq('empresa_id',companyId).in('id',batch);
      if(error)throw error;if(!orders?.length)continue;
      const receiptIds=[...new Set(orders.map(o=>o.recebimento_id).filter((v):v is number=>v!=null))];
      const filters=[`ordem_servico_id.in.(${orders.map(o=>o.id).join(',')})`,...(receiptIds.length?[`recebimento_id.in.(${receiptIds.join(',')})`]:[])].join(',');
      const [photos,tests,followUps]=await Promise.all([
        allRows(offset=>admin.from('fotos_equipamentos').select('id,ordem_servico_id,recebimento_id,arquivo_url,legenda').eq('empresa_id',companyId).or(filters).order('created_at').order('id').range(offset,offset+499)),
        allRows(offset=>admin.from('testes_equipamentos').select('id,ordem_servico_id,video_url').eq('empresa_id',companyId).in('ordem_servico_id',batch).not('video_url','is',null).order('id').range(offset,offset+499)),
        allRows(offset=>admin.from('follow_ups').select('id,ordem_servico_id,recebimento_id').eq('empresa_id',companyId).or(filters).order('id').range(offset,offset+499))
      ]);
      const updates=followUps.length?await allRows(offset=>admin.from('follow_up_updates').select('id,follow_up_id,titulo').eq('empresa_id',companyId).in('follow_up_id',followUps.map(f=>f.id)).eq('status','published').order('id').range(offset,offset+499)):[];
      const documents=supportsPortalDocuments(account.company.nome)?await allRows(offset=>admin.from('documentos_ordem').select('id,empresa_id,ordem_servico_id,arquivo_url,nome_arquivo,tipo_arquivo,tamanho_bytes').eq('empresa_id',companyId).in('ordem_servico_id',batch).order('created_at').order('id').range(offset,offset+499)):[];
      const followMedia=updates.length?await allRows(offset=>admin.from('follow_up_media').select('id,update_id,storage_path,tipo,nome_arquivo').eq('empresa_id',companyId).in('update_id',updates.map(u=>u.id)).order('id').range(offset,offset+499)):[];
      const cache=new Map<string,Promise<string|null>>();
      const sign=(bucket:string,path:string|null)=>{
        if(!path)return Promise.resolve(null);const key=`${bucket}/${path}`;
        if(!cache.has(key))cache.set(key,link(bucket,path,account));return cache.get(key)!;
      };
      for(const order of orders){
        const portal=account.orders.find(o=>o.id===order.id);if(!portal)continue;
        if(supportsPortalDocuments(account.company.nome))portal.documents=await Promise.all(documents.filter(d=>d.empresa_id===companyId&&d.ordem_servico_id===order.id).map(async d=>({id:d.id,name:d.nome_arquivo,type:d.tipo_arquivo,size:d.tamanho_bytes,url:await sign('documentos-tecnicos',documentPath(d.arquivo_url,order.id,companyId,base))})));
        const media:Media[]=[];
        for(const photo of photos.filter(p=>photoBelongsToOrder(p,order))){const url=await sign('equipamentos',storagePath(photo.arquivo_url,'equipamentos',base));if(url)media.push({kind:'photo',url,caption:photo.legenda||'',source:'equipment'});}
        for(const test of tests.filter(t=>t.ordem_servico_id===order.id)){const url=await sign('videos-teste',storagePath(test.video_url,'videos-teste',base));if(url)media.push({kind:'video',url,caption:'',source:'test'});}
        const ownFollowUps=followUps.filter(f=>photoBelongsToOrder(f,order)).map(f=>f.id);
        const ownUpdates=updates.filter(u=>ownFollowUps.includes(u.follow_up_id));
        for(const m of followMedia.filter(m=>ownUpdates.some(u=>u.id===m.update_id))){
          if(!m.storage_path.startsWith(`${companyId}/${m.update_id}/`)||m.storage_path.split('/').includes('..'))continue;
          const url=await sign('follow-up-media',m.storage_path);if(url)media.push({kind:m.tipo==='video'?'video':'photo',url,caption:ownUpdates.find(u=>u.id===m.update_id)?.titulo||'',source:'follow_up'});
        }
        const signaturePath=order.assinatura_entrega_path?.startsWith(`${companyId}/${order.id}/`)&&!order.assinatura_entrega_path.split('/').includes('..')?order.assinatura_entrega_path:null;
        portal.media=media.filter((m,i)=>media.findIndex(other=>other.url===m.url)===i);
        portal.delivery={photo_url:await sign('equipamentos',storagePath(order.documento_entrega_url,'equipamentos',base)),signature_url:await sign('delivery-signatures',signaturePath),signed_at:order.data_assinatura_entrega,delivered_at:order.data_documento_entrega};
      }
    }
  }
  return accounts;
}
