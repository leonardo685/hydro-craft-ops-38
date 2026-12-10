import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EnviarPecasFornecedoresModal } from './EnviarPecasFornecedoresModal';
const mocks=vi.hoisted(()=>({calls:[] as any[],invoke:vi.fn()}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company'}})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:mocks.invoke},from:(table:string)=>{const chain:any={};for(const method of ['select','eq','order','limit','range'])chain[method]=(...args:any[])=>{mocks.calls.push({table,method,args});return chain;};chain.then=(resolve:any)=>Promise.resolve({error:null,data:table==='itens_orcamento'?[{id:'part1',descricao:'Seal kit',codigo:'ABC',quantidade:2},{id:'part2',descricao:'Rod',quantidade:1}]:[{id:'supplier1',nome:'Vendor One',email:'sales@vendor.com',emails_adicionais:['orders@vendor.com']},{id:'supplier2',nome:'Vendor Two',email:'two@vendor.com'},{id:'supplier3',nome:'No Contact'}]}).then(resolve);return chain;}}}));
function show(){return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><EnviarPecasFornecedoresModal quote={{id:'quote1',numero:'0069/26'}} language="en" onClose={vi.fn()}/></MemoryRouter></QueryClientProvider>);}
describe('supplier parts selection',()=>{
  beforeEach(()=>{mocks.calls=[];mocks.invoke.mockReset();});
  it('starts unchecked and requires a chosen supplier email, sending only selected IDs',async()=>{
    mocks.invoke.mockResolvedValue({data:{results:[{fornecedorId:'supplier1',email:'orders@vendor.com',sent:true}]},error:null});show();
    const part=await screen.findByRole('checkbox',{name:'Select part Seal kit'});expect(part).not.toBeChecked();
    expect(screen.getByRole('button',{name:/^Send parts$/})).toBeDisabled();
    fireEvent.click(part);fireEvent.click(screen.getByRole('checkbox',{name:'Select supplier Vendor One'}));
    expect(screen.getByRole('button',{name:/^Send parts$/})).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox',{name:'Email recipient'}),{target:{value:'orders@vendor.com'}});
    fireEvent.click(screen.getByRole('button',{name:/^Send parts$/}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('enviar-pecas-fornecedores',{body:{empresaId:'company',orcamentoId:'quote1',itemIds:['part1'],recipients:[{fornecedorId:'supplier1',email:'orders@vendor.com'}],mensagem:''}}));
    expect(mocks.calls.filter(c=>c.method==='eq'&&c.args[0]==='empresa_id')).toHaveLength(2);
    expect(mocks.calls).toContainEqual({table:'itens_orcamento',method:'eq',args:['orcamento_id','quote1']});
  });
  it('disables suppliers without email and retries only failed suppliers',async()=>{
    mocks.invoke.mockResolvedValue({data:{results:[{fornecedorId:'supplier1',email:'sales@vendor.com',sent:true},{fornecedorId:'supplier2',email:'two@vendor.com',sent:false}]},error:null});show();
    fireEvent.click(await screen.findByRole('checkbox',{name:'Select part Seal kit'}));
    expect(screen.getByRole('checkbox',{name:'Select supplier No Contact'})).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox',{name:'Select supplier Vendor One'}));fireEvent.change(screen.getByRole('combobox',{name:'Email recipient'}),{target:{value:'sales@vendor.com'}});
    fireEvent.click(screen.getByRole('checkbox',{name:'Select supplier Vendor Two'}));fireEvent.click(screen.getByRole('button',{name:/^Send parts$/}));
    await screen.findByText('Sent', {exact:true});
    await waitFor(()=>expect(screen.getByRole('button',{name:/^Send parts$/})).toBeEnabled());
    fireEvent.click(screen.getByRole('button',{name:/^Send parts$/}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledTimes(2));expect(mocks.invoke.mock.calls[1][1].body.recipients).toEqual([{fornecedorId:'supplier2',email:'two@vendor.com'}]);
  });
});
