import { describe, expect, it, vi } from 'vitest';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
import { invokeDeliverySignature } from './delivery-signature-api';

describe('delivery signature API errors', () => {
  it('shows the specific invalid-link response instead of a generic function error', async () => {
    invoke.mockResolvedValue({ data: null, error: {
      message: 'Edge Function returned a non-2xx status code',
      context: { clone: () => ({ json: async () => ({ error: 'This signing link is invalid or expired.' }) }) },
    } });
    await expect(invokeDeliverySignature({ action: 'access' })).rejects.toThrow('This signing link is invalid or expired.');
  });
});
