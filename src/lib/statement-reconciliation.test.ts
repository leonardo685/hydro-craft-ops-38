import {describe,expect,it} from 'vitest';
import {statementLines,statementMatches} from './statement-review';
import {supportsStatementReconciliation} from './company-features';
const row=(over:object={})=>({id:'x',date:'2026-11-23',description:'Mobile  Deposit',amount:1551.55,type:'entrada' as const,...over});
describe('saved statement lines',()=>{
 it('keeps two identical bank rows as two lines and gives a re-upload the same keys',()=>{
  const first=statementLines([row(),row()],'Wells Fargo','Nov_26.pdf','company');
  expect(first.map(l=>l.chave)).toEqual(['Wells Fargo|2026-11-23|entrada|1551.55|mobile deposit|0','Wells Fargo|2026-11-23|entrada|1551.55|mobile deposit|1']);
  expect(statementLines([row(),row()],'Wells Fargo','again.pdf','company').map(l=>l.chave)).toEqual(first.map(l=>l.chave));
  expect(first[0]).toMatchObject({empresa_id:'company',conta_bancaria:'Wells Fargo',data:'2026-11-23',valor:1551.55,tipo:'entrada',transferencia:false});
 });
 it('separates the same row on another account and flags card payments',()=>{
  const [card]=statementLines([row({transfer:true})],'Wells Fargo Credit Card','c.pdf','company');
  expect(card.chave).toContain('Wells Fargo Credit Card|');expect(card.transferencia).toBe(true);
 });
 it('offers only same-direction, exact-amount entries not matched before, nearest date first',()=>{
  const entries=[
   {id:'far',tipo:'entrada',descricao:'Invoice 0023-26',valor:1551.55,data_realizada:null,data_esperada:'2026-10-16T12:00:00Z'},
   {id:'near',tipo:'entrada',descricao:'Invoice 0028-26',valor:1551.55,data_realizada:null,data_esperada:'2026-11-21T12:00:00Z'},
   {id:'used',tipo:'entrada',descricao:'Invoice used',valor:1551.55,data_realizada:null,data_esperada:'2026-11-23T12:00:00Z'},
   {id:'amount',tipo:'entrada',descricao:'Other',valor:1551.5,data_realizada:null,data_esperada:'2026-11-23T12:00:00Z'},
   {id:'expense',tipo:'saida',descricao:'Expense',valor:1551.55,data_realizada:null,data_esperada:'2026-11-23T12:00:00Z'},
  ];
  expect(statementMatches({tipo:'entrada',valor:1551.55,data:'2026-11-23'},entries,new Set(['used'])).map(e=>e.id)).toEqual(['near','far']);
 });
 it('is available to MEC HYDRO only',()=>{expect(supportsStatementReconciliation('Mec Hydro Hydraulics')).toBe(true);expect(supportsStatementReconciliation('Mec Hidro')).toBe(false);});
});
