import {assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {includeCustomerQuotes} from './quotes.ts';
import type {PortalAccount} from './media.ts';
Deno.test('verified accounts receive every own quote, linked documents, standalone delivery and no foreign records',async()=>{
 const filters:unknown[]=[],signed:string[]=[];
 const q={id:'q1',empresa_id:'company',cliente_id:'customer',numero:'0040/26',ordem_servico_id:'o1',status:'aprovado',created_at:'2026-12-01'};
 const rows=[q,{...q,id:'q71',numero:'0071/26',ordem_servico_id:null,documento_entrega_url:'https://project.supabase.co/storage/v1/object/public/equipamentos/entregas/quote-0071-26_123.jpg',assinatura_entrega_path:'company/q71/sign.png',data_documento_entrega:'2026-12-02'}, {...q,id:'q2',numero:'0072/26'}, {...q,id:'foreign',empresa_id:'other'}, {...q,id:'private',cliente_id:'other'}];
 const admin={from:()=>{const chain:any={select:()=>chain,eq:(...v:unknown[])=>{filters.push(v);return chain;},order:()=>chain,range:async()=>({data:rows,error:null})};return chain;},storage:{from:(bucket:string)=>({createSignedUrl:async(path:string)=>{signed.push(`${bucket}/${path}`);return {data:{signedUrl:'https://signed/'+path},error:null};}})}};
 const documents=[{id:'d1',name:'Drawing.pdf',url:'https://signed/d1'}];
 const accounts:PortalAccount[]=[{company:{id:'company',nome:'MEC HYDRO'},customer:{id:'customer'},orders:[{id:'o1',data_entrada:'2026-12-01',work_order_id:'o1',quote_id:'q1',quote_numero:'0040/26',documents}]}];
 await includeCustomerQuotes(admin as any,accounts,'https://project.supabase.co',async(b,p)=>{if(!p)return null;signed.push(`${b}/${p}`);return 'https://signed/'+p;});
 assertEquals(accounts[0].orders.map(o=>o.id),['o1','q71','q2']);
 assertEquals(accounts[0].orders[1].work_order_id,null);
 assertEquals(accounts[0].orders[2].work_order_id,'o1');
 assertEquals(accounts[0].orders[2].documents,documents);
 assertEquals(signed,['equipamentos/entregas/quote-0071-26_123.jpg','delivery-signatures/company/q71/sign.png']);
 assertEquals(filters,[['empresa_id','company'],['cliente_id','customer']]);
});
Deno.test('Brazil remains unchanged and pagination does not omit quotes after 500 rows',async()=>{
 let pages=0;
 const admin={from:()=>{const chain:any={select:()=>chain,eq:()=>chain,order:()=>chain,range:async(offset:number)=>{pages++;return {data:offset===0?Array.from({length:500},(_,i)=>({id:'q'+i,empresa_id:'company',cliente_id:'customer',numero:String(i),status:'pendente'})):[],error:null};}};return chain;},storage:{from:()=>({createSignedUrl:async()=>({data:null,error:null})})}};
 const brazil:PortalAccount[]=[{company:{id:'company',nome:'Mec Hidro'},customer:{id:'customer'},orders:[]}];
 await includeCustomerQuotes(admin as any,brazil,'https://project.supabase.co',async()=>null);assertEquals(pages,0);assertEquals(brazil[0].orders,[]);
 const us:PortalAccount[]=[{...brazil[0],company:{id:'company',nome:'MEC HYDRO'},orders:[]}];
 await includeCustomerQuotes(admin as any,us,'https://project.supabase.co',async()=>null);assertEquals(pages,2);assertEquals(us[0].orders.length,500);
});
Deno.test('a delivery date saved on the invoice marks the quote delivered, with or without a work order',async()=>{
 const q={id:'q71',empresa_id:'company',cliente_id:'customer',numero:'0071/26',ordem_servico_id:null,status:'finalizado',created_at:'2026-12-01',data_entrega:'2026-12-19'};
 const rows=[q,{...q,id:'q1',numero:'0040/26'},{...q,id:'q2',numero:'0072/26',ordem_servico_id:'o1'},{...q,id:'q3',numero:'0073/26',data_entrega:null}];
 const admin={from:()=>{const chain:any={select:()=>chain,eq:()=>chain,order:()=>chain,range:async()=>({data:rows,error:null})};return chain;},storage:{from:()=>({createSignedUrl:async()=>({data:null,error:null})})}};
 const accounts:PortalAccount[]=[{company:{id:'company',nome:'MEC HYDRO'},customer:{id:'customer'},orders:[{id:'o1',data_entrada:'2026-12-01',work_order_id:'o1',quote_id:'q1',delivery:{photo_url:null,signature_url:null,signed_at:null,delivered_at:null}}]}];
 await includeCustomerQuotes(admin as any,accounts,'https://project.supabase.co',async()=>null);
 const by=(id:string)=>accounts[0].orders.find(o=>o.id===id)!;
 for(const id of ['q71','o1','q2'])assertEquals(by(id).data_documento_entrega,'2026-12-19T12:00:00');
 assertEquals((by('q71').delivery as any)?.delivered_at,'2026-12-19T12:00:00');
 assertEquals((by('o1').delivery as any)?.delivered_at,'2026-12-19T12:00:00');
 assertEquals(by('q3').data_documento_entrega,null);
});
