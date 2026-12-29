import { describe,it,expect } from 'vitest';
import { belongsToCustomer,customerOrderFiles,customerOrderStatus,type CustomerOrder } from './customer-orders';
const order:CustomerOrder={id:'o',empresa_id:'us',numero_ordem:'MH-044-26',equipamento:'Cylinder',status:'em_producao'};
it('resolves only available files included in this authorized order',()=>{
  const files=customerOrderFiles({...order,documents:[{id:'d',name:'Drawing.pdf',type:'application/pdf',size:10,url:'https://example.com/drawing'},{id:'unavailable',name:'Missing',type:'pdf',size:0,url:null}],media:[{kind:'photo',caption:'Rod',source:'test',url:'https://example.com/photo'}],delivery:{photo_url:null,signature_url:'https://example.com/signature',signed_at:null,delivered_at:null}});
  expect(files.map(f=>f.key)).toEqual(['document:d','media:0','signature']);
  expect(customerOrderFiles(order)).toEqual([]);
});
describe('customer status report',()=>{
  it('reports orders in progress',()=>expect(customerOrderStatus(order)).toBe('in_progress'));
  it('reports waiting approval',()=>expect(customerOrderStatus({...order,quote_status:'pendente'})).toBe('awaiting_approval'));
  it('reports delivered only with delivery evidence',()=>expect(customerOrderStatus({...order,data_documento_entrega:'2026-12-04'})).toBe('delivered'));
  it('reports waiting to ship for completed shipping orders',()=>expect(customerOrderStatus({...order,status:'finalizada',delivery_method:'shipping'})).toBe('waiting_shipping'));
  it('reports waiting to be picked up for completed pickup orders',()=>expect(customerOrderStatus({...order,status:'finalizada',delivery_method:'pickup'})).toBe('waiting_pickup'));
  it('does not mark early signatures as delivery',()=>expect(customerOrderStatus({...order,data_assinatura_entrega:'2026-12-04'})).toBe('in_progress'));
  it('does not treat finalized invoice as physical delivery',()=>expect(customerOrderStatus({...order,status:'finalizada',quote_status:'finalizado'})).toBe('waiting_delivery'));
});
describe('customer ownership',()=>{
  const customer={id:'c',nome:'CY Fair Tire',empresa_id:'us'};
  it('excludes other companies',()=>expect(belongsToCustomer({...order,empresa_id:'br',cliente_id:'c'},customer,[customer])).toBe(false));
  it('respects explicit ownership over name matches',()=>expect(belongsToCustomer({...order,cliente_id:'other',cliente_nome:customer.nome},customer,[customer])).toBe(false));
  it('includes receipt-linked orders',()=>expect(belongsToCustomer({...order,receipt_customer_id:'c'},customer,[customer])).toBe(true));
  it('rejects ambiguous legacy customer names',()=>expect(belongsToCustomer({...order,cliente_nome:customer.nome},customer,[customer,{...customer,id:'duplicate'}])).toBe(false));
});

import {includeStaffCustomerQuotes,customerCanApprove} from './customer-orders';
it('includes standalone and additional linked quotes once, without crossing customer or company ownership',()=>{
  const own={...order,data_entrada:'2026-12-01',cliente_id:'c',quote_id:'q1',quote_numero:'0040/26',work_order_id:'o',documents:[{id:'d',name:'Drawing.pdf',url:'https://example.com/d',type:'pdf',size:1}]};
  const quote={id:'q1',empresa_id:'us',cliente_id:'c',ordem_servico_id:'o',numero:'0040/26',numero_pedido:null,status:'pendente',created_at:'2026-12-01'};
  const result=includeStaffCustomerQuotes([own],[quote,{...quote,id:'standalone',numero:'0071/26',ordem_servico_id:null},{...quote,id:'second',numero:'0072/26'},{...quote,id:'foreign',empresa_id:'other'},{...quote,id:'other-customer',cliente_id:'other',ordem_servico_id:'o'}],[{id:'c',empresa_id:'us',nome:'Optimus Steel'}]);
  expect(result.map(o=>o.id)).toEqual(['o','standalone','second']);
  expect(result.find(o=>o.id==='standalone')).toMatchObject({work_order_id:null,quote_id:'standalone',quote_numero:'0071/26',documents:[]});
  expect(customerCanApprove(result.find(o=>o.id==='standalone')!)).toBe(true);
  expect(result.find(o=>o.id==='second')).toMatchObject({work_order_id:'o',documents:own.documents});
});

it('marks a quote delivered as soon as its invoice has a delivery date, with or without a work order',()=>{
  const customers=[{id:'c',empresa_id:'us',nome:'Optimus Steel'}];
  const quote={id:'q71',empresa_id:'us',cliente_id:'c',ordem_servico_id:null,numero:'0071/26',numero_pedido:null,status:'finalizado',created_at:'2026-12-01',data_entrega:'2026-12-19'};
  const own={id:'o',numero_ordem:'MH-010-26',equipamento:'Cylinder',status:'finalizada',empresa_id:'us',cliente_id:'c',quote_id:'q1',data_entrada:'2026-12-01'};
  const result=includeStaffCustomerQuotes([own],[quote,{...quote,id:'q1',numero:'0040/26'},{...quote,id:'q2',numero:'0072/26',ordem_servico_id:'o'},{...quote,id:'q3',numero:'0073/26',data_entrega:null}],customers);
  for(const id of ['q71','o','q2'])expect(customerOrderStatus(result.find(o=>o.id===id)!)).toBe('delivered');
  expect(result.find(o=>o.id==='q71')!.data_documento_entrega).toBe('2026-12-19T12:00:00');
  expect(customerOrderStatus(result.find(o=>o.id==='q3')!)).not.toBe('delivered');
});

import { customerScopeSections as scopeSections } from './customer-orders';
it('lists the order scope under titled sections and skips empty ones', () => {
  const sections = scopeSections({ id: 'o', numero_ordem: '', equipamento: 'Press', status: 'pendente', scope: { bore: '9.000”', rod: '', stroke: '30.000”', pressure: '', parts: [{ name: 'SPR-9000 – Piston Segment Rings', qty: 4 }], services: [], machining: [], notes: 'Verify grooves.\n\nTest at 220 bar.' } });
  expect(sections).toEqual([
    { title: 'Specifications', lines: ['Barrel: 9.000”', 'Stroke: 30.000”'] },
    { title: 'Seals and Parts', lines: ['4 x SPR-9000 – Piston Segment Rings'] },
    { title: 'Technical Notes', lines: ['Verify grooves.', 'Test at 220 bar.'] },
  ]);
  expect(scopeSections({ id: 'o', numero_ordem: '', equipamento: 'Press', status: 'pendente' })).toEqual([]);
});
