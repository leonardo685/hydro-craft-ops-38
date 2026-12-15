/** Strict US statement readers: never substitute today's date or silently reinterpret US dollars. */
export type StatementRow = { id: string; date: string; description: string; amount: number; type: 'entrada' | 'saida'; bankId?: string };
export type StatementResult = { rows: StatementRow[]; skipped: number; warnings: string[] };

export function usMoney(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const text = raw.replace(/\$/g, '').replace(/\s/g, '');
  const negative = /^\(.*\)$/.test(text) || text.startsWith('-');
  const clean = text.replace(/[()]/g, '').replace(/^-/, '').replace(/\+$/, '').replace(/^\+/, '');
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(clean)) return null;
  const number = Number(clean.replace(/,/g, ''));
  return Number.isFinite(number) ? (negative ? -number : number) : null;
}

export function usDate(value: unknown, year?: number): string | null {
  const text = String(value ?? '').trim();
  let y: number, m: number, d: number;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  const compact = text.match(/^(\d{4})(\d{2})(\d{2})(?:\d{6}.*)?$/);
  const us = text.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/);
  if (iso || compact) { const match = iso || compact; y = +match![1]; m = +match![2]; d = +match![3]; }
  else if (us) { m = +us[1]; d = +us[2]; y = us[3] ? (+us[3] < 100 ? +us[3] + 2000 : +us[3]) : year!; }
  else return null;
  if (!y || y < 1900 || y > 2100) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() + 1 !== m || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const normalize = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z]/g, '');
const isDate = (v: unknown) => !!usDate(v);
const row = (date: string, description: string, amount: number, id: string, bankId?: string): StatementRow => ({ id, date, description: description.trim(), amount: Math.abs(amount), type: amount < 0 ? 'saida' : 'entrada', bankId });

/** Handles column-header CSV/XLSX and Wells Fargo's headerless Date,Amount,*,*,Description export. */
export function parseUsTable(table: unknown[][]): StatementResult {
  const clean = table.filter(r => r.some(c => String(c ?? '').trim()));
  const headerIndex = clean.findIndex(r => r.some(c => ['date','transactiondate','posteddate','postingdate'].includes(normalize(c))));
  let dateCol = 0, descriptionCol = 4, amountCol = 1, debitCol = -1, creditCol = -1, typeCol = -1, start = 0;
  if (headerIndex >= 0) {
    const headers = clean[headerIndex].map(normalize);
    const find = (names: string[]) => headers.findIndex(h => names.includes(h));
    dateCol = find(['date','transactiondate','posteddate','postingdate']);
    descriptionCol = find(['description','transactiondescription','details','memo','name','payee','originaldescription']);
    amountCol = find(['amount','transactionamount']);
    debitCol = find(['debit','debits','withdrawal','withdrawals','withdrawalsdebits','debitamount']);
    creditCol = find(['credit','credits','deposit','deposits','depositscredits','creditamount']);
    typeCol = find(['type','transactiontype','debitcredit']);
    start = headerIndex + 1;
    if (descriptionCol < 0 || (amountCol < 0 && debitCol < 0 && creditCol < 0)) throw new Error('The columns could not be recognized. Export Date, Description and Amount (or separate Debit/Credit columns).');
  } else if (!clean.length || !isDate(clean[0][0]) || usMoney(clean[0][1]) === null || clean[0].length < 5) {
    throw new Error('No supported column headers found. Use the bank’s CSV export with Date, Description and Amount columns.');
  }
  const rows: StatementRow[] = []; let skipped = 0;
  for (let i = start; i < clean.length; i++) {
    const cells = clean[i];
    const date = usDate(cells[dateCol]);
    if (!date) { skipped++; continue; }
    const description = String(cells[descriptionCol] ?? '').trim();
    let amount: number | null;
    if (debitCol >= 0 || creditCol >= 0) {
      const debit = usMoney(cells[debitCol]), credit = usMoney(cells[creditCol]);
      if (debit && credit) { skipped++; continue; }
      amount = debit ? -Math.abs(debit) : credit ? Math.abs(credit) : null;
    } else {
      amount = usMoney(cells[amountCol]);
      const type = normalize(cells[typeCol]);
      if (amount !== null && ['debit','withdrawal','check','expense','dbit'].includes(type)) amount = -Math.abs(amount);
      else if (amount !== null && ['credit','deposit','income','crdt'].includes(type)) amount = Math.abs(amount);
    }
    if (!description || amount === null || amount === 0) { skipped++; continue; }
    rows.push(row(date, description, amount, `table-${i}`));
  }
  if (!rows.length) throw new Error('No valid transactions found. Dates must be MM/DD/YYYY and amounts must use US decimals (1,234.56).');
  return { rows, skipped, warnings: skipped ? [`${skipped} rows were not recognized. Review the original file before importing.`] : [] };
}

