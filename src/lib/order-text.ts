/** Reads a pasted technical note (seal list, machining, dimensions, remarks) into order fields. */
export interface OrderTextPart { quantidade: number; peca: string }
export interface OrderTextMachining { quantidade: number; nome: string; codigo?: string }
export interface OrderText {
  tipoEquipamento: string;
  /** Working pressure only; a test pressure is not the same value and stays in the notes. */
  pressao: string;
  servicos: OrderTextMachining[];
  /** Prices written in the text, kept out of the part descriptions and offered as suggested prices for the notes. */
  precos: string[];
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

const MONEY = /(?:US\$|R\$|\$)\s*\d/;
/** Drops the " – $149.34" / " – Unit price: $53.75" pieces of a line, so part descriptions carry no prices. */
function withoutPrices(text: string): string {
  if (!MONEY.test(text)) return text;
  const bits = text.split(/(\s+[–—-]\s+)/);
  let kept = '';
  for (let i = 0; i < bits.length; i += 2) {
    if (MONEY.test(bits[i])) continue;
    kept += (kept ? bits[i - 1] ?? ' – ' : '') + bits[i];
  }
  return tidy(kept.replace(/(?:US\$|R\$|\$)\s*\d[\d.,]*/g, ''));
}

/** "VS45007X137 – $149.34": the item name with only its price pieces, for the suggested-price note. */
function priceNote(text: string): string {
  const bits = text.replace(/^\d{1,4}\s*[x×]\s+/i, '').split(/\s+[–—-]\s+/).map(b => noDot(tidy(b)));
  const priced = bits.filter(b => MONEY.test(b));
  const name = bits.find(b => !MONEY.test(b));
  return name ? `${name} – ${priced.join(' – ')}` : noDot(tidy(text));
}

type SectionKind = 'specs' | 'parts' | 'machining' | 'services' | 'notes' | 'other';
function sectionKind(title: string): SectionKind {
  if (/SPECIFICATION|ESPECIFICA|DADOS T[ÉE]CNICOS|TECHNICAL DATA|DIMENS/.test(title)) return 'specs';
  if (/SEAL|KIT|VEDA|PURCHAS|COMPRA|PARTS|PE[ÇC]AS|MATERIA/.test(title)) return 'parts';
  if (/MACHINING|USINAGE|FLANGE|FABRICA|MANUFACTUR/.test(title)) return 'machining';
  if (/SERVICE|SERVI[ÇC]O|SCOPE|ESCOPO|INSPECTION|INSPE[ÇC]|TEST/.test(title)) return 'services';
  if (/NOTE|NOTA|OBS|REMARK/.test(title)) return 'notes';
  return 'other';
}
/** "1. SEAL KIT" is a section title; "1. MOR-96X3" is a part. */
function isSectionTitle(text: string): boolean {
  if (text !== text.toUpperCase() || /\p{Ll}/u.test(text)) return false;
  if (/\p{L}-?\d|\d\p{L}/u.test(text) || MONEY.test(text)) return false;
  return (text.match(/\p{L}{3,}/gu) || []).length >= 2;
}
const titleCase = (text: string) => tidy(text).toLowerCase().replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase());
const word = (label: string, words: string) => new RegExp(`(^|[^\\p{L}])(${words})([^\\p{L}]|$)`, 'u').test(label);
const noDot = (text: string) => text.replace(/[.;]$/, '');

function heading(text: string): string {
  const t = tidy(text.replace(/:\s*$/, ''));
  if (t !== t.toUpperCase()) return t;
  const lower = t.toLowerCase();
  return (lower.charAt(0).toUpperCase() + lower.slice(1)).replace(/\bo-ring/g, 'O-ring');
}

