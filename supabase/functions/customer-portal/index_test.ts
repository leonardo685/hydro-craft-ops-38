import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { stub } from 'https://deno.land/std@0.224.0/testing/mock.ts';

Deno.test('portal handler retrieves reports using the verified email, never caller identity', async () => {
  let handler!: (req: Request) => Promise<Response>;
  const serve = stub(Deno, 'serve', ((fn: typeof handler) => { handler = fn; }) as typeof Deno.serve);
  const names = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const previous = names.map(name => Deno.env.get(name));
  Deno.env.set(names[0], 'https://portal-test.supabase.co');
  Deno.env.set(names[1], 'test-anon-key');
  Deno.env.set(names[2], 'test-service-key');
  const calls: unknown[] = [];
  const accounts = [{ customer: { id: 'customer', nome: 'Customer' }, orders: [{ numero_ordem: 'MH-040-26' }] }];
  const fetchMock = stub(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    if (request.url.endsWith('/auth/v1/user')) {
      assertEquals(request.headers.get('Authorization'), 'Bearer customer-session');
      return Response.json({ id: 'verified-user', email: 'customer@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' });
    }
    assertEquals(request.url, 'https://portal-test.supabase.co/rest/v1/rpc/customer_portal_report');
    const args = await request.json();
    calls.push(args);
    assertEquals(args, { p_email: 'customer@example.com' });
    return Response.json(accounts);
  });
  try {
    await import('./index.ts');
    const anonymous = await handler(new Request('https://portal-test/customer-portal', { method: 'POST' }));
    assertEquals(anonymous.status, 401);
    assertEquals(calls.length, 0);
    const response = await handler(new Request('https://portal-test/customer-portal', {
      method: 'POST', headers: { Authorization: 'Bearer customer-session', 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_email: 'other@example.com', p_user_id: 'other-user' }),
    }));
    assertEquals(response.status, 200);
    // The internal order number is never sent to the customer.
    assertEquals(await response.json(), { accounts: [{ customer: { id: 'customer', nome: 'Customer' }, orders: [{ numero_ordem: '' }] }] });
    assertEquals(calls.length, 1);
  } finally {
    fetchMock.restore();
    serve.restore();
    names.forEach((name, index) => previous[index] === undefined ? Deno.env.delete(name) : Deno.env.set(name, previous[index]!));
  }
});