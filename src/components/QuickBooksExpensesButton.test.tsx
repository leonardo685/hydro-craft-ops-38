import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
import {QuickBooksExpensesButton} from './QuickBooksExpensesButton';
const mock=vi.hoisted(()=>({company:'Mec Hydro Hydraulics',rows:[] as any[],invoke:vi.fn(),rpc:vi.fn(),from:vi.fn()}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company',nome:mock.company}})}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
vi.mock('@/hooks/use-categorias-financeiras',()=>({useCategoriasFinanceiras:()=>({categorias:[{id:'fuel',codigo:'8',nome:'Fuel',classificacao:'saida'}]})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:mock.invoke},rpc:mock.rpc,from:mock.from}}));
const line=(id:string,origem:string,descricao:string)=>({id,conta_bancaria:'Wells Fargo',origem,data:'2026-12-01',descricao,valor:id==='q'?40:75,tipo:'saida',transferencia:false,categoria_id:'fuel',fornecedor_cliente:null,status:'pendente',lancamento_id:null,categoria_origem:null});
// Every query builder call returns the same thenable, so counts and lists resolve from the rows above.
const table=(name:string)=>{const q:any={};for(const m of ['select','eq','order','in','update'])q[m]=()=>q;
 q.range=async()=>({data:name==='extrato_transacoes'?mock.rows:[],error:null});
 q.then=(ok:any)=>ok({count:mock.rows.filter(r=>r.origem==='QuickBooks').length,data:null,error:null});return q;};
const show=()=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><QuickBooksExpensesButton onReconciled={()=>{}}/></MemoryRouter></QueryClientProvider>);
beforeEach(()=>{mock.company='Mec Hydro Hydraulics';mock.rows=[line('q','QuickBooks','SHELL OIL'),line('s','Nov_26.pdf','HOME DEPOT')];
 mock.from.mockReset();mock.from.mockImplementation(table);mock.rpc.mockReset();mock.rpc.mockResolvedValue({data:1,error:null});
 mock.invoke.mockReset();mock.invoke.mockResolvedValue({data:{configured:true,connection:{nome_empresa:'MEC HYDRO LLC',status:'ativa',sincronizar_desde:'2026-01-01',ultima_sincronizacao:new Date().toISOString(),ultimo_resumo:null}},error:null});});
it('shows how many QuickBooks expenses wait, and opens refresh and approval for those expenses only',async()=>{
 show();
 expect(await screen.findByLabelText('1 waiting for approval')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:/QuickBooks expenses/}));
 expect(await screen.findByRole('button',{name:'Sync now'})).toBeInTheDocument();
 expect(await screen.findByText('SHELL OIL')).toBeInTheDocument();expect(screen.queryByText('HOME DEPOT')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('checkbox',{name:'Select SHELL OIL'}));
 fireEvent.click(screen.getByRole('button',{name:'Approve 1 selected'}));
 await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('conciliar_extrato',{p_empresa_id:'company',p_itens:[{id:'q',lancamento_id:'',categoria_id:'fuel',fornecedor_cliente:''}]}));
});
it('offers to connect when QuickBooks is not linked yet',async()=>{
 mock.rows=[];mock.invoke.mockResolvedValue({data:{configured:true,connection:null},error:null});show();
 fireEvent.click(await screen.findByRole('button',{name:'QuickBooks expenses'}));
 expect(await screen.findByRole('button',{name:'Connect QuickBooks'})).toBeInTheDocument();
});
it('is not shown for the Brazilian company',()=>{
 mock.company='Mec Hidro';const {container}=show();expect(container).toBeEmptyDOMElement();expect(mock.from).not.toHaveBeenCalled();
});
