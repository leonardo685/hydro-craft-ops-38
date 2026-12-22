import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInWithPassword = vi.fn();
const signOut = vi.fn();
const invoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signInWithPassword: (...a: unknown[]) => signInWithPassword(...a), signOut: () => signOut() }, functions: { invoke: (...a: unknown[]) => invoke(...a) } },
}));
import { emailAlreadyRegistered, joinWithExistingAccount } from './accept-invite';

describe('invitation for an email that already has an account', () => {
  beforeEach(() => { signInWithPassword.mockReset(); signOut.mockReset(); invoke.mockReset(); });

  it('joins the company with the account password and sends only the invitation code', async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    expect(await joinWithExistingAccount(' bruno@x.com ', 'secret1', ' code1234567890123 ')).toEqual({ ok: true });
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'bruno@x.com', password: 'secret1' });
    expect(invoke).toHaveBeenCalledWith('aceitar-convite', { body: { token: 'code1234567890123' } });
  });

  it('does not accept the invitation when the password is wrong', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    expect(await joinWithExistingAccount('bruno@x.com', 'bad', 'code1234567890123')).toEqual({ ok: false, reason: 'wrong-password' });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('signs out again when the invitation is refused', async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    invoke.mockResolvedValue({ data: { error: 'Este convite foi emitido para outro e-mail' }, error: null });
    expect(await joinWithExistingAccount('bruno@x.com', 'secret1', 'code1234567890123')).toEqual({ ok: false, reason: 'invite', message: 'Este convite foi emitido para outro e-mail' });
    expect(signOut).toHaveBeenCalled();
  });

  it('recognises both ways an existing email is reported', () => {
    expect(emailAlreadyRegistered({ message: 'User already registered' }, null)).toBe(true);
    expect(emailAlreadyRegistered(null, { identities: [] })).toBe(true);
    expect(emailAlreadyRegistered(null, { identities: [{}] })).toBe(false);
  });
});
