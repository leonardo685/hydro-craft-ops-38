import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import QRCode from 'npm:qrcode@1.5.4';
import { sendSmtp } from '../_shared/smtp.ts';
import { LOGO_BASE64 } from '../_shared/logo.ts';
import { initialEmail, updateEmail, isUsCompany, statusLabel, SIGNATURE, type ServiceInfo } from './content.ts';
import { corsHeaders } from './cors.ts';
import { safeOrigin } from '../_shared/origin.ts';
import { followKey, validFollowKey } from '../_shared/follow-key.ts';
import { customerContacts, unsavedRecipients } from '../_shared/contacts.ts';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const URL_ = Deno.env.get('SUPABASE_URL') || '';
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
const emails = z.array(z.string().email()).max(20).transform((l) => [...new Set(l.map((e) => e.trim().toLowerCase()))]);
const origin = z.string().url().max(200).optional();

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('public'), numeroOrdem: z.string().min(1).max(50), empresaId: z.string().uuid().nullable().optional(), key: z.string().max(64).nullable().optional() }),
  z.object({ action: z.literal('key'), empresaId: z.string().uuid(), numeroOrdem: z.string().min(1).max(50) }),
  z.object({ action: z.literal('activate'), empresaId: z.string().uuid(), ordemId: z.string().uuid().optional(), recebimentoId: z.number().int().optional(), emails: emails.refine((l) => l.length > 0), origin }),
  z.object({ action: z.literal('settings'), followUpId: z.string().uuid(), emails, ativo: z.boolean() }),
  z.object({ action: z.literal('publish'), updateId: z.string().uuid(), origin }),
  z.object({ action: z.literal('resend'), notificationId: z.string().uuid(), origin }),
]);

/** Customer links only ever point at the app's own addresses. */
const appOrigin = (o?: string) => safeOrigin(o);

async function serviceInfo(f: any, o?: string): Promise<ServiceInfo & { empresaNome: string }> {
  const { data: emp } = await admin.from('empresas').select('nome, razao_social').eq('id', f.empresa_id).single();
  let ord: any = null, rec: any = null;
  if (f.ordem_servico_id) ord = (await admin.from('ordens_servico').select('numero_ordem, cliente_nome, equipamento, numero_serie, data_entrada, status, recebimento_id').eq('id', f.ordem_servico_id).eq('empresa_id', f.empresa_id).maybeSingle()).data;
  const recId = f.recebimento_id ?? ord?.recebimento_id;
  if (recId) rec = (await admin.from('recebimentos').select('numero_ordem, cliente_nome, tipo_equipamento, numero_serie, data_entrada, status').eq('id', recId).eq('empresa_id', f.empresa_id).maybeSingle()).data;
  const numero = ord?.numero_ordem || rec?.numero_ordem || '';
  return {
    empresaNome: emp?.razao_social || emp?.nome || 'MEC-HYDRO Hydraulics',
    numero,
    cliente: ord?.cliente_nome || rec?.cliente_nome || '',
    equipamento: ord?.equipamento || rec?.tipo_equipamento || 'Equipment',
    serie: ord?.numero_serie || rec?.numero_serie || null,
    recebido: rec?.data_entrada || ord?.data_entrada || null,
    status: statusLabel(ord?.status || (rec ? 'recebido' : null)),
    link: `${appOrigin(o)}/ordem/${encodeURIComponent(numero)}?e=${f.empresa_id}${numero ? `&k=${await followKey(f.empresa_id, numero)}` : ''}`,
  };
}

