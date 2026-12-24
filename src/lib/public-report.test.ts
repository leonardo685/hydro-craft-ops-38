import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
import { openPublicReport } from './follow-up';

describe('staff technical-report links', () => {
  beforeEach(() => { vi.restoreAllMocks(); mocks.invoke.mockReset(); });
  it('reserves a tab and adds company, order and access key for MEC HYDRO', async () => {
    const tab = { location: { href: '' }, opener: {}, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    mocks.invoke.mockImplementation(async () => {
      expect(window.open).toHaveBeenCalledWith('about:blank', '_blank');
      return { data: { key: 'signed-key' }, error: null };
    });
    await openPublicReport({ id: 'company-success', nome: 'MEC HYDRO' }, 'MH-044-26', 'order-id');
    const url = new URL(tab.location.href);
    expect(url.pathname).toBe('/laudo-publico/MH-044-26');
    expect(url.searchParams.get('e')).toBe('company-success');
    expect(url.searchParams.get('k')).toBe('signed-key');
    expect(url.searchParams.get('ordemId')).toBe('order-id');
    expect(tab.opener).toBeNull();
  });
  it('closes the blank tab instead of opening a locked US report when key retrieval fails', async () => {
    const tab = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    mocks.invoke.mockResolvedValue({ data: null, error: new Error('Denied') });
    await expect(openPublicReport({ id: 'company-failure', nome: 'MEC HYDRO' }, 'MH-044-26')).rejects.toThrow('Please retry');
    expect(tab.close).toHaveBeenCalledOnce();
    expect(tab.location.href).toBe('');
  });
  it('does not request a Follow Up key for Brazil', async () => {
    const tab = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    await openPublicReport({ id: 'brazil', nome: 'MEC HIDRO' }, 'MH-044-26', 'order-id');
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(new URL(tab.location.href).searchParams.has('k')).toBe(false);
  });
});