export function parseOrderText(raw: string): OrderText {
  const out: OrderText = { tipoEquipamento: '', pressao: '', servicos: [], precos: [], camisa: '', haste: '', curso: '', pecas: [], usinagem: [], observacoes: '', ignoradas: [] };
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

  // Documents split into numbered sections ("2. SEAL KIT"): each section says what its lines are.
  let section: { kind: SectionKind; title: string; lines: number; details: string[]; quantidade: number } | null = null;
  let rodDia = '', rodLen = '';
  const closeSection = () => {
    if (!section) return;
    if (section.kind === 'machining' && section.details.length) out.usinagem.push({ quantidade: section.quantidade, nome: `${titleCase(section.title)}: ${section.details.join('; ')}`, codigo: '' });
    // A capitalised numbered line with nothing under it was a part, not a title.
    else if (section.lines === 0) out.pecas.push({ quantidade: quantity(section.title), peca: section.title });
    section = null;
  };
  const clean = (text: string) => {
    const kept = withoutPrices(text);
    if (kept !== text) out.precos.push(priceNote(text));
    return kept;
  };
  const spec = (label: string, value: string): boolean => {
    const l = label.toLowerCase();
    if (word(l, 'rod|haste')) {
      if (/length|comprimento/.test(l)) rodLen = value;
      else if (/diam|diâm/.test(l) || /^(rod|haste)$/.test(l)) rodDia = value;
      else return false;
    } else if (word(l, 'bore|camisa|barrel')) out.camisa = value;
    else if (word(l, 'stroke|curso')) out.curso = value;
    else if (/equip/.test(l) && word(l, 'type|tipo')) out.tipoEquipamento = value;
    else if (/press/.test(l) && !/test/.test(l)) out.pressao = value;
    else return false;
    return true;
  };

  for (const line of lines) {
    const title = line.match(/^\d{1,3}\s*[.)]\s*(\S.*)$/);
    if (title && isSectionTitle(tidy(title[1]))) {
      if (mode === 'machining') closeMachining();
      closeSection();
      mode = null;
      section = { kind: sectionKind(tidy(title[1])), title: tidy(title[1]), lines: 0, details: [], quantidade: 1 };
      continue;
    }
    if (section && line && !(title && section.kind !== 'parts')) {
      section.lines++;
      const raw = tidy((title ? title[1] : line).replace(/^[•·*\-–]\s*/, ''));
      const text = clean(raw);
      if (!/\p{L}{2}/u.test(text)) continue;
      const pair = text.match(/^([^:]{2,60}):\s*(\S.*)$/);
      if (section.kind === 'specs' && pair && spec(tidy(pair[1]), noDot(tidy(pair[2])))) continue;
      if (section.kind === 'parts') {
        const counted = text.match(/^(\d{1,4})\s*[x×]\s+(\S.*)$/i);
        if (counted) { out.pecas.push({ quantidade: parseInt(counted[1], 10) || 1, peca: noDot(tidy(counted[2])) }); continue; }
        if (title) { out.pecas.push({ quantidade: quantity(text), peca: noDot(text) }); continue; }
        // A line that was only a total (its amount was just removed) says nothing without the price.
        if (text !== raw && /total|cost|custo|valor|price|preço/i.test(text)) continue;
      }
      if (section.kind === 'machining') {
        const amount = pair && /^(qty|qtd|qtde|quantity|quantidade)\.?$/i.test(tidy(pair[1])) ? pair[2].match(/^(\d{1,4})\b/) : null;
        if (amount) section.quantidade = parseInt(amount[1], 10) || 1;
        else section.details.push(noDot(text));
        continue;
      }
      if (section.kind === 'services') { out.servicos.push({ quantidade: 1, nome: noDot(text), codigo: '' }); continue; }
      if (section.kind === 'notes') { obs.push(text); continue; }
      out.ignoradas.push(text);
      continue;
    }
    if (section && !line) continue;
    if (section) closeSection();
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
  closeSection();
  if (rodDia || rodLen) out.haste = [rodDia, rodLen].filter(Boolean).join(' x ');
  out.observacoes = obs.join('\n');
  return out;
}

export function hasOrderText(r: OrderText): boolean {
  return Boolean(r.tipoEquipamento || r.pressao || r.servicos.length || r.precos.length || r.camisa || r.haste || r.curso || r.pecas.length || r.usinagem.length || r.observacoes);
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
