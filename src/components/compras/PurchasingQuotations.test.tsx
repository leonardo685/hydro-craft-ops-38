import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NovaCotacaoModal } from './NovaCotacaoModal';
import { CotacoesTab } from './CotacoesTab';
import { SendQuotationDialog } from './SendQuotationDialog';
const mocks=vi.hoisted(()=>({calls:[] as any[],rpc:vi.fn(),invoke:vi.fn(),fail:false}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company',nome:'Mec Hydro Hydraulics'}})}));
vi.mock('@/contexts/LanguageContext',()=>({useOptionalLanguage:()=>({language:'en'})}));
vi.mock('./CompararCotacaoModal',()=>({CompararCotacaoModal:()=>null}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:mocks.rpc,functions:{invoke:mocks.invoke},from:(table:string)=>{
 let deleting=false;let single=false;let selection='';
 const chain:any={};
 for(const method of ['select','eq','in','not','order','delete','single'])chain[method]=(...args:any[])=>{mocks.calls.push({table,method,args});if(method==='select')selection=args[0];if(method==='single')single=true;if(method==='delete')deleting=true;return chain;};
 chain.then=(resolve:any)=>Promise.resolve({error:deleting&&mocks.fail?new Error('Denied'):null,data:deleting?{id:'rfq'}:table==='fornecedores'?[
 {id:'s1',nome:'Seal Supply',email:'sales@example.com'},{id:'s2',nome:'Steel Supply',email:'steel@example.com'}
 ]:table==='cotacoes'?(single?{id:'rfq',numero:'RFQ-1',observacoes:'Existing note',prazo_resposta:'2026-12-30',cotacao_itens:[{id:'line',descricao:'Rod seal',quantidade:2,unidade:'un'}],cotacao_fornecedores:[{id:'invite',fornecedor_id:'s1',fornecedor_nome:'Seal Supply',fornecedor_email:'sales@example.com'}]}:[{id:'rfq',numero:'RFQ-1',status:'aberta',created_at:'2026-12-19',cotacao_itens:[{count:1}],cotacao_fornecedores:[]}]):[]}).then(resolve);
 return chain;
}}}));
beforeEach(()=>{mocks.calls=[];mocks.fail=false;mocks.rpc.mockReset().mockResolvedValue({data:'rfq',error:null});mocks.invoke.mockReset().mockResolvedValue({data:{results:[{supplierId:'invite',sent:true,recorded:true}]},error:null});});
describe('Purchasing quotation management',()=>{
 it('loads and edits existing item IDs without generating a new quotation',async()=>{
  render(<NovaCotacaoModal cotacaoId="rfq" open onOpenChange={vi.fn()}/>);
  const description=await screen.findByDisplayValue('Rod seal');
  fireEvent.change(description,{target:{value:'Rod seal kit'}});
  fireEvent.click(screen.getByRole('button',{name:'Save quotation'}));
  await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('salvar_cotacao_compra',expect.objectContaining({p_empresa_id:'company',p_id:'rfq',p_itens:[expect.objectContaining({id:'line',descricao:'Rod seal kit'})],p_fornecedores:['s1']})));
 });
 it('selects every supplier in a new quotation',async()=>{
  render(<NovaCotacaoModal open onOpenChange={vi.fn()}/>);
  await screen.findByText('Steel Supply');
  fireEvent.click(screen.getByRole('button',{name:'Select all suppliers / clear'}));
  expect(screen.getAllByRole('checkbox').every(c=>c.getAttribute('aria-checked')==='true')).toBe(true);
  fireEvent.click(screen.getByRole('button',{name:'Select all suppliers / clear'}));
  expect(screen.getAllByRole('checkbox').every(c=>c.getAttribute('aria-checked')==='false')).toBe(true);
 });
 it('requires confirmation and scopes deletion to the active company',async()=>{
  render(<CotacoesTab/>);
  fireEvent.click(await screen.findByRole('button',{name:'Delete'}));
  expect(mocks.calls.some(c=>c.method==='delete')).toBe(false);
  fireEvent.click(screen.getByRole('button',{name:'Delete quotation'}));
  await waitFor(()=>expect(mocks.calls).toContainEqual({table:'cotacoes',method:'eq',args:['empresa_id','company']}));
  expect(mocks.calls).toContainEqual({table:'cotacoes',method:'delete',args:[]});
 });
 it('keeps a quotation visible when deletion fails',async()=>{
  mocks.fail=true;
  render(<CotacoesTab/>);
  fireEvent.click(await screen.findByRole('button',{name:'Delete'}));
  fireEvent.click(screen.getByRole('button',{name:'Delete quotation'}));
  await waitFor(()=>expect(mocks.calls.some(c=>c.method==='delete')).toBe(true));
  expect(screen.getByText('RFQ-1')).toBeInTheDocument();
 });
 it('rejects zero quantity without saving',async()=>{
  render(<NovaCotacaoModal cotacaoId="rfq" open onOpenChange={vi.fn()}/>);
  await screen.findByDisplayValue('Rod seal');
  fireEvent.change(screen.getByRole('spinbutton'),{target:{value:'0'}});
  fireEvent.click(screen.getByRole('button',{name:'Save quotation'}));
  expect(mocks.rpc).not.toHaveBeenCalled();
 });
 it('previews descriptions and asks price and delivery time; sends only chosen saved recipients',async()=>{
  render(<SendQuotationDialog id="rfq" onClose={vi.fn()}/>);
  await screen.findByText('Rod seal — 2 un');
  expect(screen.getByText(/Please provide unit pricing, total price, availability and delivery time/)).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Send email'})).toBeDisabled();
  expect(mocks.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Select all suppliers / clear'}));
  fireEvent.click(screen.getByRole('button',{name:'Send email'}));
  await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('enviar-pecas-fornecedores',{body:{empresaId:'company',cotacaoId:'rfq',supplierIds:['invite']}}));
  await screen.findByText('Sent');
  expect(screen.getByRole('checkbox',{name:'Select supplier Seal Supply'})).not.toBeChecked();
 });
 it('keeps only failed supplier emails selected for retry',async()=>{
  mocks.invoke.mockResolvedValue({data:{results:[{supplierId:'invite',sent:false}]},error:null});
  render(<SendQuotationDialog id="rfq" onClose={vi.fn()}/>);
  fireEvent.click(await screen.findByRole('checkbox',{name:'Select supplier Seal Supply'}));
  fireEvent.click(screen.getByRole('button',{name:'Send email'}));
  await screen.findByText('Failed — selected for retry');
  expect(screen.getByRole('checkbox',{name:'Select supplier Seal Supply'})).toBeChecked();
 });
});
