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
 const auth={getUser:async()=>({data:{user:{id:'verified-user',email:' Customer@Example.com ',email_confirmed_at:'2026-01-01T00:00:00Z'}},error:null})};
 const email=await verifiedPortalEmail(auth,'Bearer valid');
 assertEquals(email, 'customer@example.com');
 assertEquals(portalReportArgs(email!), {p_email:'customer@example.com'});
});
Deno.test('users without an authenticated email cannot request a report',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'phone-only-user',email_confirmed_at:'2026-01-01T00:00:00Z'}},error:null})};
 assertEquals(await verifiedPortalEmail(auth,'Bearer valid'),null);
});
Deno.test('an authentication error never authorizes a returned email',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'user',email:'customer@example.com',email_confirmed_at:'2026-01-01T00:00:00Z'}},error:new Error('Expired token')})};
 assertEquals(await verifiedPortalEmail(auth,'Bearer expired'),null);
});
Deno.test('an account whose email was never confirmed cannot open a dashboard',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'unconfirmed',email:'customer@example.com',email_confirmed_at:null}},error:null})};
 assertEquals(await verifiedPortalEmail(auth,'Bearer valid'),null);
});
