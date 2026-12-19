import { describe, expect, it } from 'vitest';
import { toggleAllSelection } from './purchasing-selection';
describe('Purchasing select all', () => {
  it('selects all visible choices without losing hidden choices', () => {
    expect([...toggleAllSelection(new Set(['hidden','a']), ['a','b'])]).toEqual(['hidden','a','b']);
  });
  it('clears all visible choices when all are selected', () => {
    expect([...toggleAllSelection(new Set(['hidden','a','b']), ['a','b'])]).toEqual(['hidden']);
  });
  it('never changes selection for an empty list', () => {
    expect([...toggleAllSelection(new Set(['a']), [])]).toEqual(['a']);
  });
});
