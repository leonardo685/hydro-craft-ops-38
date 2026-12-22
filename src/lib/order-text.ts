/** Reads a pasted technical note (seal list, machining, dimensions, remarks) into order fields. */
export interface OrderTextPart { quantidade: number; peca: string }
export interface OrderTextMachining { quantidade: number; nome: string; codigo?: string }
export interface OrderText {
  camisa: string;
  haste: string;
  curso: string;
  pecas: OrderTextPart[];
  usinagem: OrderTextMachining[];
  observacoes: string;
  /** Lines that matched nothing, shown so nothing is dropped silently. */
  ignoradas: string[];
}

type DimKey = 'camisa' | 'haste' | 'curso';
const DIM_WORDS: Record<string, DimKey> = {
  camisa: 'camisa', bore: 'camisa', barrel: 'camisa', liner: 'camisa', tube: 'camisa',
  haste: 'haste', rod: 'haste',
  curso: 'curso', stroke: 'curso',
};
const NUM = String.raw`\d+(?:[.,]\d+)?\s*(?:mm|cm|in|pol|")?`;
const DIM = new RegExp(String.raw`(?<![\p{L}\d])(${Object.keys(DIM_WORDS).join('|')})\s*:?\s*((?:Ø|ø|⌀)?\s*${NUM}(?:\s*[x×]\s*${NUM})?)`, 'giu');

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

function quantity(text: string): number {
  const m = text.match(/(?:qtd|qtde|quantidade|qty|quantity)\.?\s*:?\s*(\d{1,4})/i)
    || text.match(/(?<![\d.,×x])\b(\d{1,4})\s*(?:peças?|pecas?|pieces?|un|und|unid|unidades?|units?|pcs|pçs?)\b/i)
    || text.match(/^(\d{1,4})\s*x\s+(?=\p{L})/iu);
  const n = m ? parseInt(m[1], 10) : 1;
  return n > 0 ? n : 1;
}

function heading(text: string): string {
  const t = tidy(text.replace(/:\s*$/, ''));
  if (t !== t.toUpperCase()) return t;
  const lower = t.toLowerCase();
  return (lower.charAt(0).toUpperCase() + lower.slice(1)).replace(/\bo-ring/g, 'O-ring');
}

export function parseOrderText(raw: string): OrderText {
  const out: OrderText = { camisa: '', haste: '', curso: '', pecas: [], usinagem: [], observacoes: '', ignoradas: [] };
  const lines = (raw || '').replace(/[\u2060\u200b-\u200f\ufeff]/g, '').replace(/\u00a0/g, ' ').split(/\r?\n/).map(l => l.trim());

  // A "Ø x length" value is more complete than a diameter alone; otherwise the later mention wins.
  const takeDims = (line: string): string => line.replace(DIM, (_all, word: string, value: string) => {
    const key = DIM_WORDS[word.toLowerCase()];
    const v = tidy(value).replace(/\s*[x×]\s*/g, ' x ');
    if (!(/ x /.test(out[key]) && !/ x /.test(v))) out[key] = v;
    return ' ';
  });

  let mode: 'part' | 'machining' | 'obs' | null = null;
  let machining: { title: string; details: string[] } | null = null;
  const obs: string[] = [];
  const closeMachining = () => {
    if (machining) out.usinagem.push({ quantidade: 1, nome: machining.details.length ? `${machining.title}: ${machining.details.join('; ')}` : machining.title, codigo: '' });
    machining = null;
  };

  for (const line of lines) {
    if (!line) {
      if (mode === 'machining' && machining && machining.details.length === 0) continue;
      if (mode === 'machining') closeMachining();
      mode = null;
      continue;
    }
    const numbered = line.match(/^\d{1,3}\s*[.)]\s*(\S.*)$/);
    if (numbered) {
      if (mode === 'machining') closeMachining();
      const peca = tidy(numbered[1]);
      out.pecas.push({ quantidade: quantity(peca), peca });
      mode = 'part';
      continue;
    }
    if (/^(usinagem|machining)\b/i.test(line) && (/:\s*$/.test(line) || line === line.toUpperCase())) {
      if (mode === 'machining') closeMachining();
      machining = { title: heading(line), details: [] };
      mode = 'machining';
      continue;
    }
    const note = line.match(/^(?:obs|observa[cç](?:[aã]o|[oõ]es)|notas?|notes?|remarks?)\.?\s*:\s*(.*)$/i);
    if (note) {
      if (mode === 'machining') closeMachining();
      const rest = tidy(takeDims(note[1]));
      if (rest) obs.push(rest);
      mode = 'obs';
      continue;
    }
    const bullet = line.match(/^[•·*\-–]\s*(\S.*)$/);
    const content = tidy(bullet ? bullet[1] : line);
    // Technical dimensions after a part list belong to the order, not the last seal.
    DIM.lastIndex = 0;
    if (DIM.test(content)) {
      const rest = tidy(takeDims(content));
      if (/\p{L}{2}/u.test(rest)) {
        if (mode === 'obs') obs.push(rest);
        else out.ignoradas.push(rest);
      }
      if (mode === 'machining') closeMachining();
      mode = mode === 'obs' ? 'obs' : null;
      continue;
    }
    if (mode === 'machining' && machining) { machining.details.push(content.replace(/[.;]$/, '')); continue; }
    if (mode === 'part' && out.pecas.length) { out.pecas[out.pecas.length - 1].peca += ` ${content}`; continue; }
    const rest = tidy(takeDims(content));
    if (mode === 'obs') { if (rest) obs.push(rest); continue; }
    if (/\p{L}{2}/u.test(rest)) out.ignoradas.push(rest);
  }
  if (mode === 'machining') closeMachining();
  out.observacoes = obs.join(' ');
  return out;
}

export function hasOrderText(r: OrderText): boolean {
  return Boolean(r.camisa || r.haste || r.curso || r.pecas.length || r.usinagem.length || r.observacoes);
}

/** Adds pasted parts after the ones already on the order, skipping exact repeats. */
export function mergeParts<T extends OrderTextPart>(current: T[], added: OrderTextPart[]): Array<T | OrderTextPart> {
  const seen = new Set(current.map(p => tidy(p.peca).toLowerCase()));
  const fresh = added.filter(p => { const k = tidy(p.peca).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  return [...current, ...fresh];
}

export function mergeMachining<T extends OrderTextMachining>(current: T[], added: OrderTextMachining[]): Array<T | OrderTextMachining> {
  const seen = new Set(current.map(p => tidy(p.nome).toLowerCase()));
  return [...current, ...added.filter(p => !seen.has(tidy(p.nome).toLowerCase()))];
}

export function mergeNotes(current: string, added: string): string {
  if (!added || (current || '').includes(added)) return current || '';
  return current?.trim() ? `${current.trim()}\n${added}` : added;
}
