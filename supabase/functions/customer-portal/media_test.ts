import {assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {enrichPortalMedia,photoBelongsToOrder,storagePath,documentPath,supportsPortalDocuments,type PortalAccount} from './media.ts';
Deno.test('stored URLs cannot point to another server or bucket',()=>{
 assertEquals(storagePath('https://project.supabase.co/storage/v1/object/public/equipamentos/123/photo.jpg?x=1','equipamentos','https://project.supabase.co'),'123/photo.jpg');
 assertEquals(storagePath('https://other.supabase.co/storage/v1/object/public/equipamentos/photo.jpg','equipamentos','https://project.supabase.co'),null);
 assertEquals(storagePath('https://project.supabase.co/storage/v1/object/public/delivery-signatures/private.png','equipamentos','https://project.supabase.co'),null);
});
Deno.test('documents are MEC HYDRO only and paths must belong to the saved order',()=>{
 assertEquals(supportsPortalDocuments('Mec Hydro Hydraulics'),true);
 assertEquals(supportsPortalDocuments('Mec Hidro'),false);
 const base='https://project.supabase.co',url=`${base}/storage/v1/object/public/documentos-tecnicos/`;
 assertEquals(documentPath(url+'own_123_drawing.pdf','own','company',base),'own_123_drawing.pdf');
 assertEquals(documentPath(url+'other_123_drawing.pdf','own','company',base),null);
 assertEquals(documentPath(url+'company/own/drawing.pdf','own','company',base),'company/own/drawing.pdf');
 assertEquals(documentPath(url+'other-company/own/drawing.pdf','own','company',base),null);
});
Deno.test('all technical documents are shared only for authorized company orders, Brazil unchanged',async()=>{
 const signed:string[]=[],filters:[string,unknown][]=[],queries:string[]=[];
 const base='https://project.supabase.co',url=`${base}/storage/v1/object/public/documentos-tecnicos/`;
 const doc=(id:string,company='company',order='own',path='own_1_drawing.pdf')=>({id,empresa_id:company,ordem_servico_id:order,arquivo_url:url+path,nome_arquivo:id+'.pdf',tipo_arquivo:'application/pdf',tamanho_bytes:1000});
 const rows:Record<string,unknown[]>={ordens_servico:[{id:'own',recebimento_id:null}],documentos_ordem:[doc('drawing'),doc('calculation','company','own','own_2_calc.pdf'),doc('foreign','foreign'),doc('other-order','company','other'),doc('wrong-path','company','own','other_1.pdf')]};
 const admin={from:(table:string)=>{queries.push(table);const chain:any={};for(const m of ['select','eq','in','not','or','order','range'])chain[m]=(...args:any[])=>{if(table==='documentos_ordem'&&['eq','in'].includes(m))filters.push([args[0],args[1]]);return chain;};chain.then=(fn:any)=>Promise.resolve({data:rows[table]||[],error:null}).then(fn);return chain;},storage:{from:(bucket:string)=>({createSignedUrl:async(path:string)=>{signed.push(`${bucket}/${path}`);return {data:{signedUrl:'https://signed/'+path},error:null};}})}};
 const accounts:PortalAccount[]=[{company:{id:'company',nome:'MEC HYDRO'},orders:[{id:'own'}]}];
 await enrichPortalMedia(admin as any,accounts,base,async(b,p)=>{if(!p)return null;signed.push(`${b}/${p}`);return 'https://signed/'+p;});
 assertEquals((accounts[0].orders[0].documents as any[]).map(d=>[d.id,d.url]),[['drawing','https://signed/own_1_drawing.pdf'],['calculation','https://signed/own_2_calc.pdf'],['wrong-path',null]]);
 assertEquals(signed,['documentos-tecnicos/own_1_drawing.pdf','documentos-tecnicos/own_2_calc.pdf']);
 assertEquals(filters,[['empresa_id','company'],['ordem_servico_id',['own']]]);
 queries.length=0;
 const brazil:PortalAccount[]=[{company:{id:'company',nome:'Mec Hidro'},orders:[{id:'own'}]}];
 await enrichPortalMedia(admin as any,brazil,base,async()=>null);
 assertEquals(queries.includes('documentos_ordem'),false);
 assertEquals(brazil[0].orders[0].documents,undefined);
});
Deno.test('direct photo ownership takes precedence over shared receipt',()=>{
 assertEquals(photoBelongsToOrder({ordem_servico_id:'other',recebimento_id:1},{id:'own',recebimento_id:1}),false);
 assertEquals(photoBelongsToOrder({ordem_servico_id:null,recebimento_id:1},{id:'own',recebimento_id:1}),true);
});
Deno.test('enrichment signs only authorized company-order media and published updates',async()=>{
 const calls:{table:string;filters:[string,unknown][]}[]=[],signed:string[]=[];
 const rows:Record<string,unknown[]>={ordens_servico:[{id:'own',recebimento_id:1,documento_entrega_url:null,assinatura_entrega_path:'company/other/sign.png',data_assinatura_entrega:null,data_documento_entrega:null}],fotos_equipamentos:[{id:'photo',ordem_servico_id:'own',recebimento_id:1,arquivo_url:'https://project.supabase.co/storage/v1/object/public/equipamentos/photo.jpg',legenda:'Own photo'},{id:'other',ordem_servico_id:'other',recebimento_id:1,arquivo_url:'https://project.supabase.co/storage/v1/object/public/equipamentos/other.jpg'}],testes_equipamentos:[],follow_ups:[{id:'follow',ordem_servico_id:'own',recebimento_id:1}],follow_up_updates:[{id:'published',follow_up_id:'follow',titulo:'Update'}],follow_up_media:[{id:'file',update_id:'published',storage_path:'company/published/photo.jpg',tipo:'photo'},{id:'draft',update_id:'draft',storage_path:'company/draft/private.jpg',tipo:'photo'}]};
 const admin={from:(table:string)=>{const call={table,filters:[] as [string,unknown][]};calls.push(call);const chain:any={};for(const method of ['select','eq','in','not','or','order','range'])chain[method]=(...args:any[])=>{if(['eq','in'].includes(method))call.filters.push([args[0],args[1]]);return chain;};chain.then=(fn:any)=>Promise.resolve({data:rows[table]||[],error:null}).then(fn);return chain;},storage:{from:(bucket:string)=>({createSignedUrl:async(path:string)=>{signed.push(`${bucket}/${path}`);return {data:{signedUrl:`https://signed/${bucket}/${path}`},error:null};}})}};
 const accounts:PortalAccount[]=[{company:{id:'company'},orders:[{id:'own'}]}];await enrichPortalMedia(admin as any,accounts,'https://project.supabase.co',async(b,p)=>{if(!p)return null;signed.push(`${b}/${p}`);return `https://signed/${b}/${p}`;});
 assertEquals(signed,['equipamentos/photo.jpg','follow-up-media/company/published/photo.jpg']);
 assertEquals(calls.every(c=>c.filters.some(([k,v])=>k==='empresa_id'&&v==='company')),true);
 assertEquals(calls.find(c=>c.table==='ordens_servico')!.filters.some(([k,v])=>k==='id'&&JSON.stringify(v)==='["own"]'),true);
 assertEquals(calls.find(c=>c.table==='follow_up_updates')!.filters.some(([k,v])=>k==='status'&&v==='published'),true);
});
