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

type SectionKind = 'specs' | 'parts' | 'machining' | 'services' | 'notes' | 'prices' | 'other';
function sectionKind(title: string): SectionKind {
  if (/SPECIFICATION|ESPECIFICA|DADOS T[ÉE]CNICOS|TECHNICAL DATA|DIMENS/.test(title)) return 'specs';
  if (/COST|CUSTO|PRICE|PRE[ÇC]O/.test(title)) return 'prices';
  if (/SEAL|KIT|VEDA|PURCHAS|COMPRA|PARTS|PE[ÇC]AS|MATERIA/.test(title)) return 'parts';
  if (/MACHINING|USINAGE|FLANGE|FABRICA|MANUFACTUR/.test(title)) return 'machining';
  if (/SERVICE|SERVI[ÇC]O|SCOPE|ESCOPO|INSPECTION|INSPE[ÇC]|TEST/.test(title)) return 'services';
  if (/NOTE|NOTA|OBS|REMARK|REQUIRE|REQUISIT/.test(title)) return 'notes';
  return 'other';
}
/** "1. SEAL KIT" is a section title; "1. MOR-96X3" is a part. */
function isSectionTitle(text: string): boolean {
  if (text !== text.toUpperCase() || /\p{Ll}/u.test(text)) return false;
  if (/\p{L}-?\d|\d\p{L}/u.test(text) || MONEY.test(text)) return false;
  return (text.match(/\p{L}{3,}/gu) || []).length >= 2;
}
/** "Scope of Work" on a line of its own: a section title written without a number, in a report split by blank lines. */
function isPlainTitle(line: string, previous: string | undefined): boolean {
  if (!line || previous || line.length > 70 || /[:\d]/.test(line) || /[.;,!?]$/.test(line) || /^[•·*\-–]/.test(line) || MONEY.test(line)) return false;
  const words = line.match(/\p{L}{4,}/gu) || [];
  return words.length > 0 && words.every(w => /^\p{Lu}/u.test(w));
}
const PAIR = /^([^:]{2,60}):\s*(\S.*)$/;
const COUNTED = /^(\d{1,4})\s*[x×]\s+(\S.*)$/i;
const QTY_LABEL = /^(qty|qtd|qtde|quantity|quantidade)\.?$/i;
const PRICE_LABEL = /price|pre[çc]o|total|cost|custo|valor/i;
const PART_NO_LABEL = /^(part\s*(number|no\.?|#)|p\/n|pn|c[oó]digo|code|refer[eê]nc\w*|ref\.?)$/i;
/** "568-446V" or "575-449T (proposed part number)": a value that is a part code, not a measure or a material. */
const CODE = /^[A-Z0-9][A-Z0-9./-]*\d[A-Z0-9./-]*(\s*\(.*\))?$/i;
/** "1. Scope of Work": the number in front of a title or a list line. */
const NUMBERED = /^\d{1,3}\s*[.)]\s+(?=\p{L})/u;
/** "4x Part Number: …" or "1xPart Number: …": the amount written in front of a labelled part. */
const LEADING_COUNT = /^(\d{1,4})\s*[x×]\s*(\p{L}.*)$/iu;
const ASSEMBLY = /\b(assembly|conjunto|montagem)\b/i;
const LABEL_LEAD = 'Required|Recommended|Original|Minimum|Maximum|Min|Max|Nominal|Inside|Outside|Overall|Bore|Rod|Seal|Spigot|Cross|Supply|Unit|List|Part|Groove|Piston|Inner|Outer|Shaft';
/** Where a second "Label: value" starts on the same line ("Material: Bronze Nominal Inside Diameter: 6.000”"). */
const LABEL_START = new RegExp(`(?<!\\b(?:${LABEL_LEAD}))\\s+(?=(?:(?:${LABEL_LEAD})\\s+){0,3}(?:Diameter|Height|Width|Thickness|Section|Length|Material|Quantity|Qty|Price|Number|Dimensions|Configuration|Total|Hardness|Size|Depth)\\s*:\\s)`, 'g');
const splitLabels = (row: string): string[] => PAIR.test(row) ? row.split(LABEL_START).map(tidy).filter(Boolean) : [row];
const titleCase = (text: string) => tidy(text).toLowerCase().replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase());
const word = (label: string, words: string) => new RegExp(`(^|[^\\p{L}])(${words})([^\\p{L}]|$)`, 'u').test(label);
const noDot = (text: string) => text.replace(/[.;]$/, '');

