import { z } from 'npm:zod@3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isMember, serviceClient, signedIn } from '../_shared/auth.ts';
import { looksLikeVideo, safeFileName, videoContentType } from '../_shared/video.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// About 50 MB of video sent as text; larger files go through the resumable upload in the app.
const Body = z.object({
  testeId: z.string().uuid(),
  videoContent: z.string().min(16).max(70_000_000).regex(/^[A-Za-z0-9+/=]+$/),
  fileName: z.string().max(200).optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', details: parsed.error.flatten().fieldErrors }, 400);
    const admin = serviceClient();

    // The test must belong to a company the signed-in user is a member of.
    const { data: teste } = await admin.from('testes_equipamentos').select('id, ordem_servico_id, empresa_id').eq('id', parsed.data.testeId).maybeSingle();
    if (!teste || !(await isMember(admin, session.user.id, teste.empresa_id))) return json({ error: 'Test not found' }, 404);

    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(parsed.data.videoContent), (c) => c.charCodeAt(0)); } catch { return json({ error: 'Invalid video' }, 400); }
    if (!looksLikeVideo(bytes)) return json({ error: 'Only video files are accepted' }, 400);

    const storagePath = `teste_${teste.ordem_servico_id}_${Date.now()}_${safeFileName(parsed.data.fileName || '')}`;
    const { error: uploadError } = await admin.storage.from('videos-teste').upload(storagePath, bytes, { contentType: videoContentType(bytes), upsert: false });
    if (uploadError) {
      console.error('Erro no upload:', uploadError.message);
      return json({ error: 'Could not store the video' }, 500);
    }
    const videoUrl = admin.storage.from('videos-teste').getPublicUrl(storagePath).data.publicUrl;
    const { error: updateError } = await admin.from('testes_equipamentos').update({ video_url: videoUrl }).eq('id', teste.id).eq('empresa_id', teste.empresa_id);
    if (updateError) {
      await admin.storage.from('videos-teste').remove([storagePath]);
      return json({ error: 'Could not attach the video to the test' }, 500);
    }
    return json({ success: true, videoUrl, storagePath });
  } catch (error) {
    console.error('upload-video-from-url failed:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Could not upload the video' }, 500);
  }
});
