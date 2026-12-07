import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { verifiedPortalUser } from './access.ts';
Deno.test('anonymous access is blocked before report retrieval',async()=>{
 let called=false;const auth={getUser:async()=>{called=true;return {data:{user:{id:'real'}},error:null};}};
 assertEquals(await verifiedPortalUser(auth,null),null);assertEquals(called,false);
});
Deno.test('invalid bearer cannot request customer report',async()=>{
 const auth={getUser:async()=>({data:{user:null},error:new Error('Invalid token')})};
 assertEquals(await verifiedPortalUser(auth,'Bearer invalid'),null);
});
Deno.test('report identity comes only from server-validated user',async()=>{
 const auth={getUser:async()=>({data:{user:{id:'verified-user'}},error:null})};
 assertEquals(await verifiedPortalUser(auth,'Bearer valid'), 'verified-user');
});
