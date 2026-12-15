import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { z } from 'npm:zod@3.25.76';
import { safeOrigin, DEFAULT_ORIGIN } from '../_shared/origin.ts';
import { billIds, billPaymentLine, categoryKey, purchaseLine, seal, signState, suggestCategory, systemAccount, unseal, verifyState, type QuickBooksLine } from './map.ts';

const TOKEN_URL = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';
const API = Deno.env.get('QUICKBOOKS_ENVIRONMENT') === 'sandbox' ? 'https://sandbox-quickbooks.api.intuit.com' : 'https://quickbooks.api.intuit.com';
const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const REDIRECT = `${URL_BASE}/functions/v1/quickbooks`;
const KEY = Deno.env.get('QUICKBOOKS_TOKEN_KEY') || '';
const CLIENT_ID = Deno.env.get('QUICKBOOKS_CLIENT_ID') || '', CLIENT_SECRET = Deno.env.get('QUICKBOOKS_CLIENT_SECRET') || '';
const Body = z.object({ action: z.enum(['status', 'connect', 'sync', 'disconnect']), empresa_id: z.string().uuid(), origin: z.string().max(300).optional() }).strict();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const back = (origin: string, result: string) => new Response(null, { status: 302, headers: { Location: `${origin}/financeiro/dfc?tab=extrato&quickbooks=${result}` } });
const admin = () => createClient(URL_BASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
class Problem extends Error { constructor(public status: number, message: string, public code = 'error') { super(message); } }

async function tokenRequest(params: Record<string, string>) {
  const response = await fetch(TOKEN_URL, { method: 'POST', headers: { Authorization: `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const text = await response.text();
  if (!response.ok) { console.error(`QuickBooks token request failed [${response.status}]: ${text}`); return { ok: false as const, status: response.status }; }
  const data = JSON.parse(text);
  return { ok: true as const, access: String(data.access_token), refresh: String(data.refresh_token), expires: new Date(Date.now() + (Number(data.expires_in) || 3600) * 1000).toISOString() };
}
async function saveTokens(db: SupabaseClient, empresaId: string, t: { access: string; refresh: string; expires: string }) {
  const { error } = await db.from('quickbooks_segredos').upsert({ empresa_id: empresaId, refresh_token_cifrado: await seal(t.refresh, KEY), access_token_cifrado: await seal(t.access, KEY), access_expira_em: t.expires });
  if (error) throw new Problem(500, 'The QuickBooks connection could not be saved.');
}
async function needsReconnect(db: SupabaseClient, empresaId: string): Promise<never> {
  await db.from('quickbooks_conexoes').update({ status: 'reconectar' }).eq('empresa_id', empresaId);
  throw new Problem(409, 'QuickBooks asked you to connect again.', 'reconnect');
}
async function accessToken(db: SupabaseClient, empresaId: string) {
  const { data: secret } = await db.from('quickbooks_segredos').select('refresh_token_cifrado,access_token_cifrado,access_expira_em').eq('empresa_id', empresaId).maybeSingle();
  if (!secret) return needsReconnect(db, empresaId);
  if (secret.access_token_cifrado && secret.access_expira_em && Date.parse(secret.access_expira_em) > Date.now() + 120000) return unseal(secret.access_token_cifrado, KEY);
  const fresh = await tokenRequest({ grant_type: 'refresh_token', refresh_token: await unseal(secret.refresh_token_cifrado, KEY) });
  if (!fresh.ok) { if (fresh.status === 400 || fresh.status === 401) return needsReconnect(db, empresaId); throw new Problem(502, 'QuickBooks is not answering right now. Try again in a few minutes.'); }
  await saveTokens(db, empresaId, fresh);
  return fresh.access;
}
// deno-lint-ignore no-explicit-any
type Txn = Record<string, any>;
async function query(db: SupabaseClient, empresaId: string, realm: string, token: string, entity: string, where: string): Promise<Txn[]> {
  const rows: Txn[] = [];
  for (let start = 1; start <= 30001; start += 1000) {
    const sql = `select * from ${entity}${where ? ` where ${where}` : ''} startposition ${start} maxresults 1000`;
    const response = await fetch(`${API}/v3/company/${encodeURIComponent(realm)}/query?minorversion=75&query=${encodeURIComponent(sql)}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    if (!response.ok) {
      console.error(`QuickBooks ${entity} query failed [${response.status}]: ${await response.text()}`);
      if (response.status === 401) await needsReconnect(db, empresaId);
      throw new Problem(502, `QuickBooks could not send your ${entity === 'Account' ? 'accounts' : 'expenses'} (status ${response.status}). Nothing was changed.`);
    }
    const page: Txn[] = (await response.json())?.QueryResponse?.[entity] || [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

async function sync(db: SupabaseClient, empresaId: string) {
  const { data: connection } = await db.from('quickbooks_conexoes').select('realm_id,sincronizar_desde').eq('empresa_id', empresaId).maybeSingle();
  if (!connection) throw new Problem(404, 'QuickBooks is not connected.', 'not_connected');
  const token = await accessToken(db, empresaId), realm = connection.realm_id, since = `TxnDate >= '${connection.sincronizar_desde}'`;
  const [purchases, payments, accounts] = await Promise.all([query(db, empresaId, realm, token, 'Purchase', since), query(db, empresaId, realm, token, 'BillPayment', since), query(db, empresaId, realm, token, 'Account', '')]);
  const wanted = [...new Set(payments.flatMap(billIds))], bills = new Map<string, Txn>();
  for (let i = 0; i < wanted.length; i += 100) for (const bill of await query(db, empresaId, realm, token, 'Bill', `Id in (${wanted.slice(i, i + 100).map(id => `'${id}'`).join(',')})`)) bills.set(String(bill.Id), bill);
  const lines = [...purchases.map(purchaseLine), ...payments.map(p => billPaymentLine(p, bills))];
  const valid = lines.filter((l): l is QuickBooksLine => !!l);

  const [{ data: system }, { data: categories }, { data: history }] = await Promise.all([
    db.from('contas_bancarias').select('nome').eq('empresa_id', empresaId).eq('ativo', true),
    db.from('categorias_financeiras').select('id,nome,classificacao').eq('empresa_id', empresaId),
    db.from('extrato_transacoes').select('tipo,categoria_origem,categoria_id').eq('empresa_id', empresaId).not('categoria_origem', 'is', null).not('categoria_id', 'is', null).order('updated_at', { ascending: false }).limit(1000),
  ]);
  const learned = new Map<string, string>();
  for (const h of history || []) { const key = categoryKey(h.tipo, h.categoria_origem); if (!learned.has(key)) learned.set(key, h.categoria_id); }
  const types = new Map(accounts.map(a => [String(a.Id), String(a.AccountType || '')])), names = (system || []).map(a => a.nome);
  const rows = valid.map(l => ({
    empresa_id: empresaId, origem: 'QuickBooks', chave: l.chave, data: l.data, descricao: l.descricao, valor: l.valor, tipo: l.tipo, transferencia: false,
    conta_bancaria: systemAccount({ name: l.accountName, type: l.accountId ? types.get(l.accountId) : null }, names),
    fornecedor_cliente: l.fornecedor_cliente, categoria_origem: l.categoria_origem, categoria_id: suggestCategory(l.categoria_origem, l.tipo, categories || [], learned),
  }));
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    // Lines already saved keep the user's work: only QuickBooks records never seen before are added.
    const { data, error } = await db.from('extrato_transacoes').upsert(rows.slice(i, i + 500), { onConflict: 'empresa_id,chave', ignoreDuplicates: true }).select('id');
    if (error) { console.error('QuickBooks save failed', error.message); throw new Problem(500, added ? `${added} expenses were saved before an error. Sync again to bring the rest.` : 'The QuickBooks expenses could not be saved. Nothing was changed.'); }
    added += data?.length || 0;
  }
  const summary = { found: lines.length, added, skipped: lines.length - valid.length };
  await db.from('quickbooks_conexoes').update({ status: 'ativa', ultima_sincronizacao: new Date().toISOString(), ultimo_resumo: summary }).eq('empresa_id', empresaId);
  return summary;
}

/** Intuit sends the browser back here; the signed state says which company and user started the connection. */
async function callback(url: URL) {
  const state = await verifyState(url.searchParams.get('state'), KEY);
  const origin = safeOrigin(state?.origin || DEFAULT_ORIGIN);
  const code = url.searchParams.get('code'), realm = url.searchParams.get('realmId');
  if (!state || !code || !realm || !/^\d{1,30}$/.test(realm) || !CLIENT_ID || !CLIENT_SECRET) return back(origin, url.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'error');
  const db = admin();
  const { data: member } = await db.from('user_empresas').select('id').eq('empresa_id', state.empresa).eq('user_id', state.user).maybeSingle();
  if (!member) return back(origin, 'error');
  const tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT });
  if (!tokens.ok) return back(origin, 'error');
  let name: string | null = null;
  try {
    const info = await fetch(`${API}/v3/company/${realm}/companyinfo/${realm}?minorversion=75`, { headers: { Authorization: `Bearer ${tokens.access}`, Accept: 'application/json' } });
    if (info.ok) name = String((await info.json())?.CompanyInfo?.CompanyName || '').slice(0, 200) || null; else console.error(`QuickBooks company info failed [${info.status}]: ${await info.text()}`);
  } catch (e) { console.error('QuickBooks company info failed', e); }
  const { data: existing } = await db.from('quickbooks_conexoes').select('sincronizar_desde,realm_id').eq('empresa_id', state.empresa).maybeSingle();
  const since = existing?.realm_id === realm ? existing.sincronizar_desde : `${new Date().getUTCFullYear()}-01-01`;
  const { error } = await db.from('quickbooks_conexoes').upsert({ empresa_id: state.empresa, realm_id: realm, nome_empresa: name, status: 'ativa', sincronizar_desde: since, conectado_por: state.user });
  if (error) { console.error('QuickBooks connection save failed', error.message); return back(origin, 'error'); }
  try { await saveTokens(db, state.empresa, tokens); } catch { return back(origin, 'error'); }
  return back(origin, 'connected');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    if (req.method === 'GET') return await callback(new URL(req.url));
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const authorization = req.headers.get('Authorization'); if (!authorization?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const client = createClient(URL_BASE, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: { user }, error } = await client.auth.getUser(); if (error || !user) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json().catch(() => null)); if (!parsed.success) return json({ error: 'Invalid request' }, 400);
    const { action, empresa_id } = parsed.data;
    const { data: membership } = await client.from('user_empresas').select('id').eq('empresa_id', empresa_id).eq('user_id', user.id).maybeSingle(); if (!membership) return json({ error: 'Forbidden' }, 403);
    const { data: company } = await client.from('empresas').select('nome').eq('id', empresa_id).maybeSingle(); if (!company?.nome?.toUpperCase().includes('MEC HYDRO')) return json({ error: 'Not available for this company' }, 403);
    const configured = !!CLIENT_ID && !!CLIENT_SECRET && !!KEY, db = admin();
    if (action === 'status') {
      const { data: connection } = await db.from('quickbooks_conexoes').select('nome_empresa,status,sincronizar_desde,ultima_sincronizacao,ultimo_resumo').eq('empresa_id', empresa_id).maybeSingle();
      return json({ configured, connection: connection || null });
    }
    if (!configured) return json({ error: 'QuickBooks keys have not been added yet.', code: 'not_configured' }, 409);
    if (action === 'connect') {
      const state = await signState({ empresa: empresa_id, user: user.id, origin: safeOrigin(parsed.data.origin), exp: Date.now() + 15 * 60000 }, KEY);
      return json({ url: `https://appcenter.intuit.com/connect/oauth2?${new URLSearchParams({ client_id: CLIENT_ID, response_type: 'code', scope: 'com.intuit.quickbooks.accounting', redirect_uri: REDIRECT, state })}` });
    }
    if (action === 'sync') return json(await sync(db, empresa_id));
    const { data: secret } = await db.from('quickbooks_segredos').select('refresh_token_cifrado').eq('empresa_id', empresa_id).maybeSingle();
    if (secret) try {
      const revoke = await fetch('https://developer.api.intuit.com/v2/oauth2/tokens/revoke', { method: 'POST', headers: { Authorization: `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ token: await unseal(secret.refresh_token_cifrado, KEY) }) });
      if (!revoke.ok) console.error(`QuickBooks revoke failed [${revoke.status}]: ${await revoke.text()}`);
    } catch (e) { console.error('QuickBooks revoke failed', e); }
    const { error: removal } = await db.from('quickbooks_conexoes').delete().eq('empresa_id', empresa_id);
    if (removal) return json({ error: 'QuickBooks could not be disconnected. Try again.' }, 500);
    return json({ disconnected: true });
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message, code: e.code }, e.status);
    console.error('quickbooks failed', e);
    return json({ error: 'QuickBooks is unavailable right now. Nothing was changed.' }, 500);
  }
});
