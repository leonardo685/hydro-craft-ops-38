import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {USStatementImport} from './USStatementImport';
const mock=vi.hoisted(()=>({writes:[] as any[],filters:[] as any[],entries:[] as any[],invoke:vi.fn(),close:vi.fn(),complete:vi.fn()}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company',nome:'Mec Hydro Hydraulics'}})}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url',()=>({default:'worker'}));
vi.mock('pdfjs-dist',()=>({GlobalWorkerOptions:{workerSrc:''}}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{
 functions:{invoke:mock.invoke},
 from:()=>{const c:any={};let write=false;for(const m of ['select','gte','lte','order','range','limit','not'])c[m]=()=>c;c.eq=(...a:any[])=>{mock.filters.push(a);return c;};c.upsert=(payload:any,options:any)=>{mock.writes.push([payload,options]);write=true;return c;};c.then=(resolve:any)=>Promise.resolve({data:write?null:mock.entries,error:null}).then(resolve);return c;}
}}));
const props={open:true,onOpenChange:mock.close,onImportComplete:mock.complete,categorias:[{id:'parts',nome:'Materials & Parts',codigo:'5',classificacao:'saida'}],contasBancarias:[{id:'account',nome:'Wells Fargo'}],fornecedores:[{id:'vendor',nome:'Home Depot'}],clientes:[]};
async function read(){
 render(<USStatementImport {...props}/>);
 fireEvent.change(screen.getByLabelText('Bank account'),{target:{value:'Wells Fargo'}});
 const file=new File(['12/10/2026,-1234.56,*,,Home Depot\n'], 'bank.csv',{type:'text/csv'});
 Object.defineProperty(file,'text',{value:async()=> '12/10/2026,-1234.56,*,,Home Depot\n'});
 fireEvent.change(screen.getByLabelText('Statement file'),{target:{files:[file]}});
 fireEvent.click(screen.getByRole('button',{name:'Read statement'}));
 await screen.findByText('Home Depot');
}
beforeEach(()=>{mock.writes=[];mock.filters=[];mock.entries=[];mock.invoke.mockReset();mock.close.mockReset();mock.complete.mockReset();});
it('reads a US amount, date and expense; scopes checks to the company/account; never calls AI automatically',async()=>{
 await read();expect(screen.getByText('12/10/2026')).toBeInTheDocument();expect(screen.getByText('$1,234.56')).toBeInTheDocument();expect((screen.getByLabelText('Type for Home Depot') as HTMLSelectElement).value).toBe('saida');
 expect(mock.filters).toContainEqual(['empresa_id','company']);expect(mock.filters).toContainEqual(['conta_bancaria','Wells Fargo']);expect(mock.invoke).not.toHaveBeenCalled();expect(screen.getByLabelText('Contact for Home Depot')).toHaveValue('Home Depot');
});
it('saves the original amount and posted date for reconciliation exactly once, without touching the ledger',async()=>{
 await read();fireEvent.change(screen.getByLabelText('Category for Home Depot'),{target:{value:'parts'}});
 const save=screen.getByRole('button',{name:'Save 1 for reconciliation'});fireEvent.click(save);fireEvent.click(save);
 await waitFor(()=>expect(mock.writes).toHaveLength(1));expect(mock.writes[0]).toEqual([[{empresa_id:'company',conta_bancaria:'Wells Fargo',origem:'bank.csv',chave:'Wells Fargo|2026-12-10|saida|1234.56|home depot|0',data:'2026-12-10',descricao:'Home Depot',valor:1234.56,tipo:'saida',transferencia:false,categoria_id:'parts',fornecedor_cliente:'Home Depot'}],{onConflict:'empresa_id,chave',ignoreDuplicates:true}]);expect(mock.complete).toHaveBeenCalledOnce();
});
it('unchecks an already-recorded transaction instead of importing it again',async()=>{
 mock.entries=[{id:'existing',tipo:'saida',descricao:'Home Depot',valor:1234.56,data_realizada:'2026-12-10T12:00:00Z',data_esperada:'2026-12-10T12:00:00Z',categoria_id:'parts',fornecedor_cliente:'Home Depot'}];
 await read();expect(screen.getByText('Already recorded')).toBeInTheDocument();expect(screen.getByLabelText('Select Home Depot')).not.toBeChecked();expect(screen.getByRole('button',{name:'Save 0 for reconciliation'})).toBeDisabled();
});
it('AI suggestions only run when requested and cannot change the transaction amount',async()=>{
 mock.invoke.mockResolvedValue({data:{suggestions:[{id:'table-0',category_id:'parts'}]},error:null});
 await read();fireEvent.click(screen.getByRole('button',{name:'Suggest categories (AI)'}));
 await waitFor(()=>expect(mock.invoke).toHaveBeenCalledOnce());expect(mock.invoke).toHaveBeenCalledWith('statement-categories',{body:{empresa_id:'company',rows:[{id:'table-0',description:'Home Depot',type:'saida'}]}});
 await waitFor(()=>expect(screen.getByLabelText('Category for Home Depot')).toHaveValue('parts'));expect(screen.getByText('$1,234.56')).toBeInTheDocument();
});
