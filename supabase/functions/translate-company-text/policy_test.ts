import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { preservesNumbers } from './policy.ts';
Deno.test('translation preserves quantities, dimensions, identifiers and monetary values', () => {
  assertEquals(preservesNumbers('MH-044-26: 2 cilindros, 25,4 mm, $10.976,00', 'MH-044-26: 2 cylinders, 25,4 mm, $10.976,00'), true);
  assertEquals(preservesNumbers('2 cilindros, 25 mm', '3 cylinders, 25 mm'), false);
  assertEquals(preservesNumbers('2 cilindros', 'cylinders'), false);
});
