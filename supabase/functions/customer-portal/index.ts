import { createClient } from 'npm:@supabase/supabase-js@2';
import { enrichPortalMedia, type PortalAccount } from './media.ts';
import { verifiedPortalEmail, portalReportArgs } from './access.ts';
const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers:cors});
  if(req.method!=='POST') return json({error:'Method not allowed'},405);
  try {
    const url=Deno.env.get('SUPABASE_URL') || '';
    const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY') || '',{auth:{persistSession:false}});
    const email=await verifiedPortalEmail(client.auth,req.headers.get('Authorization'));
    if(!email) return json({error:'Please sign in to view your orders.'},401);
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',{auth:{persistSession:false}});
    // Caller-supplied customer/company/user IDs are never accepted.
    const {data,error}=await admin.rpc('customer_portal_report',portalReportArgs(email));
    if(error) { console.error('Customer report unavailable',error.code); return json({error:'Unable to load orders. Please try again.'},500); }
    const accounts=(data || []) as PortalAccount[];
    try { await enrichPortalMedia(admin,accounts,url); }
    catch { for(const account of accounts)account.media_unavailable=true; console.error('Customer portal media unavailable'); }
    return json({accounts});
  } catch { return json({error:'Unable to load orders. Please try again.'},500); }
});
