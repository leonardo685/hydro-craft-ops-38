import { z } from 'npm:zod@3';
import QRCode from 'npm:qrcode@1.5.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isMember, serviceClient, signedIn } from '../_shared/auth.ts';
import { safeOrigin } from '../_shared/origin.ts';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/resend';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

const Body = z.object({
  empresaId: z.string().uuid(),
  numeroOrdem: z.string().trim().min(1).max(50),
  emails: z.array(z.string().trim().email().max(254)).min(1).max(10),
  origin: z.string().max(300).optional(),
});

/** Emails the tracking QR code of one of the caller's own company orders. Link, QR code and names are built here, never taken from the request. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Dados inválidos: informe a ordem e ao menos um e-mail válido.', details: parsed.error.flatten().fieldErrors }, 400);
    const { empresaId, numeroOrdem } = parsed.data;
    const emails = [...new Set(parsed.data.emails.map((e) => e.toLowerCase()))];
    const admin = serviceClient();
    if (!(await isMember(admin, session.user.id, empresaId))) return json({ error: 'Forbidden' }, 403);

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!LOVABLE_API_KEY || !RESEND_API_KEY) return json({ error: 'Serviço de e-mail não configurado (RESEND_API_KEY ausente).' }, 500);

    const { data: ordem } = await admin.from('ordens_servico').select('cliente_nome').eq('empresa_id', empresaId).eq('numero_ordem', numeroOrdem).limit(1).maybeSingle();
    const { data: recebimento } = ordem ? { data: null } : await admin.from('recebimentos').select('cliente_nome').eq('empresa_id', empresaId).eq('numero_ordem', numeroOrdem).limit(1).maybeSingle();
    if (!ordem && !recebimento) return json({ error: 'Ordem não encontrada nesta empresa.' }, 404);
    const { data: empresa } = await admin.from('empresas').select('nome, razao_social').eq('id', empresaId).maybeSingle();
    const empresaNome = (empresa?.razao_social || empresa?.nome || 'MEC HYDRO').replace(/[<>"\r\n]/g, ' ').slice(0, 200);
    const clienteNome = (ordem?.cliente_nome || recebimento?.cliente_nome || '').slice(0, 200);

    const link = `${safeOrigin(parsed.data.origin || req.headers.get('origin'))}/ordem/${encodeURIComponent(numeroOrdem)}?e=${empresaId}`;
    const qrBase64 = (await QRCode.toDataURL(link, { width: 440, margin: 1 })).split(',')[1];
    const numero = esc(numeroOrdem);
    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;color:#111;max-width:560px;margin:0 auto">
        <h2 style="margin:0 0 8px">Acompanhe seu serviço - Ordem ${numero}</h2>
        <p style="margin:0 0 16px;color:#444">
          ${clienteNome ? `Olá, <strong>${esc(clienteNome)}</strong>.<br/>` : ''}
          Recebemos seu equipamento. Use o QR Code abaixo (ou o link) para acompanhar em tempo real
          a etapa em que o serviço se encontra. Quando o serviço for concluído, o mesmo QR Code passa a
          exibir o laudo técnico e o histórico de manutenção.
        </p>
        <div style="text-align:center;margin:24px 0"><img src="cid:qrcode" alt="QR Code ${numero}" width="220" height="220" /></div>
        <p style="text-align:center;margin:0 0 24px">
          <a href="${esc(link)}" style="background:#111;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Acompanhar serviço</a>
        </p>
        <p style="font-size:12px;color:#777;word-break:break-all">${esc(link)}</p>
        <p style="font-size:12px;color:#777">${esc(empresaNome)}</p>
      </div>`;

    const response = await fetch(`${GATEWAY_URL}/emails`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LOVABLE_API_KEY}`, 'X-Connection-Api-Key': RESEND_API_KEY },
      body: JSON.stringify({
        from: `${empresaNome} <onboarding@resend.dev>`,
        to: emails,
        subject: `Acompanhe seu serviço - Ordem ${numeroOrdem.replace(/[\r\n]/g, ' ')}`,
        html,
        attachments: [{ filename: `qrcode-${numeroOrdem.replace(/[^\w.-]/g, '_')}.png`, content: qrBase64, content_id: 'qrcode' }],
      }),
    });
    if (!response.ok) {
      console.error(`Resend gateway failed [${response.status}]`);
      await response.body?.cancel();
      return json({ error: 'Falha ao enviar e-mail' }, 502);
    }
    const result = await response.json();
    console.log('QR Code enviado', { numeroOrdem, destinatarios: emails.length, id: result?.id });
    return json({ success: true, id: result?.id });
  } catch (err) {
    console.error('Erro inesperado ao enviar QR Code:', err instanceof Error ? err.message : String(err));
    return json({ error: 'Erro inesperado' }, 500);
  }
});
