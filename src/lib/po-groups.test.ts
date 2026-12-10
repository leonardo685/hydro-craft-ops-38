import { describe, expect, it } from 'vitest';
import { explicitPOGroupQuotes, planPOUpdate, poAttachmentCandidates } from './po-groups';

const current = { id: 'a', empresa_id: 'us', cliente_id: 'customer', cliente_nome: 'CY Fair Tire', numero_pedido: 'Verbal Justin', po_grupo_id: null };
const other = { ...current, id: 'b' };

describe('manual P.O. attachment', () => {
  it('never attaches quotes merely because verbal P.O. text matches', () => {
    expect(explicitPOGroupQuotes(current, [other], 'us')).toEqual([]);
    expect(poAttachmentCandidates(current, [other], 'us').map(quote => quote.id)).toEqual(['b']);
  });

  it('combines only quotes sharing an explicit group', () => {
    const grouped = { ...current, po_grupo_id: 'group-1' };
    expect(explicitPOGroupQuotes(grouped, [{ ...other, po_grupo_id: 'group-1' }, { ...other, id: 'c' }], 'us').map(quote => quote.id)).toEqual(['b']);
  });

  it('keeps different clients separate even with the same group and P.O.', () => {
    const grouped = { ...current, po_grupo_id: 'group-1' };
    expect(explicitPOGroupQuotes(grouped, [{ ...other, cliente_id: 'other-client', po_grupo_id: 'group-1' }], 'us')).toEqual([]);
  });

  it('attaches only the candidates selected by the user', () => {
    const plan = planPOUpdate(current, [other, { ...other, id: 'c' }], ['b'], 'all');
    expect(plan.targets.map(quote => quote.id)).toEqual(['a', 'b']);
    expect(plan.groupId).toBeTruthy();
    expect(plan.targets.every(quote => quote.po_grupo_id === plan.groupId)).toBe(true);
  });

  it('detaches only the attached quote the user unchecks', () => {
    const grouped = { ...current, po_grupo_id: 'group-1' };
    const attached = { ...other, po_grupo_id: 'group-1' };
    const kept = { ...other, id: 'c', po_grupo_id: 'group-1' };
    const plan = planPOUpdate(grouped, [attached, kept], ['c'], 'all');
    expect(plan.targets.map(quote => quote.id)).toEqual(['a', 'c']);
    expect(plan.targets.every(quote => quote.po_grupo_id === 'group-1')).toBe(true);
    expect(plan.quotesToDetach).toHaveLength(1);
    expect(plan.quotesToDetach[0]).toMatchObject({ id: 'b', po_grupo_id: null });
    expect(explicitPOGroupQuotes(plan.targets[0], [...plan.targets, ...plan.quotesToDetach], 'us').map(quote => quote.id)).toEqual(['c']);
  });

  it('does not detach an unselected quote from a different group', () => {
    const grouped = { ...current, po_grupo_id: 'group-1' };
    const otherGroup = { ...other, po_grupo_id: 'group-2' };
    const plan = planPOUpdate(grouped, [otherGroup], [], 'all');
    expect(plan.quotesToDetach).toEqual([]);
    expect(otherGroup.po_grupo_id).toBe('group-2');
  });

  it('single-order editing detaches the current quote and leaves the others untouched', () => {
    const grouped = { ...current, po_grupo_id: 'group-1' };
    const attached = { ...other, po_grupo_id: 'group-1' };
    const plan = planPOUpdate(grouped, [attached], [attached.id], 'single');
    expect(plan.detached).toBe(true);
    expect(plan.targets).toHaveLength(1);
    expect(plan.targets[0]).toMatchObject({ id: 'a', po_grupo_id: null });
    expect(attached.po_grupo_id).toBe('group-1');
  });
});
