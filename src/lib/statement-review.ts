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
