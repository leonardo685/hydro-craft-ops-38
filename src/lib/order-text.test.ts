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

describe('sectioned overhaul document', () => {
  const DOC = `MEC-HYDRO – HYDRAULIC CYLINDER OVERHAUL

 1.\u2060 \u2060EQUIPMENT SPECIFICATIONS

Equipment Type: Hydraulic Cylinder.

Cylinder Bore: 7.000” (177.80 mm).

Rod Diameter: 4.500” (114.30 mm).

Stroke: 61.375” (1,558.93 mm).

Overall Piston Rod Length: 82.500” (2,095.50 mm).

Piston Diameter: 177.40 mm.

Hydraulic Test Pressure: 220 bar (3,191 PSI).

 2.\u2060 \u2060SEAL KIT

1 × VS45007X137 – Chevron Packing Set – 4-1/2” × 5-3/8” × 1-3/8” – Four V-rings and two adapters – $149.34.

1 × Solid Virgin PTFE Back-Up Ring – Dash 259 – Estimated price: $30.00.

4 × SPR-7005 – Cast Iron Piston Ring – 7” × 5/16” – Unit price: $53.75 – Total: $215.00.

Estimated Total Seal Kit Cost: $416.80, excluding taxes and shipping.

 3.\u2060 \u2060SCOPE OF SERVICES

Hydraulic cylinder disassembly and inspection.

Manufacturing of a new piston rod.

 4.\u2060 \u2060PISTON RING GROOVE MACHINING

Piston Ring Reference: SPR-7005.

Quantity: 4 grooves.

Rod Diameter: 114.30 mm.

Proposed Groove Width: 8.00 mm.

 6.\u2060 \u2060HYDRAULIC TEST FLANGE NO. 1

Quantity: 1.

Through Holes: 4 × Ø17.50 mm.

 8.\u2060 \u2060ADDITIONAL PURCHASING LIST

4 × Hex Head Bolt – 5/8”-11 UNC × 1-1/2” – SAE Grade 8 proposed.

2 × SAE ORB Dash 12 Fitting O-Rings.

 9.\u2060 \u2060FINAL INSPECTION AND HYDRAULIC TESTING

Record hydraulic test results.

10.\u2060 \u2060ENGINEERING NOTES

Confirm final bore diameter after honing.

Engineering approval is required before fabrication and pressure testing.`;
  const r = parseOrderText(DOC);

  it('reads the specifications with inch and millimetre values', () => {
    expect(r.tipoEquipamento).toBe('Hydraulic Cylinder');
    expect(r.camisa).toBe('7.000” (177.80 mm)');
    expect(r.haste).toBe('4.500” (114.30 mm) x 82.500” (2,095.50 mm)');
    expect(r.curso).toBe('61.375” (1,558.93 mm)');
  });

  it('does not record a test pressure as the working pressure', () => {
    expect(r.pressao).toBe('');
    expect(r.ignoradas).toEqual(['MEC-HYDRO – HYDRAULIC CYLINDER OVERHAUL', 'Piston Diameter: 177.40 mm.', 'Hydraulic Test Pressure: 220 bar (3,191 PSI).']);
  });

  it('lists seal kit and purchasing items as parts, without section titles or prices', () => {
    expect(r.pecas).toEqual([
      { quantidade: 1, peca: 'VS45007X137 – Chevron Packing Set – 4-1/2” × 5-3/8” × 1-3/8” – Four V-rings and two adapters' },
      { quantidade: 1, peca: 'Solid Virgin PTFE Back-Up Ring – Dash 259' },
      { quantidade: 4, peca: 'SPR-7005 – Cast Iron Piston Ring – 7” × 5/16”' },
      { quantidade: 4, peca: 'Hex Head Bolt – 5/8”-11 UNC × 1-1/2” – SAE Grade 8 proposed' },
      { quantidade: 2, peca: 'SAE ORB Dash 12 Fitting O-Rings' },
    ]);
    expect(JSON.stringify([r.pecas, r.usinagem, r.servicos, r.ignoradas, r.observacoes])).not.toContain('$');
  });

  it('keeps the prices apart, as suggested prices for the notes', () => {
    expect(r.precos).toEqual([
      'VS45007X137 – $149.34',
      'Solid Virgin PTFE Back-Up Ring – Estimated price: $30.00',
      'SPR-7005 – Unit price: $53.75 – Total: $215.00',
      'Estimated Total Seal Kit Cost: $416.80, excluding taxes and shipping',
    ]);
  });

  it('groups each machining section into one line with its quantity', () => {
    expect(r.usinagem).toEqual([
      { quantidade: 4, codigo: '', nome: 'Piston Ring Groove Machining: Piston Ring Reference: SPR-7005; Rod Diameter: 114.30 mm; Proposed Groove Width: 8.00 mm' },
      { quantidade: 1, codigo: '', nome: 'Hydraulic Test Flange No. 1: Through Holes: 4 × Ø17.50 mm' },
    ]);
  });

  it('sends scope and inspection lines to services and engineering notes to observations', () => {
    expect(r.servicos.map(s => s.nome)).toEqual(['Hydraulic cylinder disassembly and inspection', 'Manufacturing of a new piston rod', 'Record hydraulic test results']);
    expect(r.observacoes).toBe('Confirm final bore diameter after honing.\nEngineering approval is required before fabrication and pressure testing.');
  });

  it('still treats a capitalised numbered line with nothing under it as a part', () => {
    expect(parseOrderText('1. VEDAÇÃO DA HASTE\n2. RASPADOR NITRÍLICO').pecas.map(p => p.peca)).toEqual(['VEDAÇÃO DA HASTE', 'RASPADOR NITRÍLICO']);
  });
});
