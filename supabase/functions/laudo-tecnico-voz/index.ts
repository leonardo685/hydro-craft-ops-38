const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GATEWAY = 'https://ai.gateway.lovable.dev';
const MAX_BYTES = 13 * 1024 * 1024; // abaixo do limite de 14MB do modelo de transcrição

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const instrucoes = (idioma: string) => {
  return `Você é um engenheiro de manutenção hidráulica que redige laudos técnicos.
Receberá a fala livre de um técnico (possivelmente com gírias, repetições e erros de transcrição).
Reescreva como laudo técnico formal, organizado em tópicos numerados por componente.

Idioma de saída:
${idioma === 'en' ? '- O idioma da empresa MEC HYDRO é obrigatório: escreva todo o laudo em INGLÊS, mesmo quando a fala for em português ou pedir outro idioma. Preserve nomes próprios, marcas e códigos exatamente.' : `
- Se o técnico pedir explicitamente um idioma na fala (ex.: "escreve em inglês", "in Spanish", "en español"), escreva o laudo inteiro nesse idioma e não inclua o pedido no texto.
- Caso contrário, escreva no mesmo idioma em que o técnico falou.
`}
- Se houver laudo já existente em outro idioma, traduza-o também para o idioma de saída.

Formato obrigatório de saída (texto puro, sem markdown, sem asteriscos):
1. Nome do Componente
Descrição objetiva e formal do problema encontrado, causa provável quando mencionada.

2. Nome do Componente
...

Regras:
- Use apenas informação presente na fala; não invente medidas, causas ou componentes.
- Preserve números, medidas, unidades, materiais e códigos exatamente como ditos (ex.: Ø25,4 mm (1")).
- Uma linha em branco entre tópicos. Sem introdução nem conclusão.
- Se a fala não trouxer conteúdo técnico, devolva o texto corrigido em uma única frase.`;
};

const instrucoesFollowUp = `You write customer-facing service progress updates for MEC-HYDRO Hydraulics (USA).
You receive notes from a technician, typed or dictated, in Portuguese or English (possibly informal, with transcription errors).
Rewrite them as a short, professional, objective technical update in ENGLISH, easy for the customer to understand.

Rules:
- Always write in English, regardless of the input language.
- Use ONLY information present in the notes. Never invent diagnoses, inspection results, services performed, measurements, dates or forecasts.
- Preserve numbers, measurements, units, materials and codes exactly.
- First line: a short stage title (max 6 words, e.g. "Disassembly and Inspection"). Then a blank line, then 1-3 short paragraphs.
- Plain text only: no markdown, no asterisks, no greetings, no signature.`;

