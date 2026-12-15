import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3.25.76';
import { streamResponse } from 'npm:@lovable.dev/ai-gateway@0.2.1';
import type {} from '../_shared/ai-gateway/models.d.ts';
import { translationInstructions, preservesNumbers } from './policy.ts';

const Body = z.object({ empresa_id: z.string().uuid(), text: z.string().min(1).max(12000), field: z.string().max(160).optional() }).strict();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return json({ error: 'Unauthorized' }, 401);
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Invalid translation request' }, 400);
    const { empresa_id, text, field } = parsed.data;
    const { data: membership, error: membershipError } = await client.from('user_empresas').select('id').eq('empresa_id', empresa_id).eq('user_id', user.id).maybeSingle();
    if (membershipError || !membership) return json({ error: 'Forbidden' }, 403);
    const { data: company, error } = await client.from('empresas').select('nome').eq('id', empresa_id).single();
    if (error || !company) return json({ error: 'Forbidden' }, 403);
    if (!company.nome?.trim().toUpperCase().includes('MEC HYDRO')) return json({ text });
    const stream = await streamResponse({ model: 'openai/gpt-6-astra', instructions: translationInstructions, input: JSON.stringify({ text, field, company: company.nome }), reasoning: { effort: 'low' } });
    let translated = '';
    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') translated += event.delta;
      // The SDK raises terminal failed/error frames during iteration.
      if (event.type === 'response.incomplete' || event.type === 'response.refusal.delta') throw new Error('Translation incomplete');
    }
    if (!translated.trim() || !preservesNumbers(text, translated)) return json({ error: 'Translation could not preserve the original values' }, 422);
    return json({ text: translated });
  } catch {
    return json({ error: 'Translation temporarily unavailable. Original text preserved.' }, 503);
  }
});
