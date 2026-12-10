import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { partsEmail, savedEmails } from './content.ts';
Deno.test('only descriptions codes and quantities are exposed, never quote prices',()=>{
  const html=partsEmail([{descricao:'Seal <kit>',codigo:'ABC',quantidade:2,valor_unitario:98765,valor_total:197530}],'<script>',true);
  assertStringIncludes(html,'Seal &lt;kit&gt;');assertStringIncludes(html,'ABC');assertStringIncludes(html,'<td>2</td>');assertEquals(html.includes('98765'),false);assertEquals(html.includes('197530'),false);assertEquals(html.includes('<script>'),false);
});
Deno.test('recipient must be a stored supplier contact',()=>assertEquals(savedEmails({email:' SALES@vendor.com ',emails_adicionais:['sales@vendor.com','orders@vendor.com']}),['sales@vendor.com','orders@vendor.com']));
