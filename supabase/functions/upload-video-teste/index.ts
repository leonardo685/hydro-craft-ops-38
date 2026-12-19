import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isMember, serviceClient, signedIn } from '../_shared/auth.ts';
import { looksLikeVideo, MAX_VIDEO_BYTES, safeFileName, VIDEO_TYPES } from '../_shared/video.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    if (Number(req.headers.get('content-length') || 0) > MAX_VIDEO_BYTES + 1024 * 1024) return json({ error: 'The video must be 500 MB or smaller' }, 413);

    const formData = await req.formData().catch(() => null);
    const testeId = formData?.get('testeId');
    const videoFile = formData?.get('video');
    if (typeof testeId !== 'string' || !UUID.test(testeId) || !(videoFile instanceof File)) return json({ error: 'testeId e video são obrigatórios' }, 400);
    if (videoFile.size === 0 || videoFile.size > MAX_VIDEO_BYTES) return json({ error: 'The video must be 500 MB or smaller' }, 413);
    if (!VIDEO_TYPES.includes(videoFile.type)) return json({ error: 'Only video files are accepted' }, 400);
    if (!looksLikeVideo(new Uint8Array(await videoFile.slice(0, 16).arrayBuffer()))) return json({ error: 'Only video files are accepted' }, 400);

    // The test must belong to a company the signed-in user is a member of.
    const admin = serviceClient();
    const { data: teste } = await admin.from('testes_equipamentos').select('id, ordem_servico_id, empresa_id').eq('id', testeId).maybeSingle();
    if (!teste || !(await isMember(admin, session.user.id, teste.empresa_id))) return json({ error: 'Test not found' }, 404);

    const fileName = `teste_${teste.ordem_servico_id}_${Date.now()}_${safeFileName(videoFile.name)}`;
    const { error: uploadError } = await admin.storage.from('videos-teste').upload(fileName, videoFile, { contentType: videoFile.type, upsert: false });
    if (uploadError) {
      console.error('Erro no upload:', uploadError.message);
      return json({ error: 'Could not store the video' }, 500);
    }
    const videoUrl = admin.storage.from('videos-teste').getPublicUrl(fileName).data.publicUrl;
    const { error: updateError } = await admin.from('testes_equipamentos').update({ video_url: videoUrl }).eq('id', teste.id).eq('empresa_id', teste.empresa_id);
    if (updateError) {
      await admin.storage.from('videos-teste').remove([fileName]);
      return json({ error: 'Could not attach the video to the test' }, 500);
    }
    return json({ success: true, videoUrl, fileName });
  } catch (error) {
    console.error('upload-video-teste failed:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Could not upload the video' }, 500);
  }
});