function heading(text: string): string {
  const t = tidy(text.replace(/:\s*$/, ''));
  if (t !== t.toUpperCase()) return t;
  const lower = t.toLowerCase();
  return (lower.charAt(0).toUpperCase() + lower.slice(1)).replace(/\bo-ring/g, 'O-ring');
}

/** The company signature under a closing rule ("⸻", then name, activity and city) is not order data. */
function withoutFooter(lines: string[]): string[] {
  let rule = -1;
  lines.forEach((l, i) => { if (/^[⸻—–_=*-]{1,}$/.test(l.replace(/\s/g, ''))) rule = i; });
  if (rule < 0) return lines;
  const after = lines.slice(rule + 1).filter(Boolean);
  const signature = after.length <= 6 && after.every(l => !/[:\d]/.test(l) && !/^[•·*\-–]/.test(l) && l.length <= 80);
  return signature ? lines.slice(0, rule) : lines;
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

  const finish = () => {
    if (rodDia || rodLen) out.haste = [rodDia, rodLen].filter(Boolean).join(' x ');
    out.observacoes = obs.join('\n');
    return out;
  };

  // Reports with plain titles and blank lines between blocks ("Scope of Work", then one part per block of "Label: value" lines).
  const numberedTitle = (l: string) => { const m = l.match(/^\d{1,3}\s*[.)]\s*(\S.*)$/); return !!m && isSectionTitle(tidy(m[1])); };
  // "1. Scope of Work": the same report with numbers in front of its titles; a numbered list of parts alone is not one.
  const numberedHeading = (i: number): string | null => {
    if (!NUMBERED.test(lines[i]) || lines[i - 1]) return null;
    const t = tidy(lines[i].replace(NUMBERED, ''));
    return isPlainTitle(t, lines[i - 1]) ? t : null;
  };
  const partLabel = (l: string) => { const m = tidy(l.replace(/^[•·*\-–]\s*/, '')).match(PAIR); return !!m && (PART_NO_LABEL.test(tidy(m[1])) || QTY_LABEL.test(tidy(m[1]))); };
  const numberedKinds = new Set(lines.map((_, i) => numberedHeading(i)).filter(Boolean).map(t => sectionKind(t!.toUpperCase())));
  numberedKinds.delete('other');
  // A lone "3. Seal Kit – Hercules" over "Part Number: …" blocks is a title too.
  const numberedReport = !lines.some(numberedTitle) && ((numberedKinds.size >= 2 && Array.from(numberedKinds).some(k => k !== 'parts')) || (numberedKinds.has('parts') && lines.some(partLabel)));
  // "3. SEAL KIT" in capitals over parts written as "Part Number: …" / "Quantity: …" lines: the same block report, read the same way.
  let capsKind: SectionKind | null = null;
  const capsReport = lines.some(l => {
    if (numberedTitle(l)) capsKind = sectionKind(l.toUpperCase());
    return capsKind === 'parts' && partLabel(l);
  });
  const text = capsReport ? lines.map((l, i) => numberedTitle(l) && !lines[i - 1] ? tidy(l.replace(/^\d{1,3}\s*[.)]\s*/, '')) : l)
    : numberedReport ? lines.map((l, i) => numberedHeading(i) ?? l) : lines;
  const plainTitles = text.filter((l, i) => isPlainTitle(l, text[i - 1]) && sectionKind(l.toUpperCase()) !== 'other').length;
  if ((capsReport || !lines.some(numberedTitle)) && (plainTitles >= 2 || (plainTitles >= 1 && lines.some(partLabel)))) {
    let kind: SectionKind = 'specs';
    let started = false;
    let mach: { title: string; details: string[]; quantidade: number } | null = null;
    let partHeading = '', group = '';
    const closeMach = () => {
      if (mach) out.usinagem.push({ quantidade: mach.quantidade, nome: mach.details.length ? `${mach.title}: ${mach.details.join('; ')}` : mach.title, codigo: '' });
      mach = null;
    };
    // A part name left with nothing under it is still a part.
    const flushHeading = () => {
      if (partHeading) out.pecas.push({ quantidade: 1, peca: partHeading });
      partHeading = '';
    };
    const partBlock = (block: string[]) => {
      let lead = 0;
      let rows = block.map(row => {
        const m = row.match(LEADING_COUNT);
        if (!m) return row;
        if (PAIR.test(m[2])) { lead = parseInt(m[1], 10) || 1; return m[2]; }
        return ASSEMBLY.test(m[2]) && !/\d\p{L}|\p{L}-?\d{2}/u.test(m[2]) ? m[2] : row;
      });
      if (!PAIR.test(rows[0]) && !COUNTED.test(rows[0])) {
        flushHeading();
        partHeading = rows[0];
        group = '';
        rows = rows.slice(1);
        if (!rows.length) return;
      }
      rows = rows.flatMap(splitLabels);
      const pairs = rows.map(r => r.match(PAIR));
      // Under a part name, a line without a label ("Closest standard ID below 38 mm") is one more detail of that part.
      const counted = pairs.some(m => m && (QTY_LABEL.test(tidy(m[1])) || PART_NO_LABEL.test(tidy(m[1]))));
      const isItem = pairs.every(Boolean)
        ? pairs.some(m => QTY_LABEL.test(tidy(m![1])) || PRICE_LABEL.test(m![1]) || PART_NO_LABEL.test(tidy(m![1])) || CODE.test(noDot(tidy(m![2]))))
        : !!partHeading && counted && rows.every(r => !COUNTED.test(r));
      if (!isItem) {
        // Measures written under a heading ("Assembly No. 1" / "Spigot Outside Diameter: 226 mm") describe the parts that follow it.
        if (partHeading && pairs.every(Boolean)) { group = [partHeading, ...rows.map(noDot)].join(' – '); partHeading = ''; return; }
        if (partHeading) { out.ignoradas.push(partHeading); partHeading = ''; }
        for (const row of rows) {
          const counted = clean(row).match(COUNTED);
          if (counted) out.pecas.push({ quantidade: parseInt(counted[1], 10) || 1, peca: noDot(tidy(counted[2])) });
          else if (/\p{L}{2}/u.test(row)) out.ignoradas.push(clean(row));
        }
        return;
      }
      let name = '', code = '', quantidade = lead || 1;
      const attrs: string[] = [], prices: string[] = [];
      pairs.forEach((m, i) => {
        if (!m) { attrs.push(noDot(rows[i])); return; }
        const label = tidy(m[1]), value = noDot(tidy(m[2]));
        if (QTY_LABEL.test(label)) {
          const n = value.match(/^(\d{1,4})\b/);
          if (n) quantidade = parseInt(n[1], 10) || 1;
          if (!/^\d+$/.test(value)) attrs.push(`${label}: ${value}`);
        } else if (PRICE_LABEL.test(label) || MONEY.test(value)) prices.push(`${label}: ${value}`);
        else if (PART_NO_LABEL.test(label) && !code) {
          // "Part Number: VS60008X150 6” × 7” × 1-1/2”": the code is the first word, the rest describes the part.
          const [first, ...rest] = value.split(' ');
          if (rest.length && CODE.test(first) && !CODE.test(value)) { code = first; attrs.push(rest.join(' ')); }
          else code = value;
        }
        else if (i === 0 && CODE.test(value)) { name = label; code = value; }
        else attrs.push(`${label}: ${value}`);
      });
      if (name) { if (partHeading) group = partHeading; }
      else name = partHeading;
      partHeading = '';
      const peca = [code, name, ...attrs, group].filter(Boolean).join(' – ');
      // "Total Seal Kit: 6 pieces" names no part: it is kept as a remark instead of being dropped.
      if (!code && !name) { out.ignoradas.push(...rows.map(clean).filter(r => /\p{L}{2}/u.test(r))); return; }
      out.pecas.push({ quantidade, peca });
      if (prices.length) out.precos.push(`${code.replace(/\s*\(.*\)$/, '') || name} – ${prices.join(' – ')}`);
    };
    const block = (rows: string[]) => {
      if (kind === 'parts') return partBlock(rows);
      for (const row of kind === 'machining' ? rows.flatMap(splitLabels) : rows) {
        if (!/\p{L}{2}/u.test(row)) continue;
        if (kind === 'prices') { out.precos.push(noDot(row)); continue; }
        const text = clean(row);
        if (!/\p{L}{2}/u.test(text)) continue;
        const pair = text.match(PAIR);
        if (kind === 'specs' && pair && spec(tidy(pair[1]), noDot(tidy(pair[2])))) continue;
        if (kind === 'machining' && mach) {
          const amount = pair && QTY_LABEL.test(tidy(pair[1])) ? pair[2].match(/^(\d{1,4})\b/) : null;
          if (amount) mach.quantidade = parseInt(amount[1], 10) || 1;
          else mach.details.push(noDot(text));
        } else if (kind === 'services') out.servicos.push({ quantidade: 1, nome: noDot(text), codigo: '' });
        else if (kind === 'notes') obs.push(text);
        else out.ignoradas.push(text);
      }
    };
    const blocks: string[][] = [];
    let current: string[] = [];
    for (const l of withoutFooter(text)) {
      if (l) current.push(tidy(l.replace(/^[•·*\-–]\s*/, '')));
      else if (current.length) { blocks.push(current); current = []; }
    }
    if (current.length) blocks.push(current);
    for (let b = 0; b < blocks.length; b++) {
      const rows = blocks[b];
      const next = isPlainTitle(rows[0], '') ? sectionKind(rows[0].toUpperCase()) : null;
      // A text that opens straight with a part ("Rod Wiper", then its "Part Number: …" lines) has no list title above it.
      if (!started && rows.length === 1 && (next === 'other' || next === 'parts') && !/LIST|KIT/.test(rows[0].toUpperCase()) && (blocks[b + 1] || []).some(partLabel)) {
        kind = 'parts';
        started = true;
        block(rows);
        continue;
      }
      // Inside a part list a line on its own is a part name, unless it opens another kind of section or another list.
      const partName = kind === 'parts' && started && (next === 'other' || (next === 'parts' && !/LIST|KIT/.test(rows[0].toUpperCase())));
      if (next && !partName) {
        if (next === 'other' && !started) out.ignoradas.push(rows[0]);
        else {
          closeMach();
          flushHeading();
          kind = next;
          started = true;
          partHeading = group = '';
          if (kind === 'machining') mach = { title: rows[0], details: [], quantidade: 1 };
          if (kind === 'other') out.ignoradas.push(rows[0]);
        }
        if (rows.length > 1) block(rows.slice(1));
        continue;
      }
      block(rows);
    }
    closeMach();
    flushHeading();
    return finish();
  }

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
      if (section.kind === 'prices') { if (text === raw) out.precos.push(noDot(text)); continue; }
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
    // "Rod Diameter: 6.000” (152.40 mm)": a labelled value keeps its inch and millimetre parts whole.
    const labelled = content.match(/^([^:]{2,40}):\s*(\S.*)$/);
    if (labelled && mode !== 'machining' && !word(labelled[2].toLowerCase(), Object.keys(DIM_WORDS).join('|')) && spec(tidy(labelled[1]), noDot(tidy(labelled[2])))) {
      mode = mode === 'obs' ? 'obs' : null;
      continue;
    }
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
  return finish();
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
