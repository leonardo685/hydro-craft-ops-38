import { describe, expect, it } from 'vitest';
import { mergeNotes, mergeParts, parseOrderText } from './order-text';

const TEXT = `LISTA DE VEDAÇÕES – HERCULES

Camisa Ø80 mm / Haste Ø60 mm

1.\u2060 \u2060MPSA-080-PDE – Vedação do êmbolo, 5 peças. Medidas: 80 × 60 × 72,62 × 35 × 54,04 mm.

2.\u2060 \u2060MSWN-60X68.6X5 – Raspador nitrílico.
3.\u2060 \u2060MOR-96X3 – O-ring nitrílico 70 Shore A. Interno: 96 mm. Externo: 102 mm. Seção: 3 mm.

4.\u2060 \u2060MSMR-60X75X22.5 – Vedação da haste.

USINAGEM DO CANAL DO O-RING:

•\u2060  \u2060Diâmetro interno: 96 mm
•\u2060  \u2060Diâmetro externo: 100,80 mm
•\u2060  \u2060Profundidade radial: 2,40 mm
•\u2060  \u2060Largura: 4,00 mm
•\u2060  \u2060Compressão nominal: 20%

Obs.: verificar disponibilidade do MPSA-080-PDE e compatibilidade do MSMR com o perfil original. Haste  60 x 1720
Camisa 80 x 1520 
Curso 1409 mm`;

describe('parseOrderText', () => {
  const r = parseOrderText(TEXT);

  it('fills bore, rod and stroke from the full dimensions', () => {
    expect(r.camisa).toBe('80 x 1520');
    expect(r.haste).toBe('60 x 1720');
    expect(r.curso).toBe('1409 mm');
  });

  it('lists the four seals, with the quantity stated in the text', () => {
    expect(r.pecas).toEqual([
      { quantidade: 5, peca: 'MPSA-080-PDE – Vedação do êmbolo, 5 peças. Medidas: 80 × 60 × 72,62 × 35 × 54,04 mm.' },
      { quantidade: 1, peca: 'MSWN-60X68.6X5 – Raspador nitrílico.' },
      { quantidade: 1, peca: 'MOR-96X3 – O-ring nitrílico 70 Shore A. Interno: 96 mm. Externo: 102 mm. Seção: 3 mm.' },
      { quantidade: 1, peca: 'MSMR-60X75X22.5 – Vedação da haste.' },
    ]);
  });

  it('turns the machining block into one machining line', () => {
    expect(r.usinagem).toEqual([{ quantidade: 1, codigo: '', nome: 'Usinagem do canal do O-ring: Diâmetro interno: 96 mm; Diâmetro externo: 100,80 mm; Profundidade radial: 2,40 mm; Largura: 4,00 mm; Compressão nominal: 20%' }]);
  });

  it('keeps the remark without the dimensions that follow it', () => {
    expect(r.observacoes).toBe('verificar disponibilidade do MPSA-080-PDE e compatibilidade do MSMR com o perfil original.');
    expect(r.ignoradas).toEqual(['LISTA DE VEDAÇÕES – HERCULES']);
  });

  it('uses the diameter when no length is given and reads an explicit quantity', () => {
    const d = parseOrderText('Camisa Ø80 mm / Haste Ø60 mm\n1) MOR-96X3 O-ring - Qtd: 2');
    expect(d.camisa).toBe('Ø80 mm');
    expect(d.haste).toBe('Ø60 mm');
    expect(d.pecas).toEqual([{ quantidade: 2, peca: 'MOR-96X3 O-ring - Qtd: 2' }]);
  });
});

describe('merging into an order', () => {
  it('does not repeat a part or a remark pasted twice', () => {
    const parts = mergeParts([{ quantidade: 1, peca: 'MOR-96X3 – O-ring' }], [{ quantidade: 1, peca: 'mor-96x3 – o-ring' }, { quantidade: 1, peca: 'MSWN' }]);
    expect(parts.map(p => p.peca)).toEqual(['MOR-96X3 – O-ring', 'MSWN']);
    expect(mergeNotes('checar perfil', 'checar perfil')).toBe('checar perfil');
    expect(mergeNotes('a', 'b')).toBe('a\nb');
  });
});
