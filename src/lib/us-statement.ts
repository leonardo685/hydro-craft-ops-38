/** Strict US statement readers: never substitute today's date or silently reinterpret US dollars. */
export type StatementRow = { id: string; date: string; description: string; amount: number; type: 'entrada' | 'saida'; bankId?: string; transfer?: boolean };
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

/** Parses posted rows of Wells Fargo checking and card statements, preserving their printed columns. */
export function parseUsPdf(pages: PdfWord[][], year?: number): StatementResult {
  const allText = pages.flatMap(pdfLines).map(l=>l.map(w=>w.text).join(' ')).join('\n');
  const close = allText.match(/Statement Closing Date\s+(\d{2}\/\d{2}\/\d{2,4})/i);
  const named = allText.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+(20\d{2})/i);
  const closingDate = close ? usDate(close[1]) : null;
  const chosenYear = year || (closingDate ? +closingDate.slice(0,4) : named ? +named[2] : undefined);
  const closingMonth = closingDate ? +closingDate.slice(5,7) : null;
  const rows: StatementRow[] = []; let skipped = 0;
  let depositX:number|undefined, debitX:number|undefined, balanceX:number|undefined, descriptionX:number|undefined;
  let card = false;
  let group: PdfWord[] = [];
  const flush = () => {
    if (!group.length) return;
    const first=group[0]; const dateWords=group.filter(w=>/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(w.text.trim()));
    const dateText=(card && dateWords.length>1?dateWords[1]:first).text;
    const month=+dateText.split('/')[0];
    const date=usDate(dateText, chosenYear && closingMonth && month>closingMonth ? chosenYear-1 : chosenYear);
    if(!date || depositX===undefined && debitX===undefined){ skipped++;group=[];return; }
    const numericStart=Math.min(depositX??Infinity,debitX??Infinity)-25;
    const amounts=group.filter(w=>w.x>=numericStart&&/^[($+-]?\d[\d,]*\.\d{2}\)?$/.test(w.text.trim()));
    const candidates=amounts.filter(w=>balanceX===undefined || Math.abs(w.x-balanceX)>Math.min(depositX===undefined?Infinity:Math.abs(w.x-depositX),debitX===undefined?Infinity:Math.abs(w.x-debitX)));
    const description=group.filter(w=>w.x>=(descriptionX??first.x+30)-2 && w.x<numericStart).map(w=>w.text).join(' ').trim();
    if(candidates.length!==1 || !description){ skipped++;group=[];return; }
    const money=candidates[0], amount=usMoney(money.text);
    if(amount===null){skipped++;group=[];return;}
    const debit=debitX!==undefined&&(depositX===undefined||Math.abs(money.x-debitX)<Math.abs(money.x-depositX));
    const entry=row(date,description,debit?-Math.abs(amount):Math.abs(amount),`pdf-${rows.length}`);
    if(card && /ONLINE (?:ACH )?PAYMENT|PAYMENT.*THANK YOU/i.test(description) || !card && /Online Transfer.*(?:to|from)|Signify.*Cash Card/i.test(description))entry.transfer=true;
    rows.push(entry); group=[];
  };
  for(const page of pages){
    let active=false;
    for(const line of pdfLines(page)){
      const joined=line.map(w=>w.text).join(' '), first=line[0];
      const header=line.some(w=>/^Description$/i.test(w.text))&&line.some(w=>/^Credits?$/i.test(w.text));
      if(header){
        flush();active=true;
        descriptionX=line.find(w=>/^Description$/i.test(w.text))!.x;
        depositX=line.find(w=>/^Credits?$/i.test(w.text))?.x;
        debitX=line.find(w=>/^(?:Debits?|Charges)$/i.test(w.text))?.x;
        balanceX=line.find(w=>/^balance$/i.test(w.text))?.x;
        card=line.some(w=>/^Post$/i.test(w.text));
        continue;
      }
      if(/^Transaction Summary/i.test(joined)&&descriptionX!==undefined&&card){flush();active=true;continue;}
      if(!active)continue;
      if(/^(?:Totals|Total |The Ending Daily Balance|Fees Charged|Interest Charged|Continued on|TOTAL|Account transaction fees)/i.test(joined)){flush();active=false;continue;}
      const dated=first&&/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(first.text.trim());
      if(dated){flush();group=[...line];}
      else if(group.length && descriptionX!==undefined && line.some(w=>w.x>=descriptionX-2))group.push(...line);
    }
    flush();
  }
  if(!rows.length)throw new Error('This PDF layout could not be read safely. Export CSV or OFX, or send this PDF to adapt its layout. PDFs with short dates need a statement year.');
  // Reconcile the extracted rows against the statement's own activity summary whenever present.
  // An incomplete or wrongly classified table must never silently reach the import screen.
  const summary = (label: RegExp) => {
    const match=allText.match(label);
    return match ? Math.abs(usMoney(match[1]) ?? NaN) : null;
  };
  const deposits = card ? summary(/Credits\s*-?\s*\$?([\d,]+\.\d{2})/i) : summary(/Deposits\/Credits\s*\$?([\d,]+\.\d{2})/i);
  const payments = card ? summary(/Payments\s*-?\s*\$?([\d,]+\.\d{2})/i) : 0;
  const expenses = card ? summary(/Purchases & Other Charges\s*\+?\s*\$?([\d,]+\.\d{2})/i) : summary(/Withdrawals\/Debits\s*-?\s*\$?([\d,]+\.\d{2})/i);
  const fees=card?(summary(/Fees Charged\s*\+?\s*\$?([\d,]+\.\d{2})/i)??0):0;
  const interest=card?(summary(/Finance Charges\s*\+?\s*\$?([\d,]+\.\d{2})/i)??0):0;
  const total=(type: StatementRow['type'])=>Math.round(rows.filter(r=>r.type===type).reduce((s,r)=>s+r.amount,0)*100)/100;
  if(deposits!==null && Math.abs(total('entrada')-deposits-(payments??0))>0.01 || expenses!==null && Math.abs(total('saida')-expenses-fees-interest)>0.01) {
    throw new Error('The extracted transactions do not match the totals printed on this statement. Nothing was imported. Use CSV/OFX or send this PDF for review.');
  }
  const warnings=skipped?[`${skipped} dated rows could not be read safely. Compare with the original PDF.`]:[];
  if(rows.some(r=>r.transfer))warnings.push('Card payments / bank transfers are saved but flagged. Ignore them during reconciliation: recording both a card purchase and its payment as expenses would count it twice.');
  return {rows,skipped,warnings};
}
