import { assertEquals, assert } from 'jsr:@std/assert@1';
import { initialEmail, updateEmail, isUsCompany, statusLabel } from './content.ts';

const info = { numero: 'MH-044-26', cliente: 'Acme', equipamento: 'Hydraulic Cylinder', recebido: '2026-11-28T12:00:00Z', status: 'Received', link: 'https://x/ordem/MH-044-26' };

Deno.test('initial subject uses the work order number', () => {
  assertEquals(initialEmail(info, '').subject, 'Equipment Received – Service Follow Up | WO #MH-044-26');
});
Deno.test('update subject uses equipment and work order', () => {
  assertEquals(updateEmail(info, 'x', info.recebido, false, '').subject, 'Service Update – Hydraulic Cylinder | WO #MH-044-26');
});
Deno.test('update text is escaped', () => {
  assert(!updateEmail(info, '<script>', info.recebido, false, '').html.includes('<script>'));
});
Deno.test('only MEC HYDRO (US) supports follow up', () => {
  assertEquals(isUsCompany('Mec Hydro Hydraulics'), true);
  assertEquals(isUsCompany('MEC HIDRO'), false);
});
Deno.test('unknown status falls back to Received', () => assertEquals(statusLabel('xyz'), 'Received'));
