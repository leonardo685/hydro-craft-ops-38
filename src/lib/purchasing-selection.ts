/** Toggle only the visible choices, retaining choices outside the current search. */
export function toggleAllSelection<T>(selected: Set<T>, visible: T[]): Set<T> {
  const next = new Set(selected);
  const clear = visible.length > 0 && visible.every(id => next.has(id));
  for (const id of visible) { if (clear) next.delete(id); else next.add(id); }
  return next;
}