async function exigirUsuario(req: Request) {
  const authorization = req.headers.get('Authorization') || '';
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: authorization, apikey: Deno.env.get('SUPABASE_ANON_KEY') || '' },
  });
  return r.ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  if (!apiKey) return json({ error: 'LOVABLE_API_KEY não configurada' }, 500);

  try {
    const declarado = Number(req.headers.get('content-length') || '0');
    if (declarado > MAX_BYTES + 1024 * 1024) {
      return json({ error: 'Áudio muito longo. Grave trechos menores.' }, 413);
    }

    const form = await req.formData();
    const file = form.get('file');
    const idioma = String(form.get('language') || 'pt-BR');
    const textoAtual = String(form.get('current') || '');
    const followUp = String(form.get('mode') || '') === 'followup';
    if (followUp && !(await exigirUsuario(req))) return json({ error: 'Unauthorized' }, 401);
    const notas = String(form.get('text') || '').slice(0, 8000);

    const semAudio = !(file instanceof File) || file.size < 2048;
    if (semAudio && !(followUp && notas.trim())) {
      return json({ error: 'Gravação vazia. Grave novamente.' }, 400);
    }
    let transcript = '';
    if (!semAudio && file instanceof File) {
    if (file.size > MAX_BYTES) {
      return json({ error: 'Áudio muito longo. Grave trechos menores.' }, 413);
    }
    const nome = file.name || 'recording.wav';
    const tipoValido =
      file.type.startsWith('audio/') ||
      file.type === 'application/octet-stream' ||
      /\.(wav|mp3|m4a|webm|ogg|flac)$/i.test(nome);
    if (!tipoValido) {
      return json({ error: 'Formato de áudio não suportado.' }, 400);
    }

    // 1) Transcrição — o modelo exige MIME audio/*
    const extensao = (nome.split('.').pop() || 'wav').toLowerCase();
    const mime = file.type.startsWith('audio/') ? file.type : `audio/${extensao === 'm4a' ? 'mp4' : extensao}`;
    const audioFile = new File([await file.arrayBuffer()], nome, { type: mime });

    const upstreamForm = new FormData();
    upstreamForm.append('model', 'google/gemini-3.5-transcribe');
    upstreamForm.append('file', audioFile, nome);
    upstreamForm.append('response_format', 'json');


    const trRes = await fetch(`${GATEWAY}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: { 'Lovable-API-Key': apiKey, 'X-Lovable-AIG-SDK': 'fetch' },
      body: upstreamForm,
    });

    if (!trRes.ok) {
      const detalhe = await trRes.text();
      console.error('Falha na transcrição:', trRes.status, detalhe);
      return json({ error: 'Não foi possível transcrever o áudio.', status: trRes.status }, trRes.status);
    }

    const trJson = await trRes.json();
    transcript = String(trJson?.text ?? '').trim();
    if (!transcript && !notas.trim()) {
      return json({ error: 'Nenhuma fala reconhecida. Grave novamente.' }, 400);
    }
    }

    // 2) Organização em tópicos formais (streaming consumido no servidor)
    const partes = followUp ? [
      notas.trim() ? `Technician notes:\n${notas.trim()}\n\n` : '',
      transcript ? `Dictated notes:\n${transcript}` : '',
    ].join('') : [
      textoAtual.trim()
        ? `Laudo já existente (mantenha e complemente, renumerando os tópicos):\n${textoAtual.trim()}\n\n`
        : '',
      `Fala do técnico:\n${transcript}`,
    ].join('');

    const aiRes = await fetch(`${GATEWAY}/v1/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Lovable-API-Key': apiKey,
        'X-Lovable-AIG-SDK': 'fetch',
      },
      body: JSON.stringify({
        model: 'openai/gpt-6-astra',
        instructions: followUp ? instrucoesFollowUp : instrucoes(idioma),
        input: partes,
        stream: true,
        reasoning: { effort: 'low', summary: 'auto' },
        include: ['reasoning.encrypted_content'],
        store: false,
      }),
    });

    if (!aiRes.ok || !aiRes.body) {
      const detalhe = await aiRes.text();
      console.error('Falha na organização do laudo:', aiRes.status, detalhe);
      return json({ error: 'Não foi possível organizar o laudo.', transcript }, aiRes.status || 500);
    }

    const reader = aiRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let texto = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const linhas = buffer.split('\n');
      buffer = linhas.pop() ?? '';
      for (const linha of linhas) {
        if (!linha.startsWith('data:')) continue;
        const dados = linha.slice(5).trim();
        if (!dados || dados === '[DONE]') continue;
        try {
          const evento = JSON.parse(dados);
          if (evento.type === 'response.output_text.delta' && typeof evento.delta === 'string') {
            texto += evento.delta;
          } else if (evento.type === 'response.completed' && !texto) {
            texto = String(evento?.response?.output_text ?? '');
          }
        } catch {
          // ignora fragmentos não-JSON
        }
      }
    }

    const laudo = texto.trim() || transcript || notas;
    return json({ transcript, laudo });
  } catch (error) {
    console.error('Erro em laudo-tecnico-voz:', error);
    return json({ error: (error as Error).message || 'Erro inesperado' }, 500);
  }
});
