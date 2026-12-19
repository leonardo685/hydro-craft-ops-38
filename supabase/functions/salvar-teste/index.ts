import { z } from 'npm:zod@3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isMember, serviceClient, signedIn } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const text = z.union([z.string().max(5000), z.number()]).nullish();
const flag = z.boolean().nullish();
const Body = z.object({
  ordemId: z.string().uuid(),
  dadosTeste: z.object({
    curso: text, qtdCiclos: text, pressaoMaximaTrabalho: text, tempoMinutos: text, pressaoAvanco: text, pressaoRetorno: text,
    checkVazamentoPistao: flag, checkVazamentoVedacoesEstaticas: flag, checkVazamentoHaste: flag, testePerformancePR004: text,
    espessuraCamada: text, checkOk: flag, observacao: text, dataHoraTeste: text, resultadoTeste: z.string().max(50).nullish(),
    videoUrl: z.string().url().max(2000).nullish().or(z.literal('')),
  }),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const session = await signedIn(req);
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', details: parsed.error.flatten().fieldErrors }, 400);
    const { ordemId, dadosTeste: d } = parsed.data;
    const admin = serviceClient();

    // The order must belong to a company the signed-in user is a member of.
    const { data: ordem } = await admin.from('ordens_servico').select('id, empresa_id').eq('id', ordemId).maybeSingle();
    if (!ordem || !(await isMember(admin, session.user.id, ordem.empresa_id))) return json({ error: 'Order not found' }, 404);

    const { error: insertError } = await admin.from('testes_equipamentos').insert({
      ordem_servico_id: ordem.id,
      empresa_id: ordem.empresa_id,
      curso: d.curso,
      qtd_ciclos: d.qtdCiclos,
      pressao_maxima_trabalho: d.pressaoMaximaTrabalho,
      tempo_minutos: d.tempoMinutos,
      pressao_avanco: d.pressaoAvanco,
      pressao_retorno: d.pressaoRetorno,
      check_vazamento_pistao: d.checkVazamentoPistao,
      check_vazamento_vedacoes_estaticas: d.checkVazamentoVedacoesEstaticas,
      check_vazamento_haste: d.checkVazamentoHaste,
      teste_performance_pr004: d.testePerformancePR004,
      espessura_camada: d.espessuraCamada,
      check_ok: d.checkOk,
      observacao: d.observacao,
      data_hora_teste: d.dataHoraTeste,
      video_url: d.videoUrl || null,
      tipo_teste: 'Teste Final',
      resultado_teste: d.resultadoTeste || 'aprovado',
    });
    if (insertError) {
      console.error('Erro ao inserir teste:', insertError.message);
      return json({ error: 'Could not save the test' }, 500);
    }
    const { error: updateError } = await admin.from('ordens_servico').update({ status: 'em_teste' }).eq('id', ordem.id).eq('empresa_id', ordem.empresa_id);
    if (updateError) {
      console.error('Erro ao atualizar ordem:', updateError.message);
      return json({ error: 'Could not update the order' }, 500);
    }
    return json({ success: true });
  } catch (error) {
    console.error('salvar-teste failed:', error instanceof Error ? error.message : String(error));
    return json({ error: 'Could not save the test' }, 500);
  }
});
