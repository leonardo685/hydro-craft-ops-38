import type { StatementRow } from './us-statement';
export type SavedStatementEntry={id:string;tipo:string;descricao:string;valor:number;data_realizada:string|null;data_esperada:string;categoria_id:string|null;fornecedor_cliente:string|null};
export const statementMerchant=(text:string)=>text.toLowerCase().replace(/\d+/g,' ').replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
export function statementDuplicate(row:StatementRow,entries:SavedStatementEntry[]): 'new'|'possible'|'duplicate'{
 let possible=false;
 for(const e of entries){
  if(e.tipo!==row.type)continue;
  const date=(e.data_realizada||e.data_esperada).slice(0,10);
  const days=Math.abs(Date.parse(date+'T12:00:00Z')-Date.parse(row.date+'T12:00:00Z'))/86400000;
  const diff=Math.abs(Number(e.valor)-row.amount);
  if(days<=1&&diff<0.01)return 'duplicate';
  if(days<=3&&diff<=0.5)possible=true;
 }
 return possible?'possible':'new';
}
export function statementSuggestion(row:StatementRow,history:SavedStatementEntry[],categoryIds:Set<string>,contacts:{id:string;nome:string}[]){
 const key=statementMerchant(row.description);
 const previous=key.length>=4?history.find(e=>e.tipo===row.type&&statementMerchant(e.descricao)===key&&e.categoria_id&&categoryIds.has(e.categoria_id)):undefined;
 const contact=contacts.find(c=>{const name=statementMerchant(c.nome);return name.length>=4&&key.includes(name);});
 return {categoryId:previous?.categoria_id||'',contact:previous?.fornecedor_cliente||contact?.nome||''};
}
/** One stored line per real bank row: the nth identical row of a day keeps its own key, so re-uploading a statement adds nothing. */
export function statementLines(rows:StatementRow[],account:string,origem:string,empresaId:string){
 const seen=new Map<string,number>();
 return rows.map(r=>{
  const base=r.bankId?`${account}|id|${r.bankId}`:`${account}|${r.date}|${r.type}|${r.amount.toFixed(2)}|${r.description.toLowerCase().replace(/\s+/g,' ').trim()}`;
  const n=seen.get(base)||0;seen.set(base,n+1);
  return {empresa_id:empresaId,conta_bancaria:account,origem,chave:r.bankId?base:`${base}|${n}`,data:r.date,descricao:r.description,valor:r.amount,tipo:r.type,transferencia:!!r.transfer};
 });
}
export type LedgerEntry={id:string;tipo:string;descricao:string;valor:number;data_realizada:string|null;data_esperada:string};
/** Entries a saved statement line may be matched to: same direction and exact amount, never one already matched; nearest date first. */
export function statementMatches(line:{tipo:string;valor:number;data:string},entries:LedgerEntry[],used:Set<string>){
 const at=(d:string)=>Date.parse(d.slice(0,10)+'T12:00:00Z');
 const gap=(e:LedgerEntry)=>Math.abs(at(e.data_realizada||e.data_esperada)-at(line.data));
 return entries.filter(e=>e.tipo===line.tipo&&Math.abs(Number(e.valor)-Number(line.valor))<0.01&&!used.has(e.id)).sort((a,b)=>gap(a)-gap(b));
}
