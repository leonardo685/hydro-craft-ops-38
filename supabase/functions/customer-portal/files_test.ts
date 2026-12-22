import {assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {createFileTicket,readFileTicket,fileLinks} from './files.ts';
const scope={e:'company',c:'customer',m:'buyer@customer.com',b:'equipamentos',p:'123/photo.jpg'};
Deno.test('a file ticket opens only with its own signature, before it expires',async()=>{
 const t=await createFileTicket('secret',scope,6,0);
 assertEquals((await readFileTicket('secret',t,1000))?.p,'123/photo.jpg');
 assertEquals(await readFileTicket('other-secret',t,1000),null);
 assertEquals(await readFileTicket('secret',t,6*3600*1000+1),null);
 const [body,sig]=t.split('.');
 const forged=btoa(JSON.stringify({...scope,c:'another-customer',x:9e9})).replace(/=+$/,'');
 assertEquals(await readFileTicket('secret',`${forged}.${sig}`,1000),null);
 assertEquals(await readFileTicket('secret',body,1000),null);
});
Deno.test('tickets exist only for dashboard buckets and a known customer account',async()=>{
 let failed=false;try{await createFileTicket('secret',{...scope,b:'documentos'});}catch{failed=true;}
 assertEquals(failed,true);
 const link=fileLinks('secret','https://project.supabase.co',{m:'buyer@customer.com'});
 assertEquals(await link('equipamentos','a.jpg',{company:{id:'company'}}),null);
 assertEquals(await link('equipamentos',null,{company:{id:'company'},customer:{id:'customer'}}),null);
 const url=await link('equipamentos','a.jpg',{company:{id:'company'},customer:{id:'customer'}});
 assertEquals(url!.startsWith('https://project.supabase.co/functions/v1/customer-portal?f='),true);
 assertEquals(url!.includes('token='),false);
});
import {ticketStillAllowed} from './files.ts';
Deno.test('a ticket stops working as soon as the customer access is disabled or the team member leaves',async()=>{
 const db=(rows:Record<string,Record<string,unknown>[]>)=>({from:(table:string)=>{const f:[string,unknown][]=[];const chain:any={select:()=>chain,eq:(k:string,v:unknown)=>{f.push([k,v]);return chain;},limit:async()=>({data:(rows[table]||[]).filter(r=>f.every(([k,v])=>r[k]===v))})};return chain;}});
 const access={empresa_id:'company',cliente_id:'customer',email:'buyer@customer.com',ativo:true};
 const t={e:'company',c:'customer',m:'buyer@customer.com'};
 assertEquals(await ticketStillAllowed(db({customer_portal_access:[access]}),t),true);
 assertEquals(await ticketStillAllowed(db({customer_portal_access:[{...access,ativo:false}]}),t),false);
 assertEquals(await ticketStillAllowed(db({customer_portal_access:[{...access,cliente_id:'other'}]}),t),false);
 const s={e:'company',c:'customer',s:'staff'};
 assertEquals(await ticketStillAllowed(db({user_empresas:[{user_id:'staff',empresa_id:'company'}]}),s),true);
 assertEquals(await ticketStillAllowed(db({user_empresas:[{user_id:'staff',empresa_id:'other'}]}),s),false);
 assertEquals(await ticketStillAllowed(db({}),{e:'company',c:'customer'}),false);
});
