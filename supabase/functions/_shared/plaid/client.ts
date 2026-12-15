import { plaidBaseUrl } from './core.ts';

export class PlaidError extends Error {
  constructor(public code: string, public status: number, public type = '') { super(code); }
}

export function plaidConfigured(): boolean {
  return !!(Deno.env.get('PLAID_CLIENT_ID') && Deno.env.get('PLAID_SECRET') && Deno.env.get('PLAID_ENV'));
}

/** Calls Plaid with the server credentials; errors carry only Plaid's error code, never tokens. */
export async function plaidPost<T = Record<string, unknown>>(path: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${plaidBaseUrl(Deno.env.get('PLAID_ENV'))}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: Deno.env.get('PLAID_CLIENT_ID'), secret: Deno.env.get('PLAID_SECRET'), ...body }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new PlaidError(String(data?.error_code || 'PLAID_REQUEST_FAILED'), response.status, String(data?.error_type || ''));
  return data as T;
}
