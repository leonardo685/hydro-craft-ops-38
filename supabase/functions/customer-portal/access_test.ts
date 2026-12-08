import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { verifiedPortalEmail, portalReportArgs } from './access.ts';
Deno.test('anonymous access is blocked before report retrieval',async()=>{
 let called=false;const auth={getUser:async()=>{called=true;return {data:{user:{id:'real'}},error:null};}};
 assertEquals(await verifiedPortalEmail(auth,null),null);assertEquals(called,false);
});
Deno.test('invalid bearer cannot request customer report',async()=>{
 const auth={getUser:async()=>({data:{user:null},error:new Error('Invalid token')})};
 assertEquals(await verifiedPortalEmail(auth,'Bearer invalid'),null);
});
Deno.test('report identity comes only from server-validated user',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'verified-user',email:' Customer@Example.com '}},error:null})};
 const email=await verifiedPortalEmail(auth,'Bearer valid');
 assertEquals(email, 'customer@example.com');
 assertEquals(portalReportArgs(email!), {p_email:'customer@example.com'});
});
Deno.test('users without an authenticated email cannot request a report',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'phone-only-user'}},error:null})};
 assertEquals(await verifiedPortalEmail(auth,'Bearer valid'),null);
});
Deno.test('an authentication error never authorizes a returned email',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'user',email:'customer@example.com'}},error:new Error('Expired token')})};
 assertEquals(await verifiedPortalEmail(auth,'Bearer expired'),null);
});
