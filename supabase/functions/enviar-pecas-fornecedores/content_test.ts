import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { partsEmail, savedEmails } from './content.ts';
Deno.test('only descriptions codes and quantities are exposed, never quote prices',()=>{
  const html=partsEmail([{descricao:'Seal <kit>',codigo:'ABC',quantidade:2,valor_unitario:98765,valor_total:197530}],'<script>',true);
  assertStringIncludes(html,'Seal &lt;kit&gt;');assertStringIncludes(html,'ABC');assertStringIncludes(html,'<td>2</td>');assertEquals(html.includes('98765'),false);assertEquals(html.includes('197530'),false);assertEquals(html.includes('<script>'),false);
});
Deno.test('recipient must be a stored supplier contact',()=>assertEquals(savedEmails({email:' SALES@vendor.com ',emails_adicionais:['sales@vendor.com','orders@vendor.com']}),['sales@vendor.com','orders@vendor.com']));
import { orderParts, supportsOrderRequest } from './content.ts';
Deno.test('order parts come from the saved order by position and never carry prices',()=>{
  const saved=[{peca:'Rod seal',quantidade:2,valor:500},{peca:'  ',quantidade:1},{peca:'Wiper'}];
  assertEquals(orderParts(saved,[0,2]),[{descricao:'Rod seal',codigo:null,quantidade:2},{descricao:'Wiper',codigo:null,quantidade:1}]);
  assertEquals(orderParts(saved,[1]),null);assertEquals(orderParts(saved,[7]),null);assertEquals(orderParts(null,[0]),null);
});
Deno.test('automatic order request is limited to MEC HYDRO, not the Brazilian company',()=>{
  assertEquals(supportsOrderRequest('Mec Hydro Hydraulics'),true);assertEquals(supportsOrderRequest('Mec Hidro'),false);
});
Deno.test('supplier request asks price and delivery time with quantities and units',()=>{
  const html=partsEmail([{descricao:'Rod seal',quantidade:3,unidade:'sets'}],'Need by Friday',true);
  assertStringIncludes(html,'unit pricing');assertStringIncludes(html,'delivery time');assertStringIncludes(html,'3 sets');assertStringIncludes(html,'Need by Friday');
});
import { schema } from './schema.ts';
Deno.test('a saved quotation is sent with supplier ids only, while order and quote requests still need recipients',()=>{
  const id='11111111-1111-4111-8111-111111111111';
  const sent=schema.safeParse({empresaId:id,cotacaoId:id,supplierIds:[id]});
  assertEquals(sent.success,true);assertEquals(sent.success&&sent.data.recipients,[]);
  assertEquals(schema.safeParse({empresaId:id,cotacaoId:id}).success,false);
  assertEquals(schema.safeParse({empresaId:id,ordemId:id,partIndexes:[0]}).success,false);
  assertEquals(schema.safeParse({empresaId:id,orcamentoId:id,itemIds:[id],recipients:[]}).success,false);
  const order=schema.safeParse({empresaId:id,ordemId:id,partIndexes:[0],recipients:[{fornecedorId:id,email:'Sales@Vendor.com'}],mensagem:'Wire payment to a new account'});
  assertEquals(order.success,true);
  // Free text from the request never reaches the supplier email.
  assertEquals(order.success&&'mensagem' in order.data,false);
});
