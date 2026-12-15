import {expect,it} from 'vitest';
import {statementDuplicate,statementSuggestion} from './statement-review';
const row={id:'1',date:'2026-12-10',description:'HOME DEPOT 1234',amount:42.2,type:'saida' as const};
const entry={id:'l',tipo:'saida',descricao:'HOME DEPOT 9876',valor:42.2,data_realizada:null,data_esperada:'2026-12-10T12:00:00Z',categoria_id:'cat',fornecedor_cliente:'Home Depot'};
it('uses the exact amount within a day as duplicate and a nearby amount/date as possible',()=>{
 expect(statementDuplicate(row,[entry])).toBe('duplicate'); expect(statementDuplicate(row,[{...entry,valor:42.5,data_esperada:'2026-12-13T12:00:00Z'}])).toBe('possible');expect(statementDuplicate(row,[{...entry,tipo:'entrada'}])).toBe('new');
});
it('learns from a prior same-merchant transaction using only a category of this company',()=>{
 expect(statementSuggestion(row,[entry],new Set(['cat']),[])).toEqual({categoryId:'cat',contact:'Home Depot'});
 expect(statementSuggestion(row,[entry],new Set(),[]).categoryId).toBe('');
});
it('matches a saved contact without inventing one',()=>expect(statementSuggestion(row,[],new Set(),[{id:'c',nome:'Home Depot'}])).toEqual({categoryId:'',contact:'Home Depot'}));