/** Claims a notification (pending/failed only) so concurrent calls never send it twice. */
async function deliver(notificationId: string, o?: string) {
  const { data: n } = await admin.from('follow_up_notifications').select('*').eq('id', notificationId).single();
  if (!n) throw new Error('Notification not found');
  if (n.status === 'sent') return { status: 'sent' };
  const { data: claimed } = await admin.from('follow_up_notifications')
    .update({ status: 'sending', sending_started_at: new Date().toISOString(), tentativas: n.tentativas + 1, erro: null })
    .eq('id', n.id).in('status', ['pending', 'failed']).select('id');
  if (!claimed?.length) return { status: 'sending' };

  try {
    const { data: f } = await admin.from('follow_ups').select('*').eq('id', n.follow_up_id).single();
    const info = await serviceInfo(f, o);
    const atts = [{ filename: 'mec-hydro-logo.jpg', content: LOGO_BASE64, contentType: 'image/jpeg', cid: 'mechydrologo' }];
    let mail;
    if (n.tipo === 'initial') {
      const qr = await QRCode.toDataURL(info.link, { width: 360, margin: 1 });
      atts.push({ filename: 'qr-code.png', content: qr.split(',')[1], contentType: 'image/png', cid: 'followupqr' });
      mail = initialEmail(info, SIGNATURE);
    } else {
      const { data: u } = await admin.from('follow_up_updates').select('texto, published_at').eq('id', n.update_id).single();
      const { count } = await admin.from('follow_up_media').select('id', { count: 'exact', head: true }).eq('update_id', n.update_id);
      mail = updateEmail(info, u?.texto || '', u?.published_at || new Date().toISOString(), (count || 0) > 0, SIGNATURE);
    }
    const user = Deno.env.get('GMAIL_USER'), pass = Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s+/g, '');
    if (!user || !pass) throw new Error('Email service is not configured');
    await sendSmtp(user, pass, `MEC-HYDRO Hydraulics <${user}>`, n.destinatarios, mail.subject, mail.html, atts);
    await admin.from('follow_up_notifications').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', n.id);
    return { status: 'sent' };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('Follow up email failed', msg);
    await admin.from('follow_up_notifications').update({ status: 'failed', erro: msg.slice(0, 500) }).eq('id', n.id);
    return { status: 'failed', error: msg };
  }
}

async function publicUpdates(numeroOrdem: string, empresaId?: string | null) {
  let q = admin.from('ordens_servico').select('id, empresa_id, recebimento_id').eq('numero_ordem', numeroOrdem);
  if (empresaId) q = q.eq('empresa_id', empresaId);
  const { data: ords } = await q;
  let rq = admin.from('recebimentos').select('id, empresa_id').eq('numero_ordem', numeroOrdem);
  if (empresaId) rq = rq.eq('empresa_id', empresaId);
  const { data: recs } = await rq;
  const empresas = new Set([...(ords || []), ...(recs || [])].map((r) => r.empresa_id));
  if (empresas.size !== 1) return { updates: [], photos: [] }; // unknown or ambiguous across companies: never guess
  const ordIds = (ords || []).map((o) => o.id);
  const recIds = [...(recs || []).map((r) => r.id), ...(ords || []).map((o) => o.recebimento_id).filter(Boolean)];
  const filters = [ordIds.length ? `ordem_servico_id.in.(${ordIds.join(',')})` : '', recIds.length ? `recebimento_id.in.(${recIds.join(',')})` : ''].filter(Boolean).join(',');
  if (!filters) return { updates: [], photos: [] };
  const { data: fus } = await admin.from('follow_ups').select('id').eq('empresa_id', [...empresas][0]).or(filters);
  if (!fus?.length) return { updates: [], photos: [] };
  const photos = await orderPhotos([...empresas][0], ordIds, recIds as number[]);
  const { data: ups } = await admin.from('follow_up_updates').select('id, titulo, texto, published_at')
    .in('follow_up_id', fus.map((f) => f.id)).eq('status', 'published').order('published_at', { ascending: false }).limit(100);
  if (!ups?.length) return { updates: [], photos };
  const { data: media } = await admin.from('follow_up_media').select('update_id, storage_path, tipo').in('update_id', ups.map((u) => u.id));
  const signed = new Map<string, string>();
  if (media?.length) {
    const { data: urls } = await admin.storage.from('follow-up-media').createSignedUrls(media.map((m) => m.storage_path), 60 * 60 * 6);
    urls?.forEach((u) => u.signedUrl && u.path && signed.set(u.path, u.signedUrl));
  }
  const updates = ups.map((u) => ({
    ...u,
    media: (media || []).filter((m) => m.update_id === u.id && signed.has(m.storage_path)).map((m) => ({ tipo: m.tipo, url: signed.get(m.storage_path) })),
  }));
  return { updates, photos };
}

