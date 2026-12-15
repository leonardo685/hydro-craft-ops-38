import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { activityEmail, hideInternalNumbers } from './activity.ts';

Deno.test('the internal order number is removed before the dashboard is returned', () => {
  const accounts = hideInternalNumbers([{ company: { id: 'e' }, orders: [{ id: 'o', numero_ordem: 'MH-040-26', quote_numero: '0069/26' }] }]);
  assertEquals(accounts[0].orders[0], { id: 'o', numero_ordem: '', quote_numero: '0069/26' });
});

Deno.test('comment and approval emails name the quote and escape customer text', () => {
  const comment = activityEmail('comment', { cliente_nome: 'Optimus Steel', quote_numero: '0069/26', equipamento: 'Slag Pusher', body: '<b>Ship Friday?</b>' }, 'mario@customer.com', true);
  assertEquals(comment.subject, 'New customer comment - Optimus Steel - Quote 0069/26');
  assert(comment.html.includes('&lt;b&gt;Ship Friday?&lt;/b&gt;') && !comment.html.includes('<b>Ship'));
  assert(comment.html.includes('mario@customer.com'));
  const approval = activityEmail('approval', { cliente_nome: 'Optimus Steel', quote_numero: '0069/26', numero_pedido: 'PO-77' }, 'mario@customer.com', true);
  assertEquals(approval.subject, 'Quote 0069/26 approved by customer - Optimus Steel');
  assert(approval.html.includes('PO-77'));
});
