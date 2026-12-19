import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3';
import { safeOrigin } from '../_shared/origin.ts';
import { sendSmtp } from '../_shared/smtp.ts';
import { partsEmail, savedEmails, esc, orderParts, supportsOrderRequest } from './content.ts';
const schema=z.object({empresaId:z.string().uuid(),cotacaoId:z.string().uuid().optional(),supplierIds:z.array(z.string().uuid()).min(1).max(30).transform(v=>[...new Set(v)]).optional(),orcamentoId:z.string().uuid().optional(),itemIds:z.array(z.string().uuid()).min(1).max(200).transform(v=>[...new Set(v)]).optional(),ordemId:z.string().uuid().optional(),partIndexes:z.array(z.number().int().min(0).max(999)).min(1).max(200).transform(v=>[...new Set(v)]).optional(),recipients:z.array(z.object({fornecedorId:z.string().uuid(),email:z.string().email().max(254).transform(v=>v.toLowerCase())})).min(1).max(30).default([]),mensagem:z.string().max(3000).default('')}).refine(b=>b.cotacaoId?!!b.supplierIds&&!b.ordemId&&!b.orcamentoId:b.ordemId?b.recipients.length>0&&!!b.partIndexes&&!b.orcamentoId&&!b.itemIds:b.recipients.length>0&&!!b.orcamentoId&&!!b.itemIds,{message:'Send either a quote with its items or an order with its parts'});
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
    if (b.cotacaoId) {
      const quote = await client.from('cotacoes').select('id,numero,observacoes,prazo_resposta').eq('empresa_id',b.empresaId).eq('id',b.cotacaoId).single();
      if(quote.error || !quote.data) return json({error:'Quotation unavailable in this company'},403);
      const [items, invites, company] = await Promise.all([
        client.from('cotacao_itens').select('descricao,quantidade,unidade').eq('cotacao_id',b.cotacaoId).order('created_at'),
        client.from('cotacao_fornecedores').select('id,fornecedor_id,fornecedor_nome,fornecedor_email,token_publico').eq('cotacao_id',b.cotacaoId).in('id',b.supplierIds!),
        client.from('empresas').select('nome').eq('id',b.empresaId).single(),
      ]);
      if(items.error || invites.error || company.error || !items.data?.length || invites.data?.length!==b.supplierIds!.length || !company.data) return json({error:'Items or selected suppliers unavailable'},403);
      if(invites.data.some(f=>!z.string().email().safeParse(f.fornecedor_email).success)) return json({error:'Each selected supplier needs a saved email'},400);
      const login=Deno.env.get('GMAIL_USER'), password=Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s+/g,'');
      if(!login||!password) return json({error:'Email service not configured'},503);
      const name=company.data.nome.replace(/[\r\n<>]/g,' '), en=supportsOrderRequest(name);
      const origin=safeOrigin(req.headers.get('Origin'));
      const subject=`${en?'Request for quotation':'Solicitação de cotação'} - ${quote.data.numero.replace(/[\r\n]/g,' ')} - ${name}`;
      const results=[];
      for(const f of invites.data) {
        const link=`${origin}/cotacao/${encodeURIComponent(f.token_publico)}`;
        const html=partsEmail(items.data.map(i=>({...i,quantidade:Number(i.quantidade)})),quote.data.observacoes||'',en)+
          (quote.data.prazo_resposta?`<p>${en?'Please reply by':'Responda até'}: ${esc(quote.data.prazo_resposta)}</p>`:'')+
          `<p><a href="${esc(link)}">${en?'Submit prices and delivery time':'Informar preços e prazo de entrega'}</a></p><p>${esc(name)}</p>`;
        try {
          await sendSmtp(login,password,`${name} <${login}>`,[f.fornecedor_email!],subject,html,[]);
          const saved=await client.from('cotacao_fornecedores').update({enviado_em:new Date().toISOString()}).eq('cotacao_id',b.cotacaoId).eq('id',f.id);
          results.push({supplierId:f.id,sent:true,recorded:!saved.error});
        } catch { results.push({supplierId:f.id,sent:false}); }
      }
      return json({results});
    }
    if(b.ordemId){
      // Parts of a saved service order: recorded as a supplier quotation in Purchasing, then emailed.
      const [order,suppliers,company]=await Promise.all([
        client.from('ordens_servico').select('id,pecas_necessarias').eq('empresa_id',b.empresaId).eq('id',b.ordemId).single(),
        client.from('fornecedores').select('id,nome,email,email_cotacao,emails_adicionais,whatsapp,telefone,prazo_pagamento_padrao_dias').eq('empresa_id',b.empresaId).in('id',b.recipients.map(r=>r.fornecedorId)),
        client.from('empresas').select('nome').eq('id',b.empresaId).single()
      ]);
      if(order.error||suppliers.error||company.error||!order.data||suppliers.data?.length!==b.recipients.length)return json({error:'Order or suppliers unavailable in this company'},403);
      if(!supportsOrderRequest(company.data.nome))return json({error:'Not available for this company'},403);
      const parts=orderParts(order.data.pecas_necessarias,b.partIndexes!);
      if(!parts)return json({error:'Parts require description and positive quantity'},400);
      if(b.recipients.some(r=>!savedEmails(suppliers.data!.find(s=>s.id===r.fornecedorId)!).includes(r.email)))return json({error:'Choose a saved supplier email'},400);
      const login=Deno.env.get('GMAIL_USER'),password=Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s+/g,'');if(!login||!password)return json({error:'Email service not configured'},503);
      const number=await client.rpc('gerar_proximo_numero_cotacao',{p_empresa_id:b.empresaId});
      if(number.error||!number.data)return json({error:'Unable to record the supplier request'},500);
      const request=await client.from('cotacoes').insert({empresa_id:b.empresaId,numero:number.data as string,status:'aberta',observacoes:b.mensagem||null,criado_por:user.user.id}).select('id,numero').single();
      if(request.error||!request.data)return json({error:'Unable to record the supplier request'},500);
      const lines=await client.from('cotacao_itens').insert(parts.map(p=>({cotacao_id:request.data.id,descricao:p.descricao,quantidade:p.quantidade,unidade:'un',ordem_servico_id:b.ordemId})));
      const invited=lines.error?null:await client.from('cotacao_fornecedores').insert(b.recipients.map(r=>{const s=suppliers.data!.find(x=>x.id===r.fornecedorId)!;return {cotacao_id:request.data.id,fornecedor_id:s.id,fornecedor_nome:s.nome,fornecedor_email:r.email,fornecedor_whatsapp:s.whatsapp||s.telefone||null,prazo_pagamento_dias:s.prazo_pagamento_padrao_dias||28};})).select('id,fornecedor_id');
      if(!invited||invited.error){await client.from('cotacoes').delete().eq('empresa_id',b.empresaId).eq('id',request.data.id);return json({error:'Unable to record the supplier request'},500);}
      const companyName=company.data.nome.replace(/[\r\n<>]/g,' ');
      const html=partsEmail(parts,b.mensagem,true)+`<p>${esc(companyName)}</p>`;
      const subject=`Parts quotation - ${request.data.numero.replace(/[\r\n]/g,' ')} - ${companyName}`;
      const results=[];
      for(const r of b.recipients){try{await sendSmtp(login,password,`${companyName} <${login}>`,[r.email],subject,html,[]);results.push({...r,sent:true});}catch{results.push({...r,sent:false});}}
      const delivered=results.filter(r=>r.sent).map(r=>invited.data!.find(i=>i.fornecedor_id===r.fornecedorId)?.id).filter(Boolean);
      if(delivered.length)await client.from('cotacao_fornecedores').update({enviado_em:new Date().toISOString()}).in('id',delivered);
      return json({results,numero:request.data.numero});
    }
    const [quote,items,suppliers,company]=await Promise.all([
      client.from('orcamentos').select('id,numero').eq('empresa_id',b.empresaId).eq('id',b.orcamentoId).single(),
      client.from('itens_orcamento').select('id,descricao,codigo,quantidade').eq('empresa_id',b.empresaId).eq('orcamento_id',b.orcamentoId!).eq('tipo','peca').in('id',b.itemIds!).order('created_at').order('id'),
      client.from('fornecedores').select('id,email,email_cotacao,emails_adicionais').eq('empresa_id',b.empresaId).in('id',b.recipients.map(r=>r.fornecedorId)),
      client.from('empresas').select('nome').eq('id',b.empresaId).single()
    ]);
    if(quote.error||items.error||suppliers.error||company.error||!quote.data||items.data?.length!==b.itemIds!.length||suppliers.data?.length!==b.recipients.length)return json({error:'Quote, parts or suppliers unavailable in this company'},403);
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
