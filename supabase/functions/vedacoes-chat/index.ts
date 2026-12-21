import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { streamResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway@0.2.1';
import type {} from '../_shared/ai-gateway/models.d.ts';
import catalog from './catalog.json' with { type: 'json' };
import { untrustedHistory } from './history.ts';

type Row = [string, number, number | null, number | null, number | null, string, number | null];
type Style = { s: string; p: number; d: string; img?: string };
const ROWS: Row[] = z.array(z.tuple([
  z.string(), z.number(), z.number().nullable(), z.number().nullable(),
  z.number().nullable(), z.string(), z.number().nullable(),
])).parse(catalog.rows);
const STYLES = (catalog as { styles: Style[] }).styles;
const PAGE_STYLE = new Map<number, Style>();
for (const st of STYLES) PAGE_STYLE.set(st.p, st);
const pageStyle = (p: number) => { for (let i = p; i > 0; i--) { const s = PAGE_STYLE.get(i); if (s) return s; } return undefined; };
const BY_PN = new Map<string, Row>(ROWS.map((r) => [r[0].toUpperCase(), r]));

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.object({
  empresa_id: z.string().uuid(),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(8000) })).min(1).max(40),
});

const near = (v: number | null, t?: number | null) => t == null || (v != null && Math.abs(v - t) <= Math.max(0.011, t * 0.004));

function search(a: { text?: string; prefix?: string; id?: number | null; od?: number | null; height?: number | null }) {
  const words = (a.text || '').toUpperCase().split(/\s+/).filter((w) => w.length > 1);
  const pref = (a.prefix || '').toUpperCase().trim();
  const out: unknown[] = [];
  for (const r of ROWS) {
    if (pref && !r[0].toUpperCase().startsWith(pref)) continue;
    if (!near(r[2], a.id) || !near(r[3], a.od) || !near(r[4], a.height)) continue;
    const st = pageStyle(r[1]);
    if (words.length) {
      const hay = (r[0] + ' ' + (st?.s || '') + ' ' + (st?.d || '')).toUpperCase();
      if (!words.every((w) => hay.includes(w))) continue;
    }
    out.push({ part_number: r[0], page: r[1], style: st?.s, id: r[2], od: r[3], height: r[4], list_price_usd: r[6] ?? null, raw: r[5] });
    if (out.length >= 30) break;
  }
  return out;
}

function styles(text: string) {
  const words = text.toUpperCase().split(/\s+/).filter((w) => w.length > 1);
  return STYLES.filter((s) => words.every((w) => (s.s + ' ' + s.d).toUpperCase().includes(w))).slice(0, 15).map((s) => ({ style: s.s, page: s.p, info: s.d.slice(0, 500) }));
}

const tools = [
  { type: 'function', name: 'search_styles', description: 'Search seal families/styles in the Hercules catalog by keywords (e.g. "ROD U-SEAL", "WIPER", "PISTON", "URETHANE"). Returns style name, page and description (material, pressure, temperature).', strict: true,
    parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } },
  { type: 'function', name: 'search_parts', description: 'Search part numbers. Dimensions are nominal: inch styles in inches, metric (M...) styles in mm. id = seal inside diameter (rod diameter for rod seals), od = outside diameter (groove/bore), height = seal height. Use null for unknown. prefix filters part numbers (e.g. "RTUB", "DRU"). text matches style keywords.', strict: true,
    parameters: { type: 'object', properties: { text: { type: ['string', 'null'] }, prefix: { type: ['string', 'null'] }, id: { type: ['number', 'null'] }, od: { type: ['number', 'null'] }, height: { type: ['number', 'null'] } }, required: ['text', 'prefix', 'id', 'od', 'height'], additionalProperties: false } },
  { type: 'function', name: 'show_options', description: 'Show seal options/kit to the technician as cards with the profile drawing. Use for suggestions and for the final kit. Only use part numbers returned by search_parts.', strict: true,
    parameters: { type: 'object', properties: { title: { type: 'string' }, final_kit: { type: 'boolean' }, items: { type: 'array', items: { type: 'object', properties: { part_number: { type: 'string' }, quantity: { type: 'number' }, role: { type: 'string', description: 'Function in the cylinder, e.g. Rod seal, Wiper, Piston seal, O-ring' } }, required: ['part_number', 'quantity', 'role'], additionalProperties: false } } }, required: ['title', 'final_kit', 'items'], additionalProperties: false } },
] as const;

