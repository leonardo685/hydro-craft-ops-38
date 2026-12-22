import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { sendSmtp } from '../_shared/smtp.ts';
import { safeOrigin } from '../_shared/origin.ts';
import { customerContacts, unsavedRecipients } from '../_shared/contacts.ts';
import { createSigningToken, hashSigningToken, normalizePhone, phonesMatch, validFullName, signatureUrlLifetime } from './validation.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SendSchema = z.object({
  action: z.literal('send'),
  ordemId: z.string().uuid().optional(),
  orcamentoId: z.string().uuid().optional(),
  emails: z.array(z.string().email()).min(1).max(5),
  origin: z.string().url().max(300),
});
const AccessSchema = z.object({
  action: z.literal('access'),
  token: z.string().min(40).max(200),
  phone: z.string().min(8).max(30),
  name: z.string().max(120).optional(),
});
const SignSchema = AccessSchema.extend({
  action: z.literal('sign'),
  signatureBase64: z.string().min(100).max(2_500_000),
});
const BodySchema = z.discriminatedUnion('action', [SendSchema, AccessSchema, SignSchema]);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
const esc = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
const isMecHydro = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').includes('MECHYDRO');
const blank = (value?: string | null) => !value || /^(none|n\/?a|-)$/i.test(value.trim());
const requester = (notes?: string | null) => notes?.match(/Solicitante:\s*([^|]*)/i)?.[1]?.trim() || null;

const QUOTE_FIELDS = 'numero, numero_pedido, equipamento, assunto_proposta, observacoes, numero_nota_entrada';

function serviceClient() {
  return createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
}

async function loadSigningContext(admin: ReturnType<typeof serviceClient>, token: string) {
  const tokenHash = await hashSigningToken(token);
  const { data: link, error: linkError } = await admin.from('delivery_signature_links')
    .select('id, empresa_id, ordem_id, orcamento_id, expires_at, consumed_at')
    .eq('token_hash', tokenHash).maybeSingle();
  if (linkError || !link || new Date(link.expires_at).getTime() <= Date.now()) throw new Error('This signing link is invalid or expired.');

  // A link points at a service order, or at a quote delivered without one; `order` is the signed record either way.
  let order: any = null;
  let ownQuote: any = null;
  if (link.ordem_id) {
    const { data, error } = await admin.from('ordens_servico')
      .select('id, empresa_id, cliente_id, numero_ordem, cliente_nome, equipamento, numero_serie, orcamento_id, assinatura_entrega_path, data_assinatura_entrega')
      .eq('id', link.ordem_id).eq('empresa_id', link.empresa_id).maybeSingle();
    if (!error) order = data;
  } else if (link.orcamento_id) {
    const { data, error } = await admin.from('orcamentos')
      .select(`id, empresa_id, cliente_id, cliente_nome, assinatura_entrega_path, data_assinatura_entrega, ${QUOTE_FIELDS}`)
      .eq('id', link.orcamento_id).eq('empresa_id', link.empresa_id).maybeSingle();
    if (!error && data) {
      ownQuote = data;
      order = { id: data.id, empresa_id: data.empresa_id, cliente_id: data.cliente_id, numero_ordem: '', cliente_nome: data.cliente_nome,
        equipamento: data.equipamento, numero_serie: null, orcamento_id: data.id,
        assinatura_entrega_path: data.assinatura_entrega_path, data_assinatura_entrega: data.data_assinatura_entrega };
    }
  }
  if (!order || (link.consumed_at && !order.assinatura_entrega_path)) throw new Error('This signing link is no longer available.');

  const { data: company } = await admin.from('empresas')
    .select('id, nome, razao_social, endereco, telefone, email, logo_url')
    .eq('id', link.empresa_id).maybeSingle();
  if (!company || !isMecHydro(`${company.nome} ${company.razao_social || ''}`)) throw new Error('Remote signing is not available for this company.');

  let quote: any = ownQuote;
  if (!quote && order.orcamento_id) {
    quote = (await admin.from('orcamentos').select(QUOTE_FIELDS).eq('empresa_id', link.empresa_id).eq('id', order.orcamento_id).maybeSingle()).data;
  }
  if (!quote) {
    quote = (await admin.from('orcamentos').select(QUOTE_FIELDS).eq('empresa_id', link.empresa_id).eq('ordem_servico_id', order.id).order('created_at', { ascending: false }).limit(1)).data?.[0] || null;
  }

  let customer: any = null;
  if (order.cliente_id) {
    customer = (await admin.from('clientes').select('id, nome, telefone').eq('empresa_id', link.empresa_id).eq('id', order.cliente_id).maybeSingle()).data;
  } else if (order.cliente_nome) {
    const matches = (await admin.from('clientes').select('id, nome, telefone').eq('empresa_id', link.empresa_id).eq('nome', order.cliente_nome).limit(2)).data || [];
    if (matches.length === 1) customer = matches[0];
  }

  return { admin, tokenHash, link, order, company, quote, customer };
}

