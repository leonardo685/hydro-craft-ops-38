import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { enrichPortalMedia, type PortalAccount } from './media.ts';
import { includeCustomerQuotes } from './quotes.ts';
import { attachScope } from './scope.ts';
import { verifiedPortalEmail, portalReportArgs } from './access.ts';
import { signLinkToken, verifyLinkToken, safeOrigin, isEnglishCompany, esc, loginAlertRecipient, createMailToken, hashMailToken } from './links.ts';
import { sendSmtp } from '../_shared/smtp.ts';
import { fileLinks, readFileTicket, ticketStillAllowed } from './files.ts';
import { attachComments, hideInternalNumbers, activityEmail, onDashboard, type Activity } from './activity.ts';

const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version', 'Access-Control-Allow-Methods':'GET, POST, OPTIONS' };
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,'Content-Type':'application/json'}});

const uuid=z.string().uuid(), token=z.string().min(40).max(200), code=z.string().min(40).max(100), email=z.string().trim().toLowerCase().email().max(254), origin=z.string().max(300).optional(), password=z.string().min(8).max(72);
const Body=z.discriminatedUnion('action',[
  z.object({action:z.literal('link'),empresa_id:uuid,cliente_id:uuid,origin,replace:z.boolean().optional()}),
  z.object({action:z.literal('send'),empresa_id:uuid,cliente_id:uuid,origin,emails:z.array(email).min(1).max(10)}),
  z.object({action:z.literal('preview'),empresa_id:uuid,cliente_id:uuid}),
  z.object({action:z.literal('reply'),empresa_id:uuid,cliente_id:uuid,ordem_id:uuid,body:z.string().trim().min(1).max(2000)}),
  z.object({action:z.literal('invite'),token}),
  z.object({action:z.literal('register'),token,email,password,origin}),
  z.object({action:z.literal('confirm'),code}),
  z.object({action:z.literal('recover'),email,token:token.optional(),origin}),
  z.object({action:z.literal('reset'),code,password}),
  z.object({action:z.literal('claim'),token}),
  z.object({action:z.literal('comment'),ordem_id:uuid,body:z.string().trim().min(1).max(2000)}),
  z.object({action:z.literal('approve'),ordem_id:uuid.optional(),quote_id:uuid.optional(),numero_pedido:z.string().trim().max(60).optional()}),
]);
type Admin=SupabaseClient;
const env=(name:string)=>Deno.env.get(name)||'';
const secret=()=>env('SUPABASE_SERVICE_ROLE_KEY');