const INSTRUCTIONS = `You are a hydraulic seal specialist for MEC HYDRO, helping a technician pick seals for a service order using ONLY the Hercules 2026 US Seal Catalog (tools).
Always reply in English, even when the technician writes in Portuguese or asks for another language. Translate Portuguese common words into English, preserving proper names, brands, part codes, numbers and dimensions exactly.
Flow: ask for what is missing (component: rod seal, piston seal, wiper, wear ring, o-ring, static seals; rod/bore diameters, groove width/height, pressure, temperature, fluid, inch or metric). Ask briefly, few questions at a time.
Always search the catalog before suggesting. Never invent part numbers. When there are several valid sizes or profiles, call show_options with 2-5 options so the technician can compare the profile drawing.
When the technician confirms, call show_options with final_kit=true containing every chosen part with quantities, and tell them to click "Add to service order".
search_parts returns list_price_usd (Hercules catalog list price, internal cost info only). When useful, mention unit prices and the kit total so MEC HYDRO can compose its own price; say when a price is not in the catalog.
Keep answers short and plain text (no markdown tables).`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = req.headers.get('Authorization') || '';
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { empresa_id, messages } = parsed.data;
    const { data: member } = await sb.rpc('user_belongs_to_empresa', { _empresa_id: empresa_id });
    if (!member) return json({ error: 'Forbidden' }, 403);

    // deno-lint-ignore no-explicit-any
    const input: any[] = untrustedHistory(messages);
    const cards: unknown[] = [];
    let text = '';
    for (let step = 0; step < 8; step++) {
      const stream = await streamResponse({ model: 'openai/gpt-6-astra', instructions: INSTRUCTIONS, input, tools: tools as never });
      // deno-lint-ignore no-explicit-any
      let final: any = null;
      for await (const ev of stream) {
        // deno-lint-ignore no-explicit-any
        const e = ev as any;
        if (e.type === 'response.completed') final = e.response;
      }
      if (!final) break;
      // deno-lint-ignore no-explicit-any
      const calls = (final.output || []).filter((o: any) => o.type === 'function_call');
      // deno-lint-ignore no-explicit-any
      text = (final.output || []).filter((o: any) => o.type === 'message').flatMap((o: any) => o.content || []).map((c: any) => c.text || '').join('');
      if (!calls.length) break;
      for (const c of calls) {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(c.arguments || '{}'); } catch { /* ignore */ }
        let result: unknown;
        if (c.name === 'search_styles') result = styles(String(args.text || ''));
        else if (c.name === 'search_parts') result = search(args as never);
        else if (c.name === 'show_options') {
          // deno-lint-ignore no-explicit-any
          const items = ((args.items as any[]) || []).map((it) => {
            const r = BY_PN.get(String(it.part_number).toUpperCase());
            if (!r) return null;
            const st = pageStyle(r[1]);
            return { part_number: r[0], quantity: Number(it.quantity) || 1, role: it.role, style: st?.s || '', page: r[1], id: r[2], od: r[3], height: r[4], price: r[6] ?? null, image: st?.img || null };
          }).filter(Boolean);
          cards.push({ title: args.title, final_kit: !!args.final_kit, items });
          result = { shown: items.length, rejected: ((args.items as unknown[]) || []).length - items.length };
        }
        input.push({ type: 'function_call', call_id: c.call_id, name: c.name, arguments: c.arguments });
        input.push({ type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(result) });
      }
    }
    return json({ text, cards });
  } catch (e) {
    console.error(e);
    if (e instanceof GatewayError) return json({ error: e.code === 'payment_required' ? 'AI credits exhausted.' : 'AI is unavailable right now. Try again.' }, 502);
    return json({ error: 'Unexpected error' }, 500);
  }
});
