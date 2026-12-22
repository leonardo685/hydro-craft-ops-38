// Customer dashboard files are never handed out as long-lived storage links. Each file gets a ticket that
// the function re-checks on every open: once access is disabled (or a team member leaves) the ticket stops working.
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const unb64url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const FILE_BUCKETS = ['equipamentos', 'documentos-tecnicos', 'videos-teste', 'follow-up-media', 'delivery-signatures'];

/** e: company, c: customer, m: customer email or s: team member id, b/p: bucket and path, x: expiry (seconds). */
export type FileTicket = { e: string; c: string; m?: string; s?: string; b: string; p: string; x: number };
export type FileViewer = { m: string } | { s: string };

async function sign(body: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`customer-portal-file:${body}`))));
}

export async function createFileTicket(secret: string, ticket: Omit<FileTicket, 'x'>, hours = 6, now = Date.now()): Promise<string> {
  if (!secret || !FILE_BUCKETS.includes(ticket.b) || !ticket.p || !ticket.e || !ticket.c || (!ticket.m && !ticket.s)) throw new Error('Invalid file');
  const body = b64url(enc.encode(JSON.stringify({ ...ticket, x: Math.floor(now / 1000) + hours * 3600 })));
  return `${body}.${await sign(body, secret)}`;
}

/** The ticket's content only when the signature matches and it has not expired. */
export async function readFileTicket(secret: string, value: string | null, now = Date.now()): Promise<FileTicket | null> {
  const [body, sig, extra] = (value || '').split('.');
  if (!secret || !body || !sig || extra !== undefined) return null;
  const expected = await sign(body, secret);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const t = JSON.parse(new TextDecoder().decode(unb64url(body))) as FileTicket;
    if (typeof t.x !== 'number' || t.x * 1000 <= now || !FILE_BUCKETS.includes(t.b) || !t.p || t.p.split('/').some((s) => s === '..' || s === '.')) return null;
    return t.e && t.c && (t.m || t.s) ? t : null;
  } catch { return null; }
}

/** Builds the address the dashboard uses for one file of one customer account. */
export function fileLinks(secret: string, base: string, viewer: FileViewer) {
  return async (bucket: string, path: string | null, account: { company?: { id?: string }; customer?: unknown }): Promise<string | null> => {
    const e = account.company?.id, c = (account.customer as { id?: string } | undefined)?.id;
    if (!path || !e || !c) return null;
    try { return `${base}/functions/v1/customer-portal?f=${await createFileTicket(secret, { e, c, b: bucket, p: path, ...viewer })}`; }
    catch { return null; }
  };
}

type Rows = { from: (table: string) => any };
/** Whether the person a ticket was issued to may still see this customer's files right now. */
export async function ticketStillAllowed(admin: Rows, t: Pick<FileTicket, 'e' | 'c' | 'm' | 's'>): Promise<boolean> {
  if (t.m) {
    const { data } = await admin.from('customer_portal_access').select('id').eq('empresa_id', t.e).eq('cliente_id', t.c).eq('email', t.m).eq('ativo', true).limit(1);
    return !!data?.length;
  }
  if (t.s) {
    const { data } = await admin.from('user_empresas').select('id').eq('user_id', t.s).eq('empresa_id', t.e).limit(1);
    return !!data?.length;
  }
  return false;
}