function mailer(){
  const user=env('GMAIL_USER'),pass=env('GMAIL_APP_PASSWORD').replace(/\s+/g,'');
  if(!user||!pass)throw new Error('Email is not configured');
  return (fromName:string,to:string[],subject:string,html:string)=>sendSmtp(user,pass,`${fromName} <${user}>`,to,subject,html,[]);
}
const button=(href:string,label:string)=>`<p style="margin:28px 0"><a href="${esc(href)}" style="background:#d92b2b;color:#fff;padding:13px 22px;border-radius:6px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;
const wrap=(body:string,company:string)=>`<div style="font-family:Arial,sans-serif;max-width:600px;color:#222;line-height:1.5">${body}<p>${esc(company)}</p></div>`;

/** Staff may act only on customers of a company they belong to. */
async function staffCustomer(admin:Admin,req:Request,empresaId:string,clienteId:string){
  const authorization=req.headers.get('Authorization');
  if(!authorization?.startsWith('Bearer '))return null;
  const {data:auth,error}=await admin.auth.getUser(authorization.slice(7).trim());
  if(error||!auth.user)return null;
  const {data:member}=await admin.from('user_empresas').select('id').eq('user_id',auth.user.id).eq('empresa_id',empresaId).limit(1);
  if(!member?.length)return null;
  const {data:customer}=await admin.from('clientes').select('id,nome,empresa_id').eq('id',clienteId).eq('empresa_id',empresaId).maybeSingle();
  const {data:company}=await admin.from('empresas').select('id,nome,logo_url').eq('id',empresaId).maybeSingle();
  return customer&&company?{userId:auth.user.id,email:(auth.user.email||'').toLowerCase(),customer,company}:null;
}

async function customerLink(admin:Admin,empresaId:string,clienteId:string,userId:string,replace=false){
  if(replace){const {error}=await admin.from('customer_portal_links').delete().eq('empresa_id',empresaId).eq('cliente_id',clienteId);if(error)throw error;}
  const find=async()=>(await admin.from('customer_portal_links').select('id,last_sent_at,last_sent_to').eq('empresa_id',empresaId).eq('cliente_id',clienteId).maybeSingle()).data;
  let row=await find();
  if(!row){
    const {error}=await admin.from('customer_portal_links').upsert({empresa_id:empresaId,cliente_id:clienteId,created_by:userId},{onConflict:'empresa_id,cliente_id',ignoreDuplicates:true});
    if(error)throw error;
    row=await find();
  }
  if(!row)throw new Error('Link unavailable');
  return {row,token:await signLinkToken(row.id,secret())};
}

/** Resolves a personalized link to its customer and company; null when replaced or forged. */
async function invitation(admin:Admin,value:string){
  const id=await verifyLinkToken(value,secret());
  if(!id)return null;
  const {data:link}=await admin.from('customer_portal_links').select('empresa_id,cliente_id').eq('id',id).maybeSingle();
  if(!link)return null;
  const {data:customer}=await admin.from('clientes').select('id,nome').eq('id',link.cliente_id).eq('empresa_id',link.empresa_id).maybeSingle();
  const {data:company}=await admin.from('empresas').select('id,nome,logo_url').eq('id',link.empresa_id).maybeSingle();
  return customer&&company?{customer,company}:null;
}

async function issueMailToken(admin:Admin,address:string,kind:'confirm'|'reset',hours:number){
  const value=createMailToken();
  const {error}=await admin.from('customer_portal_tokens').insert({email:address,token_hash:await hashMailToken(value),kind,expires_at:new Date(Date.now()+hours*3_600_000).toISOString()});
  if(error)throw error;
  return value;
}
/** Marks the emailed token used and returns its email; null when unknown, expired or already used. */
async function consumeMailToken(admin:Admin,value:string,kind:'confirm'|'reset'){
  const {data}=await admin.from('customer_portal_tokens').update({consumed_at:new Date().toISOString()}).eq('token_hash',await hashMailToken(value)).eq('kind',kind).is('consumed_at',null).gt('expires_at',new Date().toISOString()).select('email');
  return data?.length===1?data[0].email as string:null;
}
async function accountId(admin:Admin,address:string){
  const {data}=await admin.rpc('customer_portal_auth_user',{p_email:address});
  return typeof data==='string'?data:null;
}

async function notifyLogins(admin:Admin,accounts:PortalAccount[],userEmail:string){
  for(const account of accounts){
    const customer=account.customer as {id:string;nome:string}|undefined;
    if(!customer?.id||!account.company?.id)continue;
    const since=new Date(Date.now()-60_000).toISOString();
    const {data:recent}=await admin.from('customer_portal_logins').select('id').eq('empresa_id',account.company.id).eq('cliente_id',customer.id).eq('email',userEmail).gte('created_at',since).limit(1);
    if(recent?.length)continue; // the same sign-in reported twice
    const {data:row,error}=await admin.from('customer_portal_logins').insert({empresa_id:account.company.id,cliente_id:customer.id,email:userEmail}).select('id').single();
    if(error||!row)continue;
    try{
      const {data:company}=await admin.from('empresas').select('nome,email,configuracoes').eq('id',account.company.id).maybeSingle();
      const to=company&&loginAlertRecipient(company);
      if(!company||!to)continue;
      const en=isEnglishCompany(company.nome),when=new Date().toLocaleString(en?'en-US':'pt-BR',{timeZone:en?'America/Chicago':'America/Sao_Paulo',dateStyle:'medium',timeStyle:'short'});
      const html=wrap(en?`<h2>Customer portal login</h2><p><strong>${esc(customer.nome)}</strong> signed in to the customer dashboard.</p><p>Email: ${esc(userEmail)}<br>Time: ${esc(when)}</p>`:`<h2>Login no portal do cliente</h2><p><strong>${esc(customer.nome)}</strong> entrou no dashboard do cliente.</p><p>E-mail: ${esc(userEmail)}<br>Horário: ${esc(when)}</p>`,company.nome);
      await mailer()(company.nome,[to],en?`Customer login - ${customer.nome}`:`Login de cliente - ${customer.nome}`,html);
      await admin.from('customer_portal_logins').update({notified:true}).eq('id',row.id);
    }catch(e){console.error('Login alert failed',e instanceof Error?e.message:'');}
  }
}

/** Keeps slow email work from delaying the customer's answer. */
async function background(work:Promise<unknown>){
  const runtime=(globalThis as {EdgeRuntime?:{waitUntil?:(p:Promise<unknown>)=>void}}).EdgeRuntime;
  if(runtime?.waitUntil)runtime.waitUntil(work);else await work;
}
/** Tells the company about a customer's comment or approval; a failed email never undoes the action. */
async function notifyActivity(admin:Admin,kind:'comment'|'approval',info:Activity&{empresa_id:string;id?:string},userEmail:string){
  try{
    const {data:company}=await admin.from('empresas').select('nome,email,configuracoes').eq('id',info.empresa_id).maybeSingle();
    const to=company&&loginAlertRecipient(company);
    if(!company||!to)return;
    const mail=activityEmail(kind,info,userEmail,isEnglishCompany(company.nome));
    await mailer()(company.nome,[to],mail.subject,wrap(mail.html,company.nome));
    if(kind==='comment'&&info.id)await admin.from('customer_portal_comments').update({notified:true}).eq('id',info.id);
  }catch(e){console.error('Customer activity alert failed',e instanceof Error?e.message:'');}
}

async function report(admin:Admin,req:Request,url:string,login:boolean){
  const client=createClient(url,env('SUPABASE_ANON_KEY'),{auth:{persistSession:false}});
  const userEmail=await verifiedPortalEmail(client.auth,req.headers.get('Authorization'));
  if(!userEmail) return json({error:'Please sign in to view your orders.'},401);
  // Caller-supplied customer/company/user IDs are never accepted.
  const {data,error}=await admin.rpc('customer_portal_report',portalReportArgs(userEmail));
  if(error) { console.error('Customer report unavailable',error.code); return json({error:'Unable to load orders. Please try again.'},500); }
  const accounts=attachScope((data || []) as PortalAccount[]);
  const link=fileLinks(secret(),url,{m:userEmail});
  try { await enrichPortalMedia(admin,accounts,url,link); }
  catch { for(const account of accounts)account.media_unavailable=true; console.error('Customer portal media unavailable'); }
  try { await attachComments(admin,accounts); } catch { console.error('Customer portal comments unavailable'); }
  await includeCustomerQuotes(admin,accounts,url,link);
  hideInternalNumbers(accounts);
  if(login&&accounts.length) await background(notifyLogins(admin,accounts,userEmail).catch(()=>{}));
  return json({accounts});
}

/** Opens one dashboard file: access is checked again on every request, then the browser is sent to a one-minute storage link. */
async function openFile(admin:Admin,req:Request){
  const denied=()=>new Response('This file is no longer available.',{status:403,headers:{...cors,'Content-Type':'text/plain','Cache-Control':'no-store'}});
  const ticket=await readFileTicket(secret(),new URL(req.url).searchParams.get('f'));
  if(!ticket||!(await ticketStillAllowed(admin,ticket))) return denied();
  const {data,error}=await admin.storage.from(ticket.b).createSignedUrl(ticket.p,60);
  if(error||!data?.signedUrl) return new Response('File not found.',{status:404,headers:{...cors,'Content-Type':'text/plain','Cache-Control':'no-store'}});
  return new Response(null,{status:302,headers:{...cors,Location:data.signedUrl,'Cache-Control':'no-store'}});
}

Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers:cors});
  if(req.method!=='POST'&&req.method!=='GET') return json({error:'Method not allowed'},405);
  try {
    const url=env('SUPABASE_URL');
    const admin=createClient(url,secret(),{auth:{persistSession:false}});
    if(req.method==='GET') return await openFile(admin,req);
    const raw=await req.json().catch(()=>({})) as Record<string,unknown>;
    if(typeof raw?.action!=='string') return await report(admin,req,url,raw?.login===true);
    const parsed=Body.safeParse(raw);
    if(!parsed.success) return json({error:'Invalid request.',details:parsed.error.flatten().fieldErrors},400);
    const body=parsed.data;

    if(body.action==='link'||body.action==='send'||body.action==='preview'||body.action==='reply'){
      const staff=await staffCustomer(admin,req,body.empresa_id,body.cliente_id);
      if(!staff) return json({error:'Not authorized.'},403);
      if(body.action==='preview'){
        const {data,error}=await admin.rpc('customer_portal_report_for_customer',{p_empresa_id:body.empresa_id,p_cliente_id:body.cliente_id});
        if(error) return json({error:'Unable to load the dashboard.'},500);
        const accounts=attachScope((data||[]) as PortalAccount[]);
        const link=fileLinks(secret(),url,{s:staff.userId});
        try { await enrichPortalMedia(admin,accounts,url,link); } catch { for(const a of accounts)a.media_unavailable=true; }
        try { await attachComments(admin,accounts); } catch { console.error('Customer portal comments unavailable'); }
        await includeCustomerQuotes(admin,accounts,url,link);
        hideInternalNumbers(accounts);
        return json({accounts});
      }
      if(body.action==='reply'){
        // A team comment may only go on a job this customer already sees on the dashboard.
        const {data,error}=await admin.rpc('customer_portal_report_for_customer',{p_empresa_id:body.empresa_id,p_cliente_id:body.cliente_id});
        if(error) return json({error:'Unable to save the comment. Please try again.'},500);
        if(!onDashboard((data||[]) as PortalAccount[],body.empresa_id,body.ordem_id)) return json({error:"This job is not on this customer's dashboard."},404);
        const {data:saved,error:failed}=await admin.from('customer_portal_comments').insert({empresa_id:body.empresa_id,cliente_id:body.cliente_id,ordem_servico_id:body.ordem_id,author_email:staff.email||'team',body:body.body,from_staff:true}).select('id,body,author_email,created_at,from_staff').single();
        if(failed||!saved){ console.error('Team comment failed',failed?.code); return json({error:'Unable to save the comment. Please try again.'},500); }
        return json({comment:saved});
      }
      const {row,token:value}=await customerLink(admin,body.empresa_id,body.cliente_id,staff.userId,body.action==='link'&&body.replace===true);
      const link=`${safeOrigin(body.origin)}/customer-portal/${value}`;
      if(body.action==='link') return json({link,last_sent_at:row.last_sent_at,last_sent_to:row.last_sent_to});
      const en=isEnglishCompany(staff.company.nome);
      const html=wrap(en
        ?`<h2>Your customer dashboard</h2><p>Hello ${esc(staff.customer.nome)},</p><p>Use your personal link to follow your orders, photos, videos and delivery records. On your first visit, register your email and create a password.</p>${button(link,'Open my dashboard')}<p style="font-size:12px;color:#666">This link is personal to your company. Please do not forward it.</p>`
        :`<h2>Seu dashboard de cliente</h2><p>Olá ${esc(staff.customer.nome)},</p><p>Use o seu link pessoal para acompanhar ordens, fotos, vídeos e registros de entrega. No primeiro acesso, cadastre seu e-mail e crie uma senha.</p>${button(link,'Abrir meu dashboard')}<p style="font-size:12px;color:#666">Este link é exclusivo da sua empresa. Não o encaminhe.</p>`,staff.company.nome);
      const to=[...new Set(body.emails)];
      try { for(const recipient of to) await mailer()(staff.company.nome,[recipient],en?`Your customer dashboard - ${staff.company.nome}`:`Seu dashboard de cliente - ${staff.company.nome}`,html); }
      catch(e){ console.error('Dashboard link email failed',e instanceof Error?e.message:''); return json({error:'Unable to send the email.'},502); }
      await admin.from('customer_portal_links').update({last_sent_at:new Date().toISOString(),last_sent_to:to.join(', ')}).eq('id',row.id);
      return json({success:true,link});
    }

    if(body.action==='confirm'){
      const address=await consumeMailToken(admin,body.code,'confirm');
      const id=address&&await accountId(admin,address);
      if(!id) return json({error:'This confirmation link is invalid or expired.'},400);
      const {error}=await admin.auth.admin.updateUserById(id,{email_confirm:true});
      return error?json({error:'Unable to confirm the email. Please try again.'},500):json({success:true,email:address});
    }

    if(body.action==='reset'){
      const address=await consumeMailToken(admin,body.code,'reset');
      const id=address&&await accountId(admin,address);
      if(!id) return json({error:'This reset link is invalid or expired.'},400);
      // Opening the emailed link proves the mailbox, so the email is confirmed along with the new password.
      const {error}=await admin.auth.admin.updateUserById(id,{password:body.password,email_confirm:true});
      return error?json({error:'Unable to save the password. Please try again.'},500):json({success:true,email:address});
    }

    if(body.action==='recover'){
      const invite=body.token?await invitation(admin,body.token):null;
      const since=new Date(Date.now()-60_000).toISOString();
      const {data:recent}=await admin.from('customer_portal_tokens').select('id').eq('email',body.email).eq('kind','reset').gte('created_at',since).limit(1);
      if(!recent?.length&&await accountId(admin,body.email)){
        const value=await issueMailToken(admin,body.email,'reset',1);
        const link=`${safeOrigin(body.origin)}/customer-portal${invite&&body.token?`/${body.token}`:''}?reset=${encodeURIComponent(value)}`;
        const name=invite?.company.nome||'Customer Portal',en=!invite||isEnglishCompany(invite.company.nome);
        try { await mailer()(name,[body.email],en?'Reset your customer portal password':'Redefina a senha do portal do cliente',wrap(en?`<h2>Reset your password</h2><p>Use the button below to choose a new password for the customer portal. The link works for one hour.</p>${button(link,'Choose a new password')}<p style="font-size:12px;color:#666">If you did not request this, ignore this email.</p>`:`<h2>Redefinir senha</h2><p>Use o botão abaixo para escolher uma nova senha do portal do cliente. O link vale por uma hora.</p>${button(link,'Escolher nova senha')}<p style="font-size:12px;color:#666">Se você não pediu isso, ignore este e-mail.</p>`,name)); }
        catch(e){ console.error('Recovery email failed',e instanceof Error?e.message:''); return json({error:'Unable to send the email.'},502); }
      }
      return json({success:true}); // same answer whether or not the email has an account
    }

    if(body.action==='comment'||body.action==='approve'){
      if(body.action==='approve'&&!body.quote_id&&!body.ordem_id)return json({error:'Choose a quote.'},400);
      // Only the verified signed-in email decides which order may be touched; the database checks ownership again.
      const client=createClient(url,env('SUPABASE_ANON_KEY'),{auth:{persistSession:false}});
      const userEmail=await verifiedPortalEmail(client.auth,req.headers.get('Authorization'));
      if(!userEmail) return json({error:'Please sign in.'},401);
      const {data,error}=body.action==='comment'
        ?await admin.rpc('customer_portal_add_comment',{p_email:userEmail,p_ordem_id:body.ordem_id,p_body:body.body})
        :body.quote_id?await admin.rpc('customer_portal_approve_saved_quote',{p_email:userEmail,p_quote_id:body.quote_id,p_numero_pedido:body.numero_pedido||''})
        :await admin.rpc('customer_portal_approve_quote',{p_email:userEmail,p_ordem_id:body.ordem_id,p_numero_pedido:body.numero_pedido||''});
      if(error||!data){
        if(error?.code==='42501') return json({error:'This order is not available for your account.'},403);
        if(error?.code==='P0002') return json({error:'This quote is no longer awaiting approval.'},409);
        console.error('Customer activity failed',error?.code);
        return json({error:'Unable to complete the request. Please try again.'},500);
      }
      const info=data as Activity&{empresa_id:string;id?:string;created_at?:string;author_email?:string};
      await background(notifyActivity(admin,body.action==='comment'?'comment':'approval',info,userEmail));
      return body.action==='comment'
        ?json({comment:{id:info.id,body:info.body,author_email:info.author_email,created_at:info.created_at}})
        :json({success:true,quote_numero:info.quote_numero,numero_pedido:info.numero_pedido});
    }

    const invite=await invitation(admin,body.token);
    if(!invite) return json({error:'This link is no longer valid. Ask your service provider for a new one.'},404);
    if(body.action==='invite') return json({customer:{nome:invite.customer.nome},company:{nome:invite.company.nome,logo_url:invite.company.logo_url}});

    if(body.action==='register'){
      // Only brand-new accounts take the typed password; an existing email must prove ownership by signing in or resetting.
      const created=await admin.auth.admin.createUser({email:body.email,password:body.password,email_confirm:false});
      if(created.error||!created.data.user) return json({status:'exists'});
      const en=isEnglishCompany(invite.company.nome);
      try {
        const value=await issueMailToken(admin,body.email,'confirm',48);
        const link=`${safeOrigin(body.origin)}/customer-portal/${body.token}?confirm=${encodeURIComponent(value)}`;
        await mailer()(invite.company.nome,[body.email],en?'Confirm your customer portal account':'Confirme sua conta do portal do cliente',wrap(en?`<h2>Confirm your email</h2><p>Confirm your email to open the ${esc(invite.customer.nome)} dashboard, then sign in with the password you created.</p>${button(link,'Confirm my email')}`:`<h2>Confirme seu e-mail</h2><p>Confirme seu e-mail para abrir o dashboard de ${esc(invite.customer.nome)} e depois entre com a senha que você criou.</p>${button(link,'Confirmar meu e-mail')}`,invite.company.nome));
      } catch(e){ console.error('Confirmation email failed',e instanceof Error?e.message:''); await admin.auth.admin.deleteUser(created.data.user.id); return json({error:'Unable to send the confirmation email. Please try again.'},502); }
      return json({status:'confirm'});
    }

    // claim: the verified signed-in email gains access to this link's customer only.
    const client=createClient(url,env('SUPABASE_ANON_KEY'),{auth:{persistSession:false}});
    const userEmail=await verifiedPortalEmail(client.auth,req.headers.get('Authorization'));
    if(!userEmail) return json({error:'Please sign in.'},401);
    const {data:existing}=await admin.from('customer_portal_access').select('id,ativo').eq('empresa_id',invite.company.id).eq('cliente_id',invite.customer.id).eq('email',userEmail).maybeSingle();
    if(existing) return existing.ativo?json({success:true}):json({error:'Access for this email was disabled. Contact your service provider.'},403);
    const {error}=await admin.from('customer_portal_access').insert({empresa_id:invite.company.id,cliente_id:invite.customer.id,email:userEmail,ativo:true});
    if(error&&error.code!=='23505') return json({error:'Unable to enable access. Please try again.'},500);
    return json({success:true});
  } catch(e) { console.error('Customer portal error',e instanceof Error?e.message:''); return json({error:'Unable to complete the request. Please try again.'},500); }
});
