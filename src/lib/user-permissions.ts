/** Per-user access rules. A user's own entries for the active company override the rules of their role. */
export const PRICE_PERMISSION = 'precos';

export const PERMISSION_ITEMS = [
  { key: 'recebimentos', label: 'Receiving', hint: 'Register and view equipment entries' },
  { key: 'analise', label: 'Orders', hint: 'Open orders, add parts, services and technical information' },
  { key: 'aprovados', label: 'Approved orders', hint: 'Production, tests, photos and the service dashboard' },
  { key: 'orcamentos', label: 'Commercial (quotes and invoices)', hint: 'Shows prices' },
  { key: 'compras', label: 'Purchasing', hint: 'Shows prices' },
  { key: 'cadastros', label: 'Customers, suppliers and registrations', hint: 'Shows customer invoices and bank accounts' },
  { key: 'financeiro', label: 'Financial', hint: 'Shows prices' },
  { key: 'financeiro_dashboard', label: 'Financial dashboard', hint: 'Shows prices' },
  { key: 'financeiro_dre', label: 'Income statement', hint: 'Shows prices' },
  { key: 'financeiro_dfc', label: 'Cash flow', hint: 'Shows prices' },
  { key: 'financeiro_metas', label: 'Spending goals', hint: 'Shows prices' },
] as const;

/** Screens that always show money, so they stay closed for a user who may not see prices. */
export const PRICE_SCREENS: ReadonlySet<string> = new Set([
  'orcamentos', 'compras', 'faturamento', 'cadastros',
  'financeiro', 'financeiro_dashboard', 'financeiro_dre', 'financeiro_dfc', 'financeiro_metas',
]);

const ALL_KEYS = [...PERMISSION_ITEMS.map((item) => item.key), 'faturamento', PRICE_PERMISSION];

/** Employee access: receiving and orders only, never prices. */
export const EMPLOYEE_ACCESS: Record<string, boolean> = Object.fromEntries(
  ALL_KEYS.map((key) => [key, key === 'recebimentos' || key === 'analise' || key === 'aprovados']),
);

export interface UserPermissionRow { empresa_id: string; menu_item: string; can_access: boolean }

/** The user's own entries for the active company; while the company is unknown, a denial in any company holds. */
export function userOverrides(rows: UserPermissionRow[], empresaId: string | null): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const row of rows) {
    if (empresaId && row.empresa_id !== empresaId) continue;
    result[row.menu_item] = row.menu_item in result ? result[row.menu_item] && row.can_access : row.can_access;
  }
  return result;
}

export function canSeePrices(overrides: Record<string, boolean>): boolean {
  return overrides[PRICE_PERMISSION] !== false;
}

export function resolvePermission(input: {
  role: string | null;
  rolePermissions: Record<string, boolean>;
  overrides: Record<string, boolean>;
  item: string;
}): boolean {
  const { role, rolePermissions, overrides, item } = input;
  if (!role) return false;
  if (!canSeePrices(overrides) && PRICE_SCREENS.has(item)) return false;
  // Managing permissions is never granted per user.
  if (item !== 'admin_permissions' && item in overrides) return overrides[item];
  if (role === 'admin') return true;
  return rolePermissions[item] === true;
}

/** Switch values to store: a user without prices never keeps a price screen open. */
export function normalizeAccess(values: Record<string, boolean>): Record<string, boolean> {
  const prices = values[PRICE_PERMISSION] !== false;
  return Object.fromEntries(ALL_KEYS.map((key) => [
    key,
    key === PRICE_PERMISSION ? prices : values[key] === true && (prices || !PRICE_SCREENS.has(key)),
  ]));
}