function identify(context: Awaited<ReturnType<typeof loadSigningContext>>, phone: string, name?: string) {
  const normalized = normalizePhone(phone);
  if (normalized.length < 10 || normalized.length > 15) throw new Error('Enter a valid phone number.');
  const recognized = phonesMatch(context.customer?.telefone, normalized);
  if (!recognized && !validFullName(name)) return { requiresName: true as const };
  return {
    requiresName: false as const,
    recognized,
    signerName: recognized ? context.customer.nome : name!.trim(),
    signerPhone: normalized,
  };
}

function receiptData(context: Awaited<ReturnType<typeof loadSigningContext>>, signerName?: string) {
  const { company, order, quote } = context;
  return {
    empresaNome: company.razao_social || company.nome,
    empresaEndereco: company.endereco,
    empresaTelefone: company.telefone,
    empresaEmail: company.email,
    logoUrl: company.logo_url,
    numeroOrdem: order.numero_ordem,
    cliente: order.cliente_nome,
    equipamento: quote?.assunto_proposta || order.equipamento,
    numeroSerie: order.numero_serie,
    po: blank(quote?.numero_pedido) ? null : quote.numero_pedido,
    tag: quote?.equipamento || order.equipamento,
    solicitante: requester(quote?.observacoes),
    quoteNumero: quote?.numero || null,
    shippingOrder: blank(quote?.numero_nota_entrada) ? null : quote.numero_nota_entrada,
    dataEntrega: order.data_assinatura_entrega || null,
    assinaturaDataUrl: null,
    assinaturaNome: signerName || null,
  };
}

/** The image link never outlives the signing link that granted it. */
async function signedSignatureUrl(admin: ReturnType<typeof serviceClient>, path: string | null, linkExpiresAt: string) {
  if (!path) return null;
  const seconds = signatureUrlLifetime(linkExpiresAt);
  if (seconds < 1) return null;
  const { data, error } = await admin.storage.from('delivery-signatures').createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}

