import { assert } from 'jsr:@std/assert@1';
import { corsHeaders } from './cors.ts';

Deno.test('public QR client can send its order security header', () => {
  const allowed = corsHeaders['Access-Control-Allow-Headers'].split(',').map((header) => header.trim());
  assert(allowed.includes('x-ordem-numero'));
});
