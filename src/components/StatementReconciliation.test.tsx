import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
import {StatementReconciliation} from './StatementReconciliation';
const mock=vi.hoisted(()=>({lines:[] as any[],updates:[] as any[],inserts:[] as any[],rpc:vi.fn(),invoke:vi.fn()}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company',nome:'Mec Hydro Hydraulics'}})}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:mock.rpc,functions:{invoke:mock.invoke},
  from:(table:string)=>{const c:any={};let update:any=null,insert:any=null,recorded=false;for(const m of ['select','eq','order','range'])c[m]=()=>c;c.update=(v:any)=>{update={table,v};return c;};c.insert=(v:any)=>{insert={table,v};mock.inserts.push(insert);return c;};c.in=(_:string,ids:string[])=>{mock.updates.push({...update,ids});recorded=true;return c;};c.single=()=>Promise.resolve({data:{id:'new-category',...insert.v},error:null});c.then=(resolve:any)=>{if(update&&!recorded)mock.updates.push(update);return Promise.resolve({data:update?null:table==='extrato_transacoes'?mock.lines:[],error:null}).then(resolve);};return c;}
}}));
const line=(id:string,origem:string,over:object={})=>({id,origem,conta_bancaria:'Wells Fargo Credit Card',data:'2026-11-03',descricao:id,valor:80,tipo:'saida',transferencia:false,categoria_id:null,fornecedor_cliente:null,status:'pendente',lancamento_id:null,categoria_origem:null,...over});
const cats=[{id:'fuel',codigo:'8',nome:'Fuel & Vehicle',classificacao:'saida' as const,tipo:'mae' as const}];
beforeEach(()=>{mock.updates=[];mock.inserts=[];mock.rpc.mockReset();mock.rpc.mockResolvedValue({data:1,error:null});});
const show=()=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><StatementReconciliation categorias={cats} onReconciled={()=>{}}/></MemoryRouter></QueryClientProvider>);
it('records a purchase found on a statement and in QuickBooks once, with the QuickBooks category and supplier',async()=>{
 mock.lines=[line('SHELL OIL 123','Nov.pdf'),line('Shell — fuel','QuickBooks',{data:'2026-11-04',categoria_id:'fuel',fornecedor_cliente:'Shell',categoria_origem:'Automobile:Fuel'}),line('Only in QuickBooks','QuickBooks',{valor:15,categoria_id:'fuel'})];
 show();
 expect(await screen.findByText('Already on a statement')).toBeInTheDocument();
 expect((screen.getByLabelText('Record SHELL OIL 123 as') as HTMLSelectElement).value).toBe('fuel');
 expect(screen.getByLabelText('Contact for SHELL OIL 123')).toHaveValue('Shell');
 fireEvent.click(screen.getByLabelText('Select all lines'));
 fireEvent.click(screen.getByRole('button',{name:'Reconcile 2 selected'}));
 await waitFor(()=>expect(mock.rpc).toHaveBeenCalledTimes(1));
 expect(mock.rpc.mock.calls[0][1].p_itens.map((i:any)=>i.id).sort()).toEqual(['Only in QuickBooks','SHELL OIL 123']);
 expect(mock.rpc.mock.calls[0][1].p_itens.find((i:any)=>i.id==='SHELL OIL 123')).toMatchObject({categoria_id:'fuel',fornecedor_cliente:'Shell'});
});
it('ignores only the QuickBooks copies with one click',async()=>{
 mock.lines=[line('SHELL OIL 123','Nov.pdf'),line('Shell — fuel','QuickBooks'),line('Only in QuickBooks','QuickBooks',{valor:15})];
 show();
 fireEvent.click(await screen.findByRole('button',{name:'Ignore 1 QuickBooks copies'}));
 await waitFor(()=>expect(mock.updates).toEqual([{table:'extrato_transacoes',v:{status:'ignorado'},ids:['Shell — fuel']}]));
});
it('asks AI only for lines without a category, saves just valid suggestions and records nothing',async()=>{
 mock.lines=[line('HOME DEPOT','Nov.pdf'),line('SHELL','Nov.pdf',{valor:20,categoria_id:'fuel'}),line('WF PAYMENT','Nov.pdf',{valor:30,transferencia:true}),line('UNKNOWN','Nov.pdf',{valor:40})];
 mock.invoke.mockReset();mock.invoke.mockResolvedValue({data:{suggestions:[{id:'HOME DEPOT',category_id:'fuel'},{id:'UNKNOWN',category_id:'not-a-category'},{id:'SHELL',category_id:'fuel'}]},error:null});
 show();
 fireEvent.click(await screen.findByRole('button',{name:'Suggest categories with AI (2)'}));
 await waitFor(()=>expect(mock.updates).toHaveLength(1));
 expect(mock.invoke.mock.calls[0][1].body.rows.map((r:any)=>r.id)).toEqual(['HOME DEPOT','UNKNOWN']);
 expect(mock.updates[0]).toMatchObject({table:'extrato_transacoes',v:{categoria_id:'fuel'},ids:['HOME DEPOT']});
 expect(mock.rpc).not.toHaveBeenCalled();
});
it('creates a main expense category, selects it and leaves approval separate',async()=>{
 mock.lines=[line('EQUIPMENT RENTAL','QuickBooks')];show();
 fireEvent.click(await screen.findByRole('button',{name:'Create category for EQUIPMENT RENTAL'}));
 fireEvent.change(screen.getByLabelText('Category name'),{target:{value:'Equipment Rental'}});
 fireEvent.click(screen.getByRole('button',{name:'Create category'}));
 await waitFor(()=>expect(mock.inserts).toHaveLength(1));
 expect(mock.inserts[0]).toMatchObject({table:'categorias_financeiras',v:{empresa_id:'company',codigo:'9',nome:'Equipment Rental',tipo:'mae',categoria_mae_id:null,classificacao:'saida'}});
 await waitFor(()=>expect((screen.getByLabelText('Record EQUIPMENT RENTAL as') as HTMLSelectElement).value).toBe('new-category'));
 expect(mock.updates).toContainEqual({table:'extrato_transacoes',v:{categoria_id:'new-category'}});
 expect(mock.rpc).not.toHaveBeenCalled();
});
it('creates a subcategory under the chosen parent with the next code',async()=>{
 mock.lines=[line('DIESEL','QuickBooks')];show();
 fireEvent.click(await screen.findByRole('button',{name:'Create category for DIESEL'}));
 fireEvent.change(screen.getByLabelText('Category name'),{target:{value:'Off-road Diesel'}});
 fireEvent.change(screen.getByLabelText('Parent category (optional)'),{target:{value:'fuel'}});
 fireEvent.click(screen.getByRole('button',{name:'Create category'}));
 await waitFor(()=>expect(mock.inserts).toHaveLength(1));
 expect(mock.inserts[0].v).toMatchObject({codigo:'8.1',nome:'Off-road Diesel',tipo:'filha',categoria_mae_id:'fuel',classificacao:'saida'});
 expect(mock.rpc).not.toHaveBeenCalled();
});
it('selects only the lines that already have a category, leaving uncategorized lines and transfers out',async()=>{
 mock.lines=[line('HOME DEPOT','Nov.pdf'),line('SHELL','Nov.pdf',{valor:20,categoria_id:'fuel'}),line('WF PAYMENT','Nov.pdf',{valor:30,transferencia:true,categoria_id:'fuel'}),line('CHEVRON','Nov.pdf',{valor:40,categoria_id:'fuel'})];
 show();
 fireEvent.click(await screen.findByRole('button',{name:'Select categorized (2)'}));
 expect(screen.getByRole('button',{name:'Reconcile 2 selected'})).toBeEnabled();
 expect(screen.getByRole('checkbox',{name:'Select SHELL'})).toBeChecked();
 expect(screen.getByRole('checkbox',{name:'Select CHEVRON'})).toBeChecked();
 expect(screen.getByRole('checkbox',{name:'Select HOME DEPOT'})).not.toBeChecked();
 expect(screen.getByRole('checkbox',{name:'Select WF PAYMENT'})).not.toBeChecked();
});
