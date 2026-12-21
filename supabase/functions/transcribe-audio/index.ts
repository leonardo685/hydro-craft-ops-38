import { z } from 'npm:zod@3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { companiesOf, serviceClient, signedIn } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// About 25 MB of audio, the transcription service's own limit.
const Body = z.object({ audio: z.string().min(1).max(34_000_000).regex(/^[A-Za-z0-9+/=]+$/) });

function decode(base64: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  const size = 32768; // multiple of 4, so every chunk decodes on its own
  for (let i = 0; i < base64.length; i += size) {
    const bin = atob(base64.slice(i, i + size));
    const bytes = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
    chunks.push(bytes);
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

/** Paid transcription: only for signed-in team members of a company. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    if (!(await companiesOf(serviceClient(), session.user.id)).length) return json({ error: 'Forbidden' }, 403);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Nenhum áudio válido fornecido' }, 400);

    const openAIKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIKey) return json({ error: 'Transcrição não configurada' }, 500);
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(decode(parsed.data.audio)).buffer], { type: 'audio/webm' }), 'audio.webm');
    formData.append('model', 'whisper-1');
    formData.append('language', 'pt');
    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${openAIKey}` }, body: formData });
    if (!response.ok) {
      console.error('Erro da API de transcrição:', response.status);
      await response.body?.cancel();
      return json({ error: 'Não foi possível transcrever o áudio' }, 502);
    }
    const result = await response.json();
    return json({ text: result.text });
  } catch (error) {
    console.error('Erro na transcrição:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Não foi possível transcrever o áudio' }, 500);
  }
});
