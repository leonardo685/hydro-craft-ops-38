import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3';
import { sendSmtp } from '../_shared/smtp.ts';
import { partsEmail, savedEmails, esc } from './content.ts';
const schema=z.object({empresaId:z.string().uuid(),orcamentoId:z.string().uuid(),itemIds:z.array(z.string().uuid()).min(1).max(200).transform(v=>[...new Set(v)]),recipients:z.array(z.object({fornecedorId:z.string().uuid(),email:z.string().email().max(254).transform(v=>v.toLowerCase())})).min(1).max(30),mensagem:z.string().max(3000).default('')});
Deno.serve(async req=>{
  const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  try {
    const auth=req.headers.get('Authorization'); if(!auth)return json({error:'Unauthorized'},401);
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
    const {data:user,error:authError}=await client.auth.getUser();if(authError||!user.user)return json({error:'Unauthorized'},401);
    const parsed=schema.safeParse(await req.json());if(!parsed.success)return json({error:'Invalid request',details:parsed.error.flatten().fieldErrors},400);
    const b=parsed.data;
    if(new Set(b.recipients.map(r=>r.fornecedorId)).size!==b.recipients.length)return json({error:'Select one email per supplier'},400);
    const [quote,items,suppliers,company]=await Promise.all([
      client.from('orcamentos').select('id,numero').eq('empresa_id',b.empresaId).eq('id',b.orcamentoId).single(),
      client.from('itens_orcamento').select('id,descricao,codigo,quantidade').eq('empresa_id',b.empresaId).eq('orcamento_id',b.orcamentoId).eq('tipo','peca').in('id',b.itemIds).order('created_at').order('id'),
      client.from('fornecedores').select('id,email,email_cotacao,emails_adicionais').eq('empresa_id',b.empresaId).in('id',b.recipients.map(r=>r.fornecedorId)),
      client.from('empresas').select('nome').eq('id',b.empresaId).single()
    ]);
    if(quote.error||items.error||suppliers.error||company.error||!quote.data||items.data?.length!==b.itemIds.length||suppliers.data?.length!==b.recipients.length)return json({error:'Quote, parts or suppliers unavailable in this company'},403);
    if(items.data.some(p=>!p.descricao?.trim()||Number(p.quantidade)<=0))return json({error:'Parts require description and positive quantity'},400);
    if(b.recipients.some(r=>!savedEmails(suppliers.data!.find(s=>s.id===r.fornecedorId)!).includes(r.email)))return json({error:'Choose a saved supplier email'},400);
    const login=Deno.env.get('GMAIL_USER'),password=Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s+/g,'');if(!login||!password)return json({error:'Email service not configured'},503);
    const companyName=company.data.nome.replace(/[\r\n<>]/g,' ');
    const english=/mec\s*hydro/i.test(companyName);
    const html=partsEmail(items.data.map(p=>({...p,descricao:p.descricao||'',quantidade:Number(p.quantidade)})),b.mensagem,english)+`<p>${esc(companyName)}</p>`;
    const subject=`${english?'Parts quotation':'Cotação de peças'} - ${quote.data.numero.replace(/[\r\n]/g,' ')} - ${companyName}`;
    const results=[];
    for(const r of b.recipients){try{await sendSmtp(login,password,`${companyName} <${login}>`,[r.email],subject,html,[]);results.push({...r,sent:true});}catch{results.push({...r,sent:false});}}
    return json({results});
  }catch{return json({error:'Unable to send supplier request'},500);}
});
