import { supportsPortalDocuments, type PortalAccount } from './media.ts';

/** Raw order columns the report RPC returns; they never leave this function as they are. */
const RAW=['camisa','haste_comprimento','curso','pressao_trabalho','pecas_necessarias','servicos_necessarios','usinagem_necessaria','observacoes_tecnicas'];
const PRICE=/\$\s?\d|\d\s?(?:USD|BRL)\b|\bprices?\b|\bpre[çc]os?\b/i;
type Item={name:string;qty:number};
export type OrderScope={bore:string;rod:string;stroke:string;pressure:string;parts:Item[];services:Item[];machining:Item[];notes:string};

const txt=(value:unknown)=>typeof value==='string'?value.trim():'';
/** Customers never see prices: drops the "Suggested prices" list and any other line that carries one. */
export function withoutPrices(value:unknown):string{
  const kept:string[]=[];let list=false;
  for(const line of txt(value).split(/\r?\n/)){
    if(/^\s*(suggested prices|preços sugeridos)\b/i.test(line)){list=true;continue;}
    if(list&&/^\s*[-•*]\s/.test(line))continue;
    list=false;
    if(!PRICE.test(line))kept.push(line);
  }
  return kept.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
function items(value:unknown,keys:string[]):Item[]{
  if(!Array.isArray(value))return [];
  return value.map(entry=>{
    const row=entry&&typeof entry==='object'?entry as Record<string,unknown>:{};
    const raw=typeof entry==='string'?entry:keys.map(k=>txt(row[k])).find(Boolean)||'';
    const name=raw.split(/\s+[–—]\s+/).filter(part=>!PRICE.test(part)).join(' – ').trim();
    const qty=Number(row.quantidade);
    return {name,qty:Number.isFinite(qty)&&qty>0?qty:1};
  }).filter(item=>item.name);
}
export function orderScope(order:Record<string,unknown>):OrderScope|null{
  const scope:OrderScope={bore:txt(order.camisa),rod:txt(order.haste_comprimento),stroke:txt(order.curso),pressure:txt(order.pressao_trabalho),
    parts:items(order.pecas_necessarias,['peca','nome','descricao']),services:items(order.servicos_necessarios,['nome','servico','descricao']),
    machining:items(order.usinagem_necessaria,['nome','trabalho','descricao']),notes:withoutPrices(order.observacoes_tecnicas)};
  return scope.bore||scope.rod||scope.stroke||scope.pressure||scope.parts.length||scope.services.length||scope.machining.length||scope.notes?scope:null;
}
/** Replaces the raw order columns with a price-free scope, only for companies whose dashboard shows it. */
export function attachScope(accounts:PortalAccount[]){
  for(const account of accounts){
    const show=supportsPortalDocuments(account.company?.nome);
    for(const order of account.orders||[]){
      const scope=show?orderScope(order):null;
      for(const key of RAW)delete order[key];
      if(scope)order.scope=scope;
    }
  }
  return accounts;
}
