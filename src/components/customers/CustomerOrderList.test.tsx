import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {CustomerOrderList} from './CustomerOrderList';
import {downloadCustomerReport} from '@/lib/customer-report-pdf';
vi.mock('@/lib/customer-report-pdf',()=>({downloadCustomerReport:vi.fn().mockResolvedValue(undefined)}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('exports only orders matching the user search, retaining customer identity',async()=>{
 const orders=[{id:'a',numero_ordem:'MH-044-26',equipamento:'Cylinder',status:'em_producao'},{id:'b',numero_ordem:'MH-045-26',equipamento:'Pump',status:'finalizada'}];
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="CY Fair Tire" orders={orders} internal/>);
 fireEvent.change(screen.getByRole('textbox',{name:'Search orders'}),{target:{value:'MH-045-26'}});
 fireEvent.click(screen.getByRole('button',{name:'PDF Report'}));
 await waitFor(()=>expect(downloadCustomerReport).toHaveBeenCalledWith({nome:'MEC HYDRO'},'CY Fair Tire',[orders[1]],true));
});
it('permits only the selected legacy order to be confirmed for customer linking',async()=>{
 const link=vi.fn().mockResolvedValue(undefined);
 const order={id:'a',numero_ordem:'MH-044-26',equipamento:'Cylinder',status:'em_producao'};
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="CY Fair Tire" orders={[order]} internal onLinkCustomer={link}/>);
 fireEvent.click(screen.getByRole('button',{name:'MH-044-26'}));
 fireEvent.click(screen.getByRole('button',{name:'Confirm Customer Link'}));
 await waitFor(()=>expect(link).toHaveBeenCalledWith(order));
});
const pending={id:'p',numero_ordem:'MH-050-26',quote_numero:'0069/26',quote_status:'pendente',equipamento:'Slag Pusher',status:'em_andamento'};
it('shows customers the quote number and never the internal order number',()=>{
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="Optimus Steel" orders={[pending,{id:'n',numero_ordem:'MH-051-26',equipamento:'Pump',status:'em_andamento'}]}/>);
 expect(screen.getByRole('button',{name:'Quote 0069/26'})).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Quote not issued yet'})).toBeInTheDocument();
 expect(screen.queryByText(/MH-05/)).toBeNull();
});
it('lets a customer approve only a quote still awaiting approval, with an optional P.O.',async()=>{
 const approve=vi.fn().mockResolvedValue(undefined);
 const approved={...pending,id:'q',quote_numero:'0070/26',quote_status:'aprovado',status:'aprovada'};
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="Optimus Steel" orders={[pending,approved]} onApprove={approve}/>);
 expect(screen.queryByRole('button',{name:'Approve quote 0070/26'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Approve quote 0069/26'}));
 expect(approve).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('P.O. number (optional)'),{target:{value:'PO-77'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm approval'}));
 await waitFor(()=>expect(approve).toHaveBeenCalledWith(pending,'PO-77'));
});
it('sends a customer comment for the opened order and offers staff no comment box',async()=>{
 const comment=vi.fn().mockResolvedValue(undefined);
 const order={...pending,comments:[{id:'c1',body:'Can you ship Friday?',author_email:'mario@customer.com',created_at:'2026-12-15T15:00:00Z'}]};
 const view=render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="Optimus Steel" orders={[order]} onComment={comment}/>);
 fireEvent.click(screen.getByRole('button',{name:'Quote 0069/26'}));
 expect(screen.getByText('Can you ship Friday?')).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Add a comment'),{target:{value:'  Please call me.  '}});
 fireEvent.click(screen.getByRole('button',{name:'Send comment'}));
 await waitFor(()=>expect(comment).toHaveBeenCalledWith(order,'Please call me.'));
 view.unmount();
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="Optimus Steel" orders={[order]} internal/>);
 fireEvent.click(screen.getByRole('button',{name:'MH-050-26'}));
 expect(screen.getByText('Can you ship Friday?')).toBeInTheDocument();
 expect(screen.queryByLabelText('Add a comment')).toBeNull();
});
it('shows the order seals, services and notes when a customer opens a quote',()=>{
 const scope={bore:'9.000”',rod:'6.000”',stroke:'30.000”',pressure:'',parts:[{name:'SPR-9000 – Piston Segment Rings',qty:4}],services:[{name:'Complete hydraulic cylinder reassembly',qty:1}],machining:[],notes:'Verify grooves before assembly.'};
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="Non Ferrous Extrusion" orders={[{id:'s',numero_ordem:'',quote_numero:'0077/26',quote_status:'pendente',equipamento:'Press',status:'pendente',scope}]}/>);
 fireEvent.click(screen.getByRole('button',{name:'Quote 0077/26'}));
 expect(screen.getByText('Barrel: 9.000”')).toBeInTheDocument();
 expect(screen.getByText('4 x SPR-9000 – Piston Segment Rings')).toBeInTheDocument();
 expect(screen.getByText('Complete hydraulic cylinder reassembly')).toBeInTheDocument();
 expect(screen.getByText('Verify grooves before assembly.')).toBeInTheDocument();
});
