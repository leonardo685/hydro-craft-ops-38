import { z } from 'npm:zod@3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { serviceClient, signedIn } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.object({ fileUrl: z.string().url().max(2000), fileName: z.string().max(300).optional() });

/**
 * Downloads a stored file for a signed-in team member. Only this project's own storage is read, and only
 * files the caller is allowed to read: private storage uses their own session and its access rules.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', details: parsed.error.flatten().fieldErrors }, 400);

    const target = new URL(parsed.data.fileUrl);
    const project = new URL(Deno.env.get('SUPABASE_URL') || '');
    const match = target.pathname.match(/^\/storage\/v1\/object\/(?:public\/)?([^/]+)\/(.+)$/);
    if (target.origin !== project.origin || !match) return json({ error: 'File not available' }, 403);
    const bucket = match[1];
    const path = decodeURIComponent(match[2]);
    if (path.split('/').includes('..')) return json({ error: 'File not available' }, 403);

    const admin = serviceClient();
    const { data: info } = await admin.storage.getBucket(bucket);
    if (!info) return json({ error: 'File not available' }, 403);

    // Public buckets need no private access. For private buckets, Storage enforces the caller's own policies.
    const reader = info.public ? admin : session.client;
    const { data, error } = await reader.storage.from(bucket).download(path);
    if (error || !data) return json({ error: 'File not found' }, 404);
    const bytes = await data.arrayBuffer();
    const name = (parsed.data.fileName || 'download').replace(/[^\w.\- ]/g, '_');
    return new Response(bytes, {
      headers: {
        ...corsHeaders,
        'Content-Type': data.type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Content-Length': bytes.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error('download-file failed:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Could not download the file' }, 500);
  }
});
