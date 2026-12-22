import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { stub } from 'https://deno.land/std@0.224.0/testing/mock.ts';
import { looksLikeVideo, safeFileName, MAX_VIDEO_BYTES, videoContentType } from './video.ts';
import { safeOrigin, DEFAULT_ORIGIN } from './origin.ts';

const PROJECT = 'https://security-test.supabase.co';
const USER = '11111111-1111-4111-8111-111111111111';
const OWN = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';
const TARGET = '44444444-4444-4444-8444-444444444444';

Deno.test('app links reject an outside destination and preserve the app and preview', () => {
  assertEquals(safeOrigin('https://attacker.example/sign'), DEFAULT_ORIGIN);
  assertEquals(safeOrigin('http://localhost:8080/somewhere'), 'http://localhost:8080');
  assertEquals(safeOrigin(DEFAULT_ORIGIN + '/page'), DEFAULT_ORIGIN);
  assertEquals(safeOrigin('javascript:alert(1)'), DEFAULT_ORIGIN);
});

Deno.test('video validation rejects text disguised as video and recognises video containers', () => {
  assertEquals(looksLikeVideo(new TextEncoder().encode('<script>alert(1)</script>')), false);
  const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0]);
  assertEquals(looksLikeVideo(mp4), true);
  assertEquals(videoContentType(mp4), 'video/mp4');
  const webm = new Uint8Array(16); webm.set([0x1a, 0x45, 0xdf, 0xa3]);
  assertEquals(looksLikeVideo(webm), true);
  assertEquals(videoContentType(webm), 'video/webm');
  assertEquals(looksLikeVideo(new Uint8Array(4)), false);
  assert(!safeFileName('../../image.html').includes('/'));
  assert(safeFileName('image.html').endsWith('.mp4'));
  assertEquals(MAX_VIDEO_BYTES, 500 * 1024 * 1024);
});

Deno.test({
  name: 'backend actions reject anonymous and foreign-company callers before any paid call or write',
  sanitizeResources: false, sanitizeOps: false,
  fn: async () => {
    let handler!: (req: Request) => Promise<Response>;
    const serve = stub(Deno, 'serve', ((fn: typeof handler) => { handler = fn; }) as typeof Deno.serve);
    const names = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY', 'LOVABLE_API_KEY', 'RESEND_API_KEY'];
    const before = names.map(n => Deno.env.get(n));
    names.forEach((n, i) => Deno.env.set(n, i === 0 ? PROJECT : 'test-key'));
    const calls: Request[] = [];
    let route: ((r: Request) => Response | Promise<Response>) | null = null;
    const fetchMock = stub(globalThis, 'fetch', async (input, init) => {
      const r = new Request(input, init);
      assert(r.url.startsWith(PROJECT), 'No request may leave the fake project');
      calls.push(r);
      if (route) return route(r);
      throw new Error('Unexpected request: ' + r.url);
    });
    const request = (body: unknown, authorized = false) => new Request(PROJECT + '/functions/test', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: 'Bearer user-token' } : {}) }, body: JSON.stringify(body),
    });
    const verified = (r: Request) => r.url.endsWith('/auth/v1/user') ? Response.json({ id: USER, email: 'person@example.com', created_at: '2020-01-01T00:00:00Z' }) : null;
    try {
      const endpoints = [
        ['../download-file/index.ts', { fileUrl: PROJECT + '/storage/v1/object/public/equipamentos/file.jpg' }],
        ['../retry-webhook/index.ts', { empresa_id: OTHER, webhook_url: 'https://attacker.example', tipo: 'test' }],
        ['../salvar-teste/index.ts', { ordemId: TARGET, dadosTeste: {} }],
        ['../transcribe-audio/index.ts', { audio: 'YWJj' }],
        ['../upload-video-from-url/index.ts', { testeId: TARGET, videoContent: 'AAAAAAAAAAAAAAAA' }],
        ['../upload-video-teste/index.ts', null],
        ['../consultar-nfe/index.ts', { chaveAcesso: '1'.repeat(44) }],
        ['../enviar-qrcode-cliente/index.ts', { empresaId: OTHER, numeroOrdem: 'MH-001-26', emails: ['person@example.com'] }],
        ['../criar-checkout-stripe/index.ts', { orcamento_id: TARGET }],
      ];
      const handlers = new Map<string, typeof handler>();
      for (const [module, body] of endpoints) {
        handler = undefined as never;
        await import(String(module));
        assert(handler, 'A handler must be registered for ' + module);
        handlers.set(String(module), handler);
        calls.length = 0;
        const response = await handler(request(body));
        assertEquals(response.status, 401, String(module));
        assertEquals(calls.length, 0, 'Anonymous requests must not read anything: ' + module);
      }

      // A signed-in stranger still cannot act on another company's order/test, send its email or use its configuration.
      route = (r) => verified(r) || (r.url.includes('/rest/v1/user_empresas') ? Response.json([]) : Response.json({ id: TARGET, empresa_id: OTHER, ordem_servico_id: TARGET }));
      for (const [name, body] of [
        ['../retry-webhook/index.ts', { empresa_id: OTHER, webhook_url: 'https://attacker.example', tipo: 'test' }],
        ['../salvar-teste/index.ts', { ordemId: TARGET, dadosTeste: {} }],
        ['../upload-video-from-url/index.ts', { testeId: TARGET, videoContent: 'AAAAAAAAAAAAAAAA' }],
        ['../enviar-qrcode-cliente/index.ts', { empresaId: OTHER, numeroOrdem: 'MH-001-26', emails: ['person@example.com'] }],
        ['../consultar-nfe/index.ts', { chaveAcesso: '1'.repeat(44) }],
        ['../transcribe-audio/index.ts', { audio: 'YWJj' }],
      ]) {
        calls.length = 0;
        const response = await handlers.get(String(name))!(request(body, true));
        assert([403, 404].includes(response.status), String(name) + ' must refuse a foreign-company caller, got ' + response.status);
        assert(calls.every(r => r.method === 'GET'), 'No write is allowed for an unauthorized company');
      }

      // A private bucket is read using the caller's token, not elevated credentials.
      route = (r) => {
        const auth = verified(r); if (auth) return auth;
        if (r.url.endsWith('/storage/v1/bucket/delivery-signatures')) return Response.json({ id: 'delivery-signatures', name: 'delivery-signatures', public: false });
        assertEquals(r.headers.get('Authorization'), 'Bearer user-token');
        return Response.json({ message: 'Not found' }, { status: 403 });
      };
      const denied = await handlers.get('../download-file/index.ts')!(request({ fileUrl: PROJECT + '/storage/v1/object/delivery-signatures/other/file.png' }, true));
      assertEquals(denied.status, 404);
      calls.length = 0;
      const external = await handlers.get('../download-file/index.ts')!(request({ fileUrl: 'https://attacker.example/secret' }, true));
      assertEquals(external.status, 403);
      assertEquals(calls.length, 1); // Auth only, never a fetch of the destination

      // An invitation cannot choose a role or company, impersonate a user, or omit its secret code.
      await import('../aceitar-convite/index.ts');
      assertEquals((await handler(request({ user_id: USER, convite_id: TARGET, empresa_id: OTHER, role: 'admin' }))).status, 400);
      route = (r) => {
        const auth = verified(r); if (auth) return auth;
        if (r.url.includes('/rest/v1/convites_empresa')) return Response.json({ id: TARGET, empresa_id: OWN, email: 'someoneelse@example.com', role: 'operador', expires_at: '2099-01-01T00:00:00Z', used: false });
        throw new Error('No membership or role write is allowed');
      };
      assertEquals((await handler(request({ token: 'a'.repeat(64), user_id: USER, empresa_id: OTHER, role: 'admin' }, true))).status, 403);

      // Correct invitation: the saved company/role and signed-in user are the only values written.
      const writes: { table: string; body: any }[] = [];
      route = async (r) => {
        const auth = verified(r); if (auth) return auth;
        const table = new URL(r.url).pathname.split('/').pop()!;
        if (table === 'convites_empresa' && r.method === 'GET') return Response.json({ id: TARGET, empresa_id: OWN, email: 'person@example.com', role: 'operador', expires_at: '2099-01-01T00:00:00Z', used: false, permissoes: { recebimentos: true, precos: false } });
        writes.push({ table, body: await r.json() });
        return Response.json(table === 'convites_empresa' ? [{ id: TARGET }] : []);
      };
      const accepted = await handler(request({ token: 'a'.repeat(64), user_id: OTHER, empresa_id: OTHER, role: 'admin' }, true));
      assertEquals(accepted.status, 200);
      assertEquals(writes.find(w => w.table === 'user_empresas')!.body, { user_id: USER, empresa_id: OWN, is_owner: false });
      assertEquals(writes.find(w => w.table === 'user_roles')!.body, { user_id: USER, role: 'operador' });
      // Starting permissions come only from the saved invitation, for its own company and the signed-in user.
      assertEquals(writes.find(w => w.table === 'user_permissions')!.body, [
        { empresa_id: OWN, user_id: USER, menu_item: 'recebimentos', can_access: true },
        { empresa_id: OWN, user_id: USER, menu_item: 'precos', can_access: false },
      ]);

      // Open invitation (no email) from the sign-up screen, before any session exists: only a brand-new, unlinked account is accepted.
      const openInvite = (created: string, linked: boolean) => {
        const written: string[] = [];
        route = async (r) => {
          const url = new URL(r.url);
          if (url.pathname.includes('/auth/v1/admin/users/')) return Response.json({ id: OTHER, email: 'new@example.com', created_at: created });
          const table = url.pathname.split('/').pop()!;
          if (table === 'convites_empresa' && r.method === 'GET') return Response.json({ id: TARGET, empresa_id: OWN, email: null, role: 'operador', expires_at: '2099-01-01T00:00:00Z', used: false });
          if (table === 'user_empresas' && r.method === 'GET') return Response.json(linked ? [{ empresa_id: OTHER }] : []);
          written.push(table);
          return Response.json(table === 'convites_empresa' ? [{ id: TARGET }] : []);
        };
        return written;
      };
      let written = openInvite(new Date().toISOString(), false);
      assertEquals((await handler(request({ token: 'a'.repeat(64), user_id: OTHER }))).status, 200);
      assert(written.includes('user_empresas') && written.includes('user_roles'));
      written = openInvite('2020-01-01T00:00:00Z', false);
      assertEquals((await handler(request({ token: 'a'.repeat(64), user_id: OTHER }))).status, 401);
      written = openInvite(new Date().toISOString(), true);
      assertEquals((await handler(request({ token: 'a'.repeat(64), user_id: OTHER }))).status, 401);
      assertEquals(written.length, 0);
      assertEquals((await handler(request({ token: 'a'.repeat(64) }))).status, 401);
    } finally {
      serve.restore(); fetchMock.restore();
      names.forEach((n, i) => before[i] === undefined ? Deno.env.delete(n) : Deno.env.set(n, before[i]!));
    }
  },
});