/** All equipment photos of the order (receiving + service order), same company only, as signed URLs. */
async function orderPhotos(empresaId: string, ordIds: string[], recIds: number[]) {
  const f = [ordIds.length ? `ordem_servico_id.in.(${ordIds.join(',')})` : '', recIds.length ? `recebimento_id.in.(${recIds.join(',')})` : ''].filter(Boolean).join(',');
  if (!f) return [];
  const { data } = await admin.from('fotos_equipamentos').select('arquivo_url, legenda, created_at')
    .eq('empresa_id', empresaId).or(f).order('created_at', { ascending: true }).limit(200);
  const rows = (data || []).map((r) => ({ ...r, path: decodeURIComponent((r.arquivo_url.split('/equipamentos/')[1] || '').split('?')[0]) })).filter((r) => r.path);
  if (!rows.length) return [];
  const { data: urls } = await admin.storage.from('equipamentos').createSignedUrls([...new Set(rows.map((r) => r.path))], 60 * 60 * 6);
  const m = new Map<string, string>();
  urls?.forEach((u) => u.signedUrl && u.path && m.set(u.path, u.signedUrl));
  return rows.filter((r) => m.has(r.path)).map((r) => ({ url: m.get(r.path)!, legenda: r.legenda }));
}

async function memberOf(client: SupabaseClient, empresaId: string) {
  const { data } = await client.rpc('user_belongs_to_empresa', { _empresa_id: empresaId });
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Invalid request', details: parsed.error.flatten().fieldErrors }, 400);
    const b = parsed.data;
    if (b.action === 'public') {
      // Order numbers are guessable: updates and photos open only with the key carried by the customer's own link.
      if (!(await validFollowKey(b.key, b.empresaId, b.numeroOrdem))) return json({ updates: [], photos: [], locked: true });
      return json(await publicUpdates(b.numeroOrdem, b.empresaId));
    }

    const authorization = req.headers.get('Authorization');
    if (!authorization) return json({ error: 'Unauthorized' }, 401);
    const client = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY') || '', { global: { headers: { Authorization: authorization } } });
    const { data: auth } = await client.auth.getUser();
    if (!auth?.user) return json({ error: 'Unauthorized' }, 401);

    const companyOk = async (empresaId: string) => {
      if (!(await memberOf(client, empresaId))) return false;
      const { data: e } = await admin.from('empresas').select('nome').eq('id', empresaId).single();
      return isUsCompany(e?.nome);
    };

    if (b.action === 'key') {
      if (!(await memberOf(client, b.empresaId))) return json({ error: 'Not found' }, 404);
      return json({ key: await followKey(b.empresaId, b.numeroOrdem) });
    }

    /** Follow Up emails go only to contacts saved on the customer's record (or already saved on this follow-up). */
    const notSaved = async (requested: string[], empresaId: string, clienteId: string | null | undefined, clienteNome: string | null | undefined, current: string[] | null | undefined) =>
      unsavedRecipients(requested, [...(await customerContacts(admin, empresaId, clienteId, clienteNome)), ...(current || [])]);
    const refused = (list: string[]) => json({ error: `Save ${list.join(', ')} on the customer's record before sending Follow Up emails to it.` }, 400);

    if (b.action === 'activate') {
      if (!b.ordemId && !b.recebimentoId) return json({ error: 'Service is required' }, 400);
      if (!(await companyOk(b.empresaId))) return json({ error: 'Follow Up is not available for this company' }, 403);
      let ordem: any = null, rec: any = null;
      if (b.ordemId) ordem = (await admin.from('ordens_servico').select('id, recebimento_id, cliente_id, cliente_nome').eq('id', b.ordemId).eq('empresa_id', b.empresaId).maybeSingle()).data;
      const recId = b.recebimentoId ?? ordem?.recebimento_id;
      if (recId) rec = (await admin.from('recebimentos').select('id, cliente_id, cliente_nome').eq('id', recId).eq('empresa_id', b.empresaId).maybeSingle()).data;
      if (b.ordemId && !ordem) return json({ error: 'Service order not found' }, 404);
      if (b.recebimentoId && !rec) return json({ error: 'Receiving not found' }, 404);
      if (!ordem && rec) ordem = (await admin.from('ordens_servico').select('id, cliente_id, cliente_nome').eq('recebimento_id', rec.id).eq('empresa_id', b.empresaId).limit(1).maybeSingle()).data;

      let existing: any = null;
      if (ordem) existing = (await admin.from('follow_ups').select('*').eq('ordem_servico_id', ordem.id).maybeSingle()).data;
      if (!existing && rec) existing = (await admin.from('follow_ups').select('*').eq('recebimento_id', rec.id).maybeSingle()).data;
      const outside = await notSaved(b.emails, b.empresaId, rec?.cliente_id ?? ordem?.cliente_id ?? existing?.cliente_id, rec?.cliente_nome ?? ordem?.cliente_nome, existing?.destinatarios);
      if (outside.length) return refused(outside);
      const values = { empresa_id: b.empresaId, ordem_servico_id: ordem?.id ?? existing?.ordem_servico_id ?? null, recebimento_id: rec?.id ?? existing?.recebimento_id ?? null, cliente_id: rec?.cliente_id ?? ordem?.cliente_id ?? existing?.cliente_id ?? null, ativo: true, destinatarios: b.emails };
      const { data: f, error } = existing
        ? await admin.from('follow_ups').update(values).eq('id', existing.id).select().single()
        : await admin.from('follow_ups').insert({ ...values, created_by: auth.user.id }).select().single();
      if (error || !f) return json({ error: error?.message || 'Could not enable Follow Up' }, 500);
      await admin.from('follow_up_notifications').upsert({ follow_up_id: f.id, empresa_id: f.empresa_id, tipo: 'initial', destinatarios: b.emails }, { onConflict: 'follow_up_id', ignoreDuplicates: true });
      const { data: n } = await admin.from('follow_up_notifications').select('id').eq('follow_up_id', f.id).eq('tipo', 'initial').single();
      const result = n ? await deliver(n.id, b.origin) : { status: 'failed' };
      return json({ followUpId: f.id, initial: result });
    }

    if (b.action === 'settings') {
      const { data: f } = await admin.from('follow_ups').select('empresa_id, cliente_id, ordem_servico_id, recebimento_id, destinatarios').eq('id', b.followUpId).single();
      if (!f || !(await companyOk(f.empresa_id))) return json({ error: 'Not found' }, 404);
      if (b.ativo && !b.emails.length) return json({ error: 'Select at least one recipient' }, 400);
      let nome: string | null = null;
      if (!f.cliente_id && f.ordem_servico_id) nome = (await admin.from('ordens_servico').select('cliente_nome').eq('id', f.ordem_servico_id).eq('empresa_id', f.empresa_id).maybeSingle()).data?.cliente_nome ?? null;
      if (!f.cliente_id && !nome && f.recebimento_id) nome = (await admin.from('recebimentos').select('cliente_nome').eq('id', f.recebimento_id).eq('empresa_id', f.empresa_id).maybeSingle()).data?.cliente_nome ?? null;
      const outside = await notSaved(b.emails, f.empresa_id, f.cliente_id, nome, f.destinatarios);
      if (outside.length) return refused(outside);
      await admin.from('follow_ups').update({ destinatarios: b.emails, ativo: b.ativo }).eq('id', b.followUpId);
      return json({ ok: true });
    }

    if (b.action === 'publish') {
      const { data: u } = await admin.from('follow_up_updates').select('empresa_id').eq('id', b.updateId).single();
      if (!u || !(await companyOk(u.empresa_id))) return json({ error: 'Not found' }, 404);
      const { data: notifId, error } = await admin.rpc('publicar_follow_up', { p_update_id: b.updateId, p_user_id: auth.user.id });
      if (error) return json({ error: error.message }, 400);
      const notification = notifId ? await deliver(notifId as string, b.origin) : null;
      return json({ published: true, notification });
    }

    if (b.action === 'resend') {
      const { data: n } = await admin.from('follow_up_notifications').select('empresa_id, status, sending_started_at').eq('id', b.notificationId).single();
      if (!n || !(await companyOk(n.empresa_id))) return json({ error: 'Not found' }, 404);
      // An interrupted send (stuck in "sending" > 10 min) is released only by an explicit user retry.
      if (n.status === 'sending' && n.sending_started_at && Date.now() - Date.parse(n.sending_started_at) > 600_000) {
        await admin.from('follow_up_notifications').update({ status: 'failed', erro: 'Delivery status unknown; retried by user' }).eq('id', b.notificationId).eq('status', 'sending');
      }
      return json(await deliver(b.notificationId, b.origin));
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : 'Unexpected error' }, 500);
  }
});
