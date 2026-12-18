import {render,screen,fireEvent} from '@testing-library/react';
import {describe,it,expect,vi} from 'vitest';
import {CustomerOrderList} from './CustomerOrderList';
vi.mock('@/lib/customer-report-pdf',()=>({downloadCustomerReport:vi.fn()}));
describe('portal order media',()=>{
 it('opens only the expanded job documents with secure links',()=>{
  const first={id:'a',numero_ordem:'',quote_numero:'0040/26',equipamento:'Cylinder',status:'em_producao',documents:[{id:'d1',name:'Cylinder drawing.pdf',type:'application/pdf',size:1024,url:'https://signed/drawing.pdf'}]};
  const second={...first,id:'b',quote_numero:'0041/26',documents:[{id:'d2',name:'Other drawing.pdf',type:'application/pdf',size:2048,url:'https://signed/other.pdf'}]};
  render(<CustomerOrderList orders={[first,second]} company={{nome:'MEC HYDRO'}} customerName="Optimus"/>);
  fireEvent.click(screen.getByRole('button',{name:'Quote 0040/26'}));
  expect(screen.getByRole('link',{name:'Open document Cylinder drawing.pdf'})).toHaveAttribute('href','https://signed/drawing.pdf');
  expect(screen.queryByRole('link',{name:'Open document Other drawing.pdf'})).not.toBeInTheDocument();
 });
 it('shows only the expanded order media, signature and delivery evidence',()=>{
  const first={id:'a',numero_ordem:'',quote_numero:'0040/26',equipamento:'Cylinder',status:'em_producao',media:[{kind:'photo' as const,url:'https://media/photo1',caption:'Before repair',source:'equipment'},{kind:'video' as const,url:'https://media/video1',caption:'Pressure test',source:'test'}],delivery:{photo_url:'https://media/delivery1',signature_url:'https://media/signature1',signed_at:'2026-12-10T18:00:00Z',delivered_at:null}};
  const second={...first,id:'b',quote_numero:'0041/26',media:[{kind:'photo' as const,url:'https://media/other',caption:'Other equipment',source:'equipment'}]};
  render(<CustomerOrderList orders={[first,second]} company={{nome:'MEC HYDRO'}} customerName="Optimus"/>);
  expect(screen.queryByRole('img',{name:'Customer signature'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Quote 0040/26'}));
  expect(screen.getByRole('img',{name:'Before repair'})).toHaveAttribute('src','https://media/photo1');
  expect(screen.getByLabelText('Pressure test')).toHaveAttribute('src','https://media/video1');
  expect(screen.getByRole('img',{name:'Customer signature'})).toHaveAttribute('src','https://media/signature1');
  expect(screen.getByRole('img',{name:'Delivery photo'})).toHaveAttribute('src','https://media/delivery1');
  expect(screen.queryByRole('img',{name:'Other equipment'})).not.toBeInTheDocument();
  expect(screen.getAllByText('In Progress')).toHaveLength(3); // signature is not proof of completed delivery
 });
 it('shows an unsigned delivery record without inventing a signature',()=>{
  render(<CustomerOrderList orders={[{id:'a',numero_ordem:'',quote_numero:'0040/26',equipamento:'Cylinder',status:'em_producao',media:[],delivery:{photo_url:null,signature_url:null,signed_at:null,delivered_at:null}}]} company={{nome:'MEC HYDRO'}} customerName="Optimus"/>);
  fireEvent.click(screen.getByRole('button',{name:'Quote 0040/26'}));expect(screen.getByText('No signature recorded yet.')).toBeInTheDocument();expect(screen.queryByRole('img',{name:'Customer signature'})).not.toBeInTheDocument();
 });
});
