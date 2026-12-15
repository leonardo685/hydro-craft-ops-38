import { describe, expect, it } from 'vitest';
import { translateTerm } from './dynamicTerms';
describe('English technical content', () => {
  it('does not translate English articles or negative statements a second time', () => {
    expect(translateTerm('A hydraulic cylinder. No leakage. As requested by Optimus Steel.', 'en')).toBe('A hydraulic cylinder. No leakage. As requested by Optimus Steel.');
  });
  it('still translates Portuguese technical content without changing numbers', () => {
    expect(translateTerm('Cilindro hidráulico 25 mm', 'en')).toBe('Hydraulic Cylinder 25 mm');
    expect(translateTerm('Cilindro hidráulico 25 mm', 'pt-BR')).toBe('Cilindro hidráulico 25 mm');
  });
});
