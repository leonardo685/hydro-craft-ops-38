import {describe,expect,it} from 'vitest';
import {quickbooksPairs,quickbooksSyncDue} from './quickbooks';
import {supportsQuickBooks} from './company-features';
const line=(id:string,origem:string,data:string,over:object={})=>({id,origem,status:'pendente',tipo:'saida',valor:120.5,data,...over});
describe('QuickBooks expenses beside statement lines',()=>{
 it('pairs one QuickBooks expense with the nearest statement line of the same amount and marks the QuickBooks side as the copy',()=>{
  const {partner,copies}=quickbooksPairs([line('s1','Nov.pdf','2026-11-01'),line('s2','Nov.pdf','2026-11-05'),line('q1','QuickBooks','2026-11-04')]);
  expect(partner.get('q1')).toBe('s2');expect(partner.get('s2')).toBe('q1');expect(partner.has('s1')).toBe(false);expect([...copies]).toEqual(['q1']);
 });
 it('never pairs two QuickBooks expenses with the same statement line, another amount, direction or a date over 4 days away',()=>{
  const {partner,copies}=quickbooksPairs([line('s1','Nov.pdf','2026-11-01'),line('q1','QuickBooks','2026-11-01'),line('q2','QuickBooks','2026-11-02'),line('q3','QuickBooks','2026-11-01',{valor:120.49}),line('q4','QuickBooks','2026-11-01',{tipo:'entrada'}),line('s2','Nov.pdf','2026-11-20'),line('q5','QuickBooks','2026-11-15')]);
  expect([...partner.keys()].sort()).toEqual(['q1','s1']);expect([...copies]).toEqual(['q1']);
 });
 it('treats the statement line as the copy once the QuickBooks expense was the one reconciled',()=>{
  expect([...quickbooksPairs([line('s1','Nov.pdf','2026-11-01'),line('q1','QuickBooks','2026-11-01',{status:'conciliado'})]).copies]).toEqual(['s1']);
  expect([...quickbooksPairs([line('s1','Nov.pdf','2026-11-01'),line('q1','QuickBooks','2026-11-01',{status:'ignorado'})]).copies]).toEqual([]);
 });
 it('syncs on opening at most once an hour and only for MEC HYDRO',()=>{
  const now=Date.parse('2026-12-15T12:00:00Z');
  expect(quickbooksSyncDue(null,now)).toBe(true);expect(quickbooksSyncDue('2026-12-15T11:30:00Z',now)).toBe(false);expect(quickbooksSyncDue('2026-12-15T10:59:00Z',now)).toBe(true);
  expect(supportsQuickBooks('Mec Hydro Hydraulics')).toBe(true);expect(supportsQuickBooks('Mec Hidro')).toBe(false);
 });
});
