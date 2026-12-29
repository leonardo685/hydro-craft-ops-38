import { assert, assertEquals } from 'jsr:@std/assert@1';
import { attachScope, orderScope, withoutPrices } from './scope.ts';

const order={id:'o',camisa:'9.000” (228.60 mm)',haste_comprimento:'6.000”',curso:'30.000”',pressao_trabalho:null,
  pecas_necessarias:[{peca:'SPR-9000 – Piston Segment Rings – Unit price: $53.75 – Width: 3/8”',quantidade:4},{peca:'',quantidade:1}],
  servicos_necessarios:[{nome:'Complete hydraulic cylinder reassembly',codigo:'',quantidade:1}],
  usinagem_necessaria:[{trabalho:'Bronze Guide Bushing Manufacturing',quantidade:1}],
  observacoes_tecnicas:'Test Pressure: 220 bar\nSuggested prices:\n- SPR-9000 – Unit price: $53.75\n- Total: $1,152.15 USD\nVerify grooves before assembly.'};

Deno.test('the dashboard shows the order measurements, seals, services, machining and notes',()=>{
  const scope=orderScope(order)!;
  assertEquals([scope.bore,scope.rod,scope.stroke],['9.000” (228.60 mm)','6.000”','30.000”']);
  assertEquals(scope.parts,[{name:'SPR-9000 – Piston Segment Rings – Width: 3/8”',qty:4}]);
  assertEquals(scope.services,[{name:'Complete hydraulic cylinder reassembly',qty:1}]);
  assertEquals(scope.machining,[{name:'Bronze Guide Bushing Manufacturing',qty:1}]);
});
Deno.test('customers never receive prices from the order',()=>{
  assertEquals(withoutPrices(order.observacoes_tecnicas),'Test Pressure: 220 bar\nVerify grooves before assembly.');
  assert(!JSON.stringify(orderScope(order)).includes('$'));
});
Deno.test('raw order columns are removed, and only MEC HYDRO dashboards get the scope',()=>{
  const [us,br]=attachScope([{company:{id:'u',nome:'Mec Hydro Hydraulics'},orders:[{...order}]},{company:{id:'b',nome:'Mec Hidro'},orders:[{...order}]}]);
  assert(us.orders[0].scope&&!('observacoes_tecnicas' in us.orders[0])&&!('pecas_necessarias' in us.orders[0]));
  assertEquals(br.orders[0],{id:'o'});
  assertEquals(orderScope({id:'x'}),null);
});
