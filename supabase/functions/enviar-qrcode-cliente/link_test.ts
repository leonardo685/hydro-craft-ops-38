import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { trackingLink } from './link.ts';
import { validFollowKey } from '../_shared/follow-key.ts';

Deno.test('QR email link includes a valid company/order key for MEC HYDRO', async () => {
  const url = new URL(await trackingLink('https://fixzys.lovable.app', 'company', 'MH-044-26', 'Mec Hydro', 'secret'));
  assertEquals(url.pathname, '/ordem/MH-044-26');
  assertEquals(url.searchParams.get('e'), 'company');
  assertEquals(await validFollowKey(url.searchParams.get('k'), 'company', 'MH-044-26', 'secret'), true);
  assertEquals(await validFollowKey(url.searchParams.get('k'), 'other', 'MH-044-26', 'secret'), false);
});

Deno.test('Brazilian email links keep their existing company-only format', async () => {
  assertEquals(await trackingLink('https://fixzys.lovable.app', 'company', 'MH-044-26', 'MEC HIDRO', 'secret'), 'https://fixzys.lovable.app/ordem/MH-044-26?e=company');
});