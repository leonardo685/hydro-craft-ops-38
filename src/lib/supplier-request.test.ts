import { describe, expect, it } from 'vitest';
import { pendingParts, requestableParts } from './supplier-request';
import { supportsOrderSupplierRequest } from './company-features';

describe('parts sent to a supplier when an order is saved', () => {
  const saved = [{ peca: 'Rod seal', quantidade: 2 }, { peca: '  ', quantidade: 1 }, { peca: 'Wiper', quantidade: 0 }, { peca: 'O-Ring' }];
  it('selects every part with a description and quantity, keeping its position in the order', () => {
    expect(requestableParts(saved)).toEqual([{ index: 0, descricao: 'Rod seal', quantidade: 2 }, { index: 3, descricao: 'O-Ring', quantidade: 1 }]);
    expect(requestableParts(null)).toEqual([]);
  });
  it('does not select again a part already asked to a supplier', () => {
    expect(pendingParts(requestableParts(saved), [' rod SEAL ']).map(p => p.descricao)).toEqual(['O-Ring']);
  });
  it('is on for MEC HYDRO only', () => {
    expect(supportsOrderSupplierRequest('Mec Hydro Hydraulics')).toBe(true);
    expect(supportsOrderSupplierRequest('Mec Hidro')).toBe(false);
  });
});
