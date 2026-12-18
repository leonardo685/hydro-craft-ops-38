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
