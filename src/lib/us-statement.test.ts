import { describe, expect, it } from 'vitest';
import { parseOfx, parseUsPdf, parseUsTable, usDate, usMoney } from './us-statement';
describe('US statement values and dates', () => {
 it('reads US thousands, decimals, parentheses and negatives without changing the amount', () => {
   expect(usMoney('$1,234.56')).toBe(1234.56); expect(usMoney('(45.10)')).toBe(-45.1); expect(usMoney('-10.97')).toBe(-10.97);
   expect(usMoney('1.234,56')).toBeNull(); expect(usMoney('garbage')).toBeNull();
 });
 it('uses month/day and rejects invalid or missing dates instead of today', () => {
   expect(usDate('03/07/2026')).toBe('2026-03-07'); expect(usDate('12/15/26')).toBe('2026-12-15');
   expect(usDate('02/30/2026')).toBeNull(); expect(usDate('12/15')).toBeNull(); expect(usDate('12/15',2025)).toBe('2025-12-15');
 });
});
describe('bank table and OFX imports', () => {
 it('keeps Wells Fargo headerless export’s first transaction and signed amounts', () => {
  const result=parseUsTable([['12/01/2026','-1,234.56','*','','Home Depot'],['12/02/2026','800.00','*','','ACH deposit']]);
  expect(result.rows.map(r=>[r.date,r.amount,r.type,r.description])).toEqual([['2026-12-01',1234.56,'saida','Home Depot'],['2026-12-02',800,'entrada','ACH deposit']]);
 });
 it('reads separate debit and credit columns while skipping balances/invalid dates', () => {
  const result=parseUsTable([['Date','Description','Debit','Credit','Balance'],['03/07/2026','Shell','42.20','','2,000.00'],['03/08/2026','Deposit','','100.00','2,100.00'],['bad','bad','50','','']]);
  expect(result.rows.map(r=>[r.amount,r.type])).toEqual([[42.2,'saida'],[100,'entrada']]); expect(result.skipped).toBe(1);
 });
 it('reads explicit credit/debit transaction types', () => {
  expect(parseUsTable([['Date','Description','Amount','Type'],['12/02/2026','Shell','42.20','DEBIT']]).rows[0].type).toBe('saida');
 });
 it('never guesses an unrecognized headerless format',()=>expect(()=>parseUsTable([['12/02/2026','Shell','42.20']])).toThrow());
 it('reads real OFX dates, signed amounts and bank ids, ignoring a repeated FITID', () => {
  const block='<STMTTRN><TRNTYPE>DEBIT\n<DTPOSTED>20261210120000[-6:CST]\n<TRNAMT>-1234.56\n<FITID>bank-123\n<NAME>Home Depot\n<MEMO>Tools &amp; parts\n</STMTTRN>';
  const result=parseOfx(block+block); expect(result.rows).toHaveLength(1); expect(result.rows[0]).toMatchObject({date:'2026-12-10',amount:1234.56,type:'saida',bankId:'bank-123',description:'Home Depot — Tools & parts'});
 });
});
describe('PDF table columns',()=>{
 const w=(text:string,x:number,y:number)=>({text,x,y});
 it('distinguishes deposits and withdrawals and never imports the balance',()=>{
  const r=parseUsPdf([[w('Description',80,700),w('Credits',350,700),w('Debits',440,700),w('balance',520,700),w('12/10',20,650),w('Shell',80,650),w('42.20',440,650),w('1,000.00',520,650),w('12/11',20,630),w('Deposit',80,630),w('800.00',350,630)]],2026);
  expect(r.rows.map(t=>[t.date,t.amount,t.type])).toEqual([['2026-12-10',42.2,'saida'],['2026-12-11',800,'entrada']]);
 });
 it('rejects PDFs without identifiable debit/credit columns',()=>expect(()=>parseUsPdf([[w('12/10/2026',20,650),w('Shell',80,650),w('42.20',440,650)]])).toThrow());
});


describe('Wells Fargo card and statement totals',()=>{
 const w=(text:string,x:number,y:number)=>({text,x,y});
 const header=[w('Trans',37,700),w('Post',70,700),w('Description',203,700),w('Credits',470,700),w('Charges',534,700)];
 it('reads posted date, resumes after the control-account total and excludes payment transfers from default selection',()=>{
   const r=parseUsPdf([[w('Statement Closing Date 01/25/26',20,760),...header,
     w('12/31',37,680),w('01/02',70,680),w('ONLINE PAYMENT THANK YOU',203,680),w('100.00',470,680),
     w('TOTAL 000000 $100.00-',20,660),w('Transaction Summary For Example',20,640),
     w('12/31',37,620),w('01/03',70,620),w('Tools Store',203,620),w('45.20',548,620)]]);
   expect(r.rows.map(r=>[r.date,r.amount,r.type,r.transfer||false])).toEqual([['2026-01-02',100,'entrada',true],['2026-01-03',45.2,'saida',false]]);
 });
 it('refuses a partial PDF when its transaction totals disagree with its printed summary',()=>{
   expect(()=>parseUsPdf([[w('Statement Closing Date 11/25/26',20,760),w('Purchases & Other Charges + $100.00',20,740),...header,
      w('11/01',37,680),w('11/02',70,680),w('Tools Store',203,680),w('45.20',548,680)]])).toThrow('do not match the totals');
 });
});
