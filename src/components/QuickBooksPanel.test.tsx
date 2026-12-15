import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
import {QuickBooksPanel} from './QuickBooksPanel';
const mock=vi.hoisted(()=>({company:'Mec Hydro Hydraulics',status:{} as any,invoke:vi.fn(),success:vi.fn(),error:vi.fn()}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company',nome:mock.company}})}));
vi.mock('sonner',()=>({toast:{success:mock.success,error:mock.error}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:mock.invoke}}}));
const connection=(last:string|null,status='ativa')=>({nome_empresa:'MEC HYDRO LLC',status,sincronizar_desde:'2026-01-01',ultima_sincronizacao:last,ultimo_resumo:null});
const actions=()=>mock.invoke.mock.calls.map(c=>c[1].body.action);
const show=(path='/financeiro/dfc')=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[path]}><QuickBooksPanel/></MemoryRouter></QueryClientProvider>);
beforeEach(()=>{mock.company='Mec Hydro Hydraulics';mock.success.mockReset();mock.error.mockReset();mock.invoke.mockReset();
 mock.invoke.mockImplementation(async(_:string,{body}:any)=>body.action==='status'?{data:mock.status,error:null}:{data:{found:3,added:2,skipped:0},error:null});});
it('offers to connect and syncs nothing while QuickBooks is not connected',async()=>{
 mock.status={configured:true,connection:null};show();
 expect(await screen.findByRole('button',{name:'Connect QuickBooks'})).toBeInTheDocument();
 expect(actions()).toEqual(['status']);expect(mock.invoke.mock.calls[0][1].body.empresa_id).toBe('company');
});
it('brings new expenses once on opening when the last check is over an hour old',async()=>{
 mock.status={configured:true,connection:connection('2026-01-01T00:00:00Z')};show();
 await waitFor(()=>expect(mock.success).toHaveBeenCalledWith('2 new QuickBooks expenses are waiting for reconciliation'));
 expect(actions().filter(a=>a==='sync')).toHaveLength(1);
});
it('does not sync by itself right after a check, only on Sync now',async()=>{
 mock.status={configured:true,connection:connection(new Date().toISOString())};show();
 const button=await screen.findByRole('button',{name:'Sync now'});expect(actions()).not.toContain('sync');
 fireEvent.click(button);await waitFor(()=>expect(actions().filter(a=>a==='sync')).toHaveLength(1));
});
it('asks to reconnect instead of syncing when QuickBooks withdrew the authorization, and disconnects only after confirming',async()=>{
 mock.status={configured:true,connection:connection(null,'reconectar')};const first=show();
 expect(await screen.findByRole('button',{name:'Reconnect QuickBooks'})).toBeInTheDocument();expect(actions()).not.toContain('sync');first.unmount();
 mock.status={configured:true,connection:connection(new Date().toISOString())};show();
 fireEvent.click(await screen.findByRole('button',{name:'Disconnect'}));expect(actions()).not.toContain('disconnect');
 fireEvent.click(screen.getByRole('button',{name:'Confirm disconnect'}));await waitFor(()=>expect(actions()).toContain('disconnect'));
});
it('stays hidden and calls nothing for the Brazilian company',()=>{
 mock.company='Mec Hidro';const {container}=show();expect(container).toBeEmptyDOMElement();expect(mock.invoke).not.toHaveBeenCalled();
});
