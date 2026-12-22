import { describe, expect, it } from 'vitest';
import { EMPLOYEE_ACCESS, canSeePrices, normalizeAccess, resolvePermission, userOverrides } from './user-permissions';

const gestor = { recebimentos: true, analise: true, orcamentos: true, financeiro: true, cadastros: true };

describe('user permissions', () => {
  it('gives an employee receiving and orders only, without prices', () => {
    const check = (item: string) => resolvePermission({ role: 'operador', rolePermissions: gestor, overrides: EMPLOYEE_ACCESS, item });
    expect(check('recebimentos')).toBe(true);
    expect(check('analise')).toBe(true);
    expect(check('aprovados')).toBe(true);
    for (const item of ['orcamentos', 'compras', 'faturamento', 'cadastros', 'financeiro', 'financeiro_dfc']) expect(check(item)).toBe(false);
    expect(canSeePrices(EMPLOYEE_ACCESS)).toBe(false);
  });

  it('closes price screens for a user without prices even when the screen itself was allowed', () => {
    const overrides = { precos: false, orcamentos: true };
    expect(resolvePermission({ role: 'gestor', rolePermissions: gestor, overrides, item: 'orcamentos' })).toBe(false);
    expect(resolvePermission({ role: 'admin', rolePermissions: {}, overrides, item: 'financeiro' })).toBe(false);
    expect(normalizeAccess({ precos: false, orcamentos: true, recebimentos: true })).toMatchObject({ orcamentos: false, recebimentos: true, precos: false });
  });

  it('keeps the role rules for users without their own entries', () => {
    expect(resolvePermission({ role: 'gestor', rolePermissions: gestor, overrides: {}, item: 'orcamentos' })).toBe(true);
    expect(resolvePermission({ role: 'operador', rolePermissions: { recebimentos: true }, overrides: {}, item: 'orcamentos' })).toBe(false);
    expect(resolvePermission({ role: 'admin', rolePermissions: {}, overrides: {}, item: 'admin_permissions' })).toBe(true);
    expect(canSeePrices({})).toBe(true);
    expect(resolvePermission({ role: null, rolePermissions: gestor, overrides: {}, item: 'recebimentos' })).toBe(false);
  });

  it('never lets a user entry grant permission management', () => {
    expect(resolvePermission({ role: 'operador', rolePermissions: {}, overrides: { admin_permissions: true }, item: 'admin_permissions' })).toBe(false);
  });

  it('uses only the active company entries, and the strictest while the company is unknown', () => {
    const rows = [
      { empresa_id: 'us', menu_item: 'precos', can_access: false },
      { empresa_id: 'br', menu_item: 'precos', can_access: true },
    ];
    expect(canSeePrices(userOverrides(rows, 'br'))).toBe(true);
    expect(canSeePrices(userOverrides(rows, 'us'))).toBe(false);
    expect(canSeePrices(userOverrides(rows, null))).toBe(false);
  });
});