async function sendLink(req: Request, body: z.infer<typeof SendSchema>) {
  const authorization = req.headers.get('Authorization');
  if (!authorization) return json({ error: 'Não autorizado' }, 401);
  const userClient = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_ANON_KEY') || '', {
    global: { headers: { Authorization: authorization } },
  });
  const { data: auth, error: authError } = await userClient.auth.getUser();
  if (authError || !auth.user) return json({ error: 'Não autorizado' }, 401);

  if (Boolean(body.ordemId) === Boolean(body.orcamentoId)) return json({ error: 'Informe a ordem ou o orçamento.' }, 400);
  // The caller's own session reads the record, so company membership decides what can be sent.
  let order: { id: string; empresa_id: string; cliente_id: string | null; numero_ordem: string; cliente_nome: string | null; equipamento: string | null; assinatura_entrega_path: string | null } | null = null;
  if (body.ordemId) {
    const { data } = await userClient.from('ordens_servico')
      .select('id, empresa_id, cliente_id, numero_ordem, cliente_nome, equipamento, assinatura_entrega_path')
      .eq('id', body.ordemId).maybeSingle();
    order = data;
  } else {
    const { data } = await userClient.from('orcamentos')
      .select('id, empresa_id, cliente_id, numero, cliente_nome, equipamento, assunto_proposta, assinatura_entrega_path')
      .eq('id', body.orcamentoId).maybeSingle();
    if (data) {
      // A quote that has service orders is signed through them, so its invoice never gets two records.
      const { data: linked } = await userClient.from('ordens_servico').select('id').eq('empresa_id', data.empresa_id).eq('orcamento_id', data.id).limit(1);
      if (linked?.length) return json({ error: 'Este orçamento tem ordem de serviço; envie a assinatura pela ordem.' }, 409);
      order = { id: data.id, empresa_id: data.empresa_id, cliente_id: data.cliente_id, numero_ordem: `Quote ${data.numero}`, cliente_nome: data.cliente_nome,
        equipamento: data.assunto_proposta || data.equipamento, assinatura_entrega_path: data.assinatura_entrega_path };
    }
  }
  if (!order) return json({ error: 'Ordem ou orçamento não encontrado ou sem permissão.' }, 403);
  if (order.assinatura_entrega_path) return json({ error: 'Esta entrega já foi assinada.' }, 409);
  // A signing link is sent only to contacts saved on this delivery's customer, never to an address picked by the request.
  const recipients = [...new Set(body.emails.map(e => e.trim().toLowerCase()))];
  const outside = unsavedRecipients(recipients, await customerContacts(userClient, order.empresa_id, order.cliente_id, order.cliente_nome));
  if (outside.length) return json({ error: `Save ${outside.join(', ')} on the customer's record before sending the signature link to it.` }, 400);
  const target = body.ordemId ? { ordem_id: order.id } : { orcamento_id: order.id };
  const targetColumn = body.ordemId ? 'ordem_id' : 'orcamento_id';

  const { data: company } = await userClient.from('empresas').select('nome, razao_social').eq('id', order.empresa_id).maybeSingle();
  const companyName = company?.razao_social || company?.nome || '';
  if (!company || !isMecHydro(`${company.nome} ${company.razao_social || ''}`)) return json({ error: 'Assinatura remota disponível apenas na MEC HYDRO.' }, 403);

  // The signing page is always on the app's own address, whatever the request says.
  const origin = safeOrigin(body.origin);
  const gmailUser = Deno.env.get('GMAIL_USER');
  const gmailPassword = Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s+/g, '');
  if (!gmailUser || !gmailPassword) return json({ error: 'Gmail não configurado.' }, 500);

  const token = createSigningToken();
  const tokenHash = await hashSigningToken(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const admin = serviceClient();
  const { error: revokeError } = await admin.from('delivery_signature_links')
    .update({ consumed_at: new Date().toISOString() })
    .eq('empresa_id', order.empresa_id).eq(targetColumn, order.id).is('consumed_at', null);
  if (revokeError) return json({ error: 'Não foi possível renovar o link de assinatura.' }, 500);
  const { error: insertError } = await admin.from('delivery_signature_links').insert({
    empresa_id: order.empresa_id,
    ...target,
    token_hash: tokenHash,
    recipient_email: recipients.join(', '),
    expires_at: expiresAt,
    created_by: auth.user.id,
  });
  if (insertError) return json({ error: 'Não foi possível criar o link de assinatura.' }, 500);

  const link = `${origin}/assinatura-entrega/${token}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;color:#222;line-height:1.5">
    <h2 style="color:#111">Delivery signature — ${esc(order.numero_ordem)}</h2>
    <p>Hello${order.cliente_nome ? ` ${esc(order.cliente_nome)}` : ''},</p>
    <p>${esc(`Please confirm receipt of ${order.equipamento || 'your equipment'} by signing the delivery receipt.`)}</p>
    <p style="margin:28px 0"><a href="${esc(link)}" style="background:#d92b2b;color:#fff;padding:13px 22px;border-radius:6px;text-decoration:none;font-weight:bold">Sign delivery receipt</a></p>
    <p>You can sign on your phone or computer. You may also download or print the PDF. Enter your phone number to continue; if it is not recognized, enter your full name.</p>
    <p style="font-size:12px;color:#666">This secure link expires in 7 days and can be used for one signature.</p>
    <p>Best regards,<br><strong>${esc(companyName)}</strong></p>
  </div>`;
  try {
    await sendSmtp(gmailUser, gmailPassword, `${companyName} <${gmailUser}>`, recipients,
      `Delivery signature required - ${order.numero_ordem}`, html, []);
  } catch (error) {
    console.error('Delivery signature email failed', error instanceof Error ? error.message : String(error));
    return json({ error: 'Falha ao enviar o link pelo Gmail.' }, 502);
  }
  return json({ success: true, expiresAt, link });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Dados inválidos.', details: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;
    if (body.action === 'send') return await sendLink(req, body);

    const context = await loadSigningContext(serviceClient(), body.token);
    const identity = identify(context, body.phone, body.name);
    if (identity.requiresName) return json({ requiresName: true });

    if (body.action === 'access') {
      const receipt = receiptData(context, identity.signerName);
      const signatureUrl = await signedSignatureUrl(context.admin, context.order.assinatura_entrega_path, context.link.expires_at);
      return json({
        success: true,
        recognized: identity.recognized,
        signerName: identity.signerName,
        signed: Boolean(context.order.assinatura_entrega_path),
        signedAt: context.order.data_assinatura_entrega,
        signatureUrl,
        receipt,
      });
    }

    if (context.link.consumed_at || context.order.assinatura_entrega_path) return json({ error: 'Esta entrega já foi assinada.' }, 409);
    const match = body.signatureBase64.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return json({ error: 'Assinatura em formato inválido.' }, 400);
    const binary = atob(match[1]);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const pngHeader = [137, 80, 78, 71, 13, 10, 26, 10];
    if (bytes.length < 100 || !pngHeader.every((byte, index) => bytes[index] === byte)) return json({ error: 'Assinatura em formato inválido.' }, 400);

    const path = `${context.order.empresa_id}/${context.order.id}/${crypto.randomUUID()}.png`;
    const { error: uploadError } = await context.admin.storage.from('delivery-signatures').upload(path, bytes, { contentType: 'image/png' });
    if (uploadError) return json({ error: 'Não foi possível salvar a assinatura.' }, 500);

    const { data: completed, error: completeError } = await context.admin.rpc('complete_delivery_signature', {
      p_token_hash: context.tokenHash,
      p_signature_path: path,
      p_signer_name: identity.signerName,
      p_signer_phone: identity.signerPhone,
    }).single();
    if (completeError || !completed) {
      await context.admin.storage.from('delivery-signatures').remove([path]);
      return json({ error: completeError?.message || 'Não foi possível concluir a assinatura.' }, 409);
    }
    const signatureUrl = await signedSignatureUrl(context.admin, path, context.link.expires_at);
    return json({ success: true, signedAt: (completed as { signed_at: string }).signed_at, signatureUrl, signerName: identity.signerName });
  } catch (error) {
    console.error('Delivery signature error', error instanceof Error ? error.message : String(error));
    return json({ error: error instanceof Error ? error.message : 'Erro desconhecido.' }, 400);
  }
});
