import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CustomerDashboardTools } from './CustomerDashboardTools';

const mocks=vi.hoisted(()=>({calls:[] as any[]}));
vi.mock('@/lib/customer-portal-link',async(original)=>({...(await original() as object),portalCall:vi.fn(async(body:any)=>{
  mocks.calls.push(body);
  if(body.action==='preview')return {data:{accounts:[{customer:{id:'c1',nome:'Optimus Steel'},company:{id:'e1',nome:'Mec Hydro Hydraulics'},orders:[{id:'o1',numero_ordem:'',quote_numero:'0069/26',equipamento:'Slag Pusher',status:'em_producao'}]}]}};
  return {data:{link:'https://fixzys.lovable.app/customer-portal/personal-token'}};
})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:()=>{const c:any={};for(const m of ['select','eq'])c[m]=()=>c;c.then=(resolve:any)=>Promise.resolve({data:[{email:'rafael@customer.com',ativo:true}],error:null}).then(resolve);return c;}}}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
const customer={id:'c1',nome:'Optimus Steel',email:'mario@customer.com',emails_adicionais:['susan@customer.com']};
beforeEach(()=>{mocks.calls=[];});
afterEach(cleanup);

it('sends the personal dashboard link only to the emails chosen, scoped to this customer and company',async()=>{
  render(<CustomerDashboardTools customer={customer} companyId="e1" english/>);
  fireEvent.click(screen.getByRole('button',{name:'Send Dashboard Link'}));
  await waitFor(()=>expect(screen.getByLabelText('Dashboard link')).toHaveValue('https://fixzys.lovable.app/customer-portal/personal-token'));
  fireEvent.click(screen.getByLabelText('susan@customer.com'));
  fireEvent.click(screen.getByRole('button',{name:'Send Link by Email'}));
  await waitFor(()=>expect(mocks.calls).toContainEqual(expect.objectContaining({action:'send',empresa_id:'e1',cliente_id:'c1',emails:['mario@customer.com','susan@customer.com']})));
});

it('opens the dashboard of this customer for staff',async()=>{
  render(<CustomerDashboardTools customer={customer} companyId="e1" english/>);
  fireEvent.click(screen.getByRole('button',{name:'View Dashboard'}));
  expect(await screen.findByRole('button',{name:'Quote 0069/26'})).toBeInTheDocument();
  expect(mocks.calls).toContainEqual({action:'preview',empresa_id:'e1',cliente_id:'c1'});
});

it('lets staff write a team comment from the dashboard preview without showing their email',async()=>{
  const onReply=vi.fn(async()=>({id:'m1',body:'Parts arrive Monday',author_email:'tech@mechydro.com',created_at:'2026-12-15T21:00:00Z',from_staff:true}));
  render(<CustomerDashboardTools customer={customer} companyId="e1" english onReply={onReply}/>);
  fireEvent.click(screen.getByRole('button',{name:'View Dashboard'}));
  fireEvent.click(await screen.findByRole('button',{name:'Quote 0069/26'}));
  fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'Parts arrive Monday'}});
  fireEvent.click(screen.getByRole('button',{name:'Send comment'}));
  expect(await screen.findByText('Parts arrive Monday')).toBeInTheDocument();
  expect(onReply).toHaveBeenCalledWith(expect.objectContaining({id:'o1'}),'Parts arrive Monday');
  expect(screen.getByText(/Mec Hydro Hydraulics/)).toBeInTheDocument();
  expect(screen.queryByText(/tech@mechydro\.com/)).toBeNull();
});
