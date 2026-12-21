import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const getSession = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession } } }));
import { fetchStoredFile } from './download-file';

describe('stored file downloads', () => {
  beforeEach(() => { vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co'); vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key'); getSession.mockReset(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it('sends the real signed-in session for a stored file', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'user-token' } } });
    const fetch = vi.fn().mockResolvedValue(new Response('file'));
    vi.stubGlobal('fetch', fetch);
    const result = await fetchStoredFile('https://project.supabase.co/storage/v1/object/public/documents/file.pdf', 'file.pdf');
    expect(await result.text()).toBe('file');
    expect(fetch).toHaveBeenCalledWith('https://project.supabase.co/functions/v1/download-file', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer user-token', apikey: 'public-key' }) }));
  });
  it('never uses the backend for an external destination', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('external file'));
    vi.stubGlobal('fetch', fetch);
    await fetchStoredFile('https://supplier.example/manual.pdf', 'manual.pdf');
    expect(fetch).toHaveBeenCalledWith('https://supplier.example/manual.pdf');
    expect(getSession).not.toHaveBeenCalled();
  });
  it('cannot download a stored file without signing in', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    await expect(fetchStoredFile('https://project.supabase.co/storage/v1/object/documents/file.pdf', 'file.pdf')).rejects.toThrow('Sign in');
    expect(fetch).not.toHaveBeenCalled();
  });
});
