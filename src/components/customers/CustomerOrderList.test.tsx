import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {CustomerOrderList} from './CustomerOrderList';
import {downloadCustomerReport} from '@/lib/customer-report-pdf';
vi.mock('@/lib/customer-report-pdf',()=>({downloadCustomerReport:vi.fn().mockResolvedValue(undefined)}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('exports only orders matching the user search, retaining customer identity',async()=>{
 const orders=[{id:'a',numero_ordem:'MH-044-26',equipamento:'Cylinder',status:'em_producao'},{id:'b',numero_ordem:'MH-045-26',equipamento:'Pump',status:'finalizada'}];
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="CY Fair Tire" orders={orders}/>);
 fireEvent.change(screen.getByRole('textbox',{name:'Search orders'}),{target:{value:'MH-045-26'}});
 fireEvent.click(screen.getByRole('button',{name:'PDF Report'}));
 await waitFor(()=>expect(downloadCustomerReport).toHaveBeenCalledWith({nome:'MEC HYDRO'},'CY Fair Tire',[orders[1]],true));
});
it('permits only the selected legacy order to be confirmed for customer linking',async()=>{
 const link=vi.fn().mockResolvedValue(undefined);
 const order={id:'a',numero_ordem:'MH-044-26',equipamento:'Cylinder',status:'em_producao'};
 render(<CustomerOrderList company={{nome:'MEC HYDRO'}} customerName="CY Fair Tire" orders={[order]} onLinkCustomer={link}/>);
 fireEvent.click(screen.getByRole('button',{name:'MH-044-26'}));
 fireEvent.click(screen.getByRole('button',{name:'Confirm Customer Link'}));
 await waitFor(()=>expect(link).toHaveBeenCalledWith(order));
});