/** OFX/QFX/QBO carry signed amounts and real bank transaction ids; no layout guessing is necessary. */
export function parseOfx(text: string): StatementResult {
  const blocks = text.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
  const get = (block: string, tag: string) => (block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'))?.[1] || '').trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const rows: StatementRow[] = []; let skipped = 0;
  const seen = new Set<string>();
  for (const [i, block] of blocks.entries()) {
    const date = usDate(get(block, 'DTPOSTED')), amount = usMoney(get(block, 'TRNAMT'));
    const name = get(block, 'NAME'), memo = get(block, 'MEMO');
    const description = [name, memo && memo !== name ? memo : ''].filter(Boolean).join(' — ');
    const bankId = get(block, 'FITID');
    if (!date || amount === null || !description || amount === 0) { skipped++; continue; }
    if (bankId && seen.has(bankId)) { skipped++; continue; }
    if (bankId) seen.add(bankId);
    rows.push(row(date, description, amount, `ofx-${i}`, bankId || undefined));
  }
  if (!rows.length) throw new Error('No valid transactions found in the OFX/QFX/QBO file.');
  return { rows, skipped, warnings: skipped ? [`${skipped} invalid or repeated rows were skipped.`] : [] };
}

export type PdfWord = { text: string; x: number; y: number };
/** Keeps words in their printed row and column, unlike flattening the whole page into one sentence. */
export function pdfLines(words: PdfWord[]): PdfWord[][] {
  const sorted = [...words].filter(w => w.text.trim()).sort((a,b) => b.y - a.y || a.x - b.x);
  const lines: PdfWord[][] = [];
  for (const word of sorted) {
    const line = lines.find(l => Math.abs(l[0].y - word.y) < 3);
    if (line) line.push(word); else lines.push([word]);
  }
  return lines.map(l => l.sort((a,b) => a.x-b.x));
}

/** Only parses PDF tables with identifiable deposit/withdrawal columns. Ambiguous layouts must not silently become expenses. */
export function parseUsPdf(pages: PdfWord[][], year?: number): StatementResult {
  const all = pages.flatMap(pdfLines);
  const years = new Set(all.flatMap(line => line.flatMap(w => w.text.match(/\b20\d{2}\b/g) || [])).map(Number));
  const chosenYear = year || (years.size === 1 ? [...years][0] : undefined);
  let depositX: number | undefined, debitX: number | undefined, balanceX: number | undefined;
  const rows: StatementRow[] = []; let skipped = 0;
  for (const line of all) {
    const joined = line.map(w => w.text).join(' ');
    const first = line[0];
    const dated = !!first && /^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(first.text.trim());
    if (!dated) for (const w of line) {
      if (/deposit|credit|addition/i.test(w.text) && !/total|interest/i.test(joined)) depositX = w.x;
      if (/withdrawal|debit|subtraction/i.test(w.text) && !/total/i.test(joined)) debitX = w.x;
      if (/balance/i.test(w.text)) balanceX = w.x;
    }
    if (!dated) continue;
    const date = usDate(first.text, chosenYear);
    if (!date) { skipped++; continue; }
    const amounts = line.slice(1).filter(w => /^[($+-]?\d[\d,]*\.\d{2}\)?$/.test(w.text.trim()));
    if (!amounts.length || (depositX === undefined && debitX === undefined)) { skipped++; continue; }
    const candidates = amounts.filter(w => balanceX === undefined || Math.abs(w.x-balanceX) > Math.min(depositX === undefined ? Infinity : Math.abs(w.x-depositX), debitX === undefined ? Infinity : Math.abs(w.x-debitX)));
    if (candidates.length !== 1) { skipped++; continue; }
    const money = candidates[0];
    const isDebit = debitX !== undefined && (depositX === undefined || Math.abs(money.x-debitX) < Math.abs(money.x-depositX));
    const amount = usMoney(money.text);
    const description = line.slice(1).filter(w => !amounts.includes(w)).map(w => w.text).join(' ').trim();
    if (amount === null || !description) { skipped++; continue; }
    rows.push(row(date, description, isDebit ? -Math.abs(amount) : Math.abs(amount), `pdf-${rows.length}`));
  }
  if (!rows.length) throw new Error('This PDF layout could not be read safely. Export CSV or OFX from the bank (any date range), or send us this PDF to adapt its layout. PDFs with short dates also need a statement year.');
  return { rows, skipped, warnings: [...(skipped ? [`${skipped} dated rows could not be read safely. Compare with the original PDF.`] : []), 'PDF layouts vary by bank. Review all dates, amounts and expense/deposit types before importing.'] };
}
