import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { EMPLOYEE_ACCESS, PERMISSION_ITEMS, PRICE_PERMISSION, PRICE_SCREENS, normalizeAccess } from '@/lib/user-permissions';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  empresaId: string;
  user: { id: string; nome: string; email: string } | null;
  onSaved?: () => void;
}

/** The company owner sets what one user may open; saving replaces that user's permissions in one step. */
export function UserPermissionsDialog({ open, onOpenChange, empresaId, user, onSaved }: Props) {
  const [values, setValues] = useState<Record<string, boolean>>({});
  const [custom, setCustom] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !user || !empresaId) return;
    let current = true;
    setLoading(true);
    setLoadError(false);
    supabase.from('user_permissions').select('menu_item, can_access').eq('empresa_id', empresaId).eq('user_id', user.id)
      .then(({ data, error }) => {
        if (!current) return;
        setLoadError(Boolean(error));
        const saved = Object.fromEntries((data || []).map((row) => [row.menu_item, row.can_access]));
        setCustom(Object.keys(saved).length > 0);
        setValues(Object.keys(saved).length > 0 ? saved : { ...EMPLOYEE_ACCESS });
        setLoading(false);
      });
    return () => { current = false; };
  }, [open, user?.id, empresaId]);

  const prices = values[PRICE_PERMISSION] !== false;
  const set = (key: string, checked: boolean) => setValues((before) => ({ ...before, [key]: checked }));

  const save = async (permissions: Record<string, boolean> | null) => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.rpc('definir_permissoes_usuario', {
      p_empresa_id: empresaId, p_user_id: user.id, p_permissoes: permissions,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message || 'The permissions could not be saved');
      return;
    }
    toast.success(permissions ? 'Permissions saved' : 'This user now follows the rules of their role');
    onSaved?.();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Permissions — {user?.nome}</DialogTitle>
          <DialogDescription>
            {user?.email}. {custom ? 'This user has their own permissions.' : 'This user follows the rules of their role. The switches below start as employee access: receiving and orders, without prices.'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading permissions...</p>
        ) : loadError ? (
          <p className="text-sm text-destructive py-6 text-center">The permissions could not be loaded. Close and try again.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border p-3 bg-muted/30">
              <div>
                <Label htmlFor="perm-precos" className="font-medium">See prices and amounts</Label>
                <p className="text-xs text-muted-foreground">When off, every screen that shows money is closed for this user.</p>
              </div>
              <Switch id="perm-precos" checked={prices} onCheckedChange={(checked) => set(PRICE_PERMISSION, checked)} />
            </div>

            <div className="space-y-1">
              {PERMISSION_ITEMS.map((item) => {
                const locked = !prices && PRICE_SCREENS.has(item.key);
                return (
                  <div key={item.key} className="flex items-center justify-between gap-4 py-2 border-b last:border-b-0">
                    <div>
                      <Label htmlFor={`perm-${item.key}`}>{item.label}</Label>
                      <p className="text-xs text-muted-foreground">{locked ? 'Closed: this user cannot see prices' : item.hint}</p>
                    </div>
                    <Switch
                      id={`perm-${item.key}`}
                      disabled={locked}
                      checked={!locked && values[item.key] === true}
                      onCheckedChange={(checked) => set(item.key, checked)}
                    />
                  </div>
                );
              })}
            </div>

            <Button type="button" variant="outline" size="sm" onClick={() => setValues({ ...EMPLOYEE_ACCESS })}>
              Employee access: receiving and orders, no prices
            </Button>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          {custom && (
            <Button variant="ghost" disabled={saving || loading} onClick={() => save(null)}>
              Use role rules
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={saving || loading || loadError} onClick={() => save(normalizeAccess(values))}>
            {saving ? 'Saving...' : 'Save permissions'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
