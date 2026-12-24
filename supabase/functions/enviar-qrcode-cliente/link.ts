import { followKey } from '../_shared/follow-key.ts';
import { safeOrigin } from '../_shared/origin.ts';

/** Called only after verifying membership and company-owned order existence. */
export async function trackingLink(origin: string | null | undefined, empresaId: string, numeroOrdem: string, companyName?: string | null, secret?: string): Promise<string> {
  const query = new URLSearchParams({ e: empresaId });
  if (companyName?.trim().toUpperCase().includes('MEC HYDRO')) query.set('k', await followKey(empresaId, numeroOrdem, secret));
  return `${safeOrigin(origin)}/ordem/${encodeURIComponent(numeroOrdem)}?${query}`;
}