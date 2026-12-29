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

describe('report with plain titles and one part per block', () => {
  const DOC = `Cylinder Bore: 9.000” (228.60 mm)
Rod Diameter: 6.000” (152.40 mm)
Stroke: 30.000” (762.00 mm)
Piston Thickness: 6.000” (152.40 mm)
Test Pressure: 220 bar (3,191 PSI)

Scope of Work

Complete replacement of the sealing system.
Complete hydraulic cylinder reassembly.

Bronze Guide Bushing Manufacturing

Material: Bronze
Overall Height: 3.125” (79.375 mm)

Final machining dimensions shall be verified before assembly.

Seal and Component List – Hercules

Chevron Rod Packing

Part Number: VS60008X150
Dimensions: 6” × 7” × 1-1/2”
Quantity: 1 set
List Price: $156.19

Double-Acting Piston Seal

Part Number: PSQ-144
Bore Diameter: 9.000”
Quantity: 1
List Price: $112.85

Piston Segment Rings

Part Number: SPR-9000
Quantity: 4
Unit List Price: $96.70
Total: $386.80

O-Ring and Back-Up Ring Assembly No. 2

Spigot Outside Diameter: 272 mm

O-Ring: 568-449V
Material: Viton (FKM)
Quantity: 1
List Price: $88.69

Back-Up Ring: 575-449T (proposed part number)
Quantity: 1
List Price: Pending supplier quotation.

O-Ring and Back-Up Ring Assembly No. 3

O-Ring: 568-242V
Quantity: 1
List Price: $11.41

Material Cost Summary

Chevron Packing: $156.19

Total Material List Price: $1,152.15 USD

Testing and Quality Control

Verification of internal and external leakage.

Technical Requirements

All seal grooves must be verified before purchasing.`;
  const r = parseOrderText(DOC);

  it('reads bore, rod and stroke whole, with inches and millimetres', () => {
    expect(r.camisa).toBe('9.000” (228.60 mm)');
    expect(r.haste).toBe('6.000” (152.40 mm)');
    expect(r.curso).toBe('30.000” (762.00 mm)');
  });

  it('keeps the test pressure and piston thickness for the observations, not the working pressure', () => {
    expect(r.pressao).toBe('');
    expect(r.ignoradas).toEqual(['Piston Thickness: 6.000” (152.40 mm)', 'Test Pressure: 220 bar (3,191 PSI)']);
  });

  it('turns each block into one part with its code, name, details and quantity', () => {
    expect(r.pecas).toEqual([
      { quantidade: 1, peca: 'VS60008X150 – Chevron Rod Packing – Dimensions: 6” × 7” × 1-1/2” – Quantity: 1 set' },
      { quantidade: 1, peca: 'PSQ-144 – Double-Acting Piston Seal – Bore Diameter: 9.000”' },
      { quantidade: 4, peca: 'SPR-9000 – Piston Segment Rings' },
      { quantidade: 1, peca: '568-449V – O-Ring – Material: Viton (FKM) – O-Ring and Back-Up Ring Assembly No. 2 – Spigot Outside Diameter: 272 mm' },
      { quantidade: 1, peca: '575-449T (proposed part number) – Back-Up Ring – O-Ring and Back-Up Ring Assembly No. 2 – Spigot Outside Diameter: 272 mm' },
      { quantidade: 1, peca: '568-242V – O-Ring – O-Ring and Back-Up Ring Assembly No. 3' },
    ]);
    // A seal's own bore is not the cylinder bore.
    expect(r.camisa).toBe('9.000” (228.60 mm)');
  });

  it('keeps every price out of the parts, as suggested prices', () => {
    expect(JSON.stringify([r.pecas, r.usinagem, r.servicos, r.ignoradas, r.observacoes])).not.toContain('$');
    expect(r.precos).toEqual([
      'VS60008X150 – List Price: $156.19',
      'PSQ-144 – List Price: $112.85',
      'SPR-9000 – Unit List Price: $96.70 – Total: $386.80',
      '568-449V – List Price: $88.69',
      '575-449T – List Price: Pending supplier quotation',
      '568-242V – List Price: $11.41',
      'Chevron Packing: $156.19',
      'Total Material List Price: $1,152.15 USD',
    ]);
  });

  it('fills services, machining and observations from their titled sections', () => {
    expect(r.servicos.map(s => s.nome)).toEqual(['Complete replacement of the sealing system', 'Complete hydraulic cylinder reassembly', 'Verification of internal and external leakage']);
    expect(r.usinagem).toEqual([{ quantidade: 1, codigo: '', nome: 'Bronze Guide Bushing Manufacturing: Material: Bronze; Overall Height: 3.125” (79.375 mm); Final machining dimensions shall be verified before assembly' }]);
    expect(r.observacoes).toBe('All seal grooves must be verified before purchasing.');
  });

  it('reads labelled dimensions pasted on their own, without any title', () => {
    const d = parseOrderText('Cylinder Bore: 9.000” (228.60 mm)\nRod Diameter: 6.000” (152.40 mm)\nStroke: 30.000” (762.00 mm)');
    expect([d.camisa, d.haste, d.curso]).toEqual(['9.000” (228.60 mm)', '6.000” (152.40 mm)', '30.000” (762.00 mm)']);
    expect(d.ignoradas).toEqual([]);
  });
});

describe('report with numbered titles written in normal case', () => {
  const DOC = `MEC-HYDRO – HYDRAULIC CYLINDER WORK ORDER

1. Cylinder Specifications

* Cylinder Bore: 9.000” (228.60 mm)
* Rod Diameter: 6.000” (152.40 mm)
* Stroke: 30.000” (762.00 mm)

2. Scope of Work

* Complete replacement of the sealing system.

3. Bronze Guide Bushing Manufacturing

Material: Bronze Nominal Inside Diameter: 6.000” (152.40 mm) Overall Height: 3.125” (79.375 mm)

4. Seal and Component List – Hercules

Chevron Rod Packing

1xPart Number: VS60008X150 6” × 7” × 1-1/2” FA-4F-MA
Quantity: 1 set
List Price: $156.19

Piston Segment Rings

4x Part Number: SPR-9000 Bore Diameter: 9.000” Width: 3/8” (9.525 mm)
Unit List Price: $96.70
Total: $386.80

O-Ring and Back-Up Ring Assembly No. 2

Spigot Outside Diameter: 272 mm

1x O-Ring: 568-449V Material: Viton (FKM) Inside Diameter: 253.365 mm
List Price: $88.69

1x Back-Up Ring: 575-449T (proposed part number) Material: Solid virgin PTFE – Uncut



1x O-Ring and Back-Up Ring Assembly No. 3

1x O-Ring: 568-242V Material: Viton (FKM)
List Price: $11.41

5. Material Cost Summary

Chevron Packing: $156.19

6. Testing and Quality Control

* Verification of internal and external leakage.

7. Technical Requirements

All seal grooves must be verified before purchasing.`;
  const r = parseOrderText(DOC);

  it('never turns the numbered titles into parts', () => {
    expect(r.pecas.map(p => p.peca).join('|')).not.toMatch(/Specifications|Scope of Work|Cost Summary|Quality Control|Technical Requirements/);
  });

  it('reads every seal with its amount, code, name and details', () => {
    expect(r.pecas).toEqual([
      { quantidade: 1, peca: 'VS60008X150 – Chevron Rod Packing – 6” × 7” × 1-1/2” FA-4F-MA – Quantity: 1 set' },
      { quantidade: 4, peca: 'SPR-9000 – Piston Segment Rings – Bore Diameter: 9.000” – Width: 3/8” (9.525 mm)' },
      { quantidade: 1, peca: '568-449V – O-Ring – Material: Viton (FKM) – Inside Diameter: 253.365 mm – O-Ring and Back-Up Ring Assembly No. 2 – Spigot Outside Diameter: 272 mm' },
      { quantidade: 1, peca: '575-449T (proposed part number) – Back-Up Ring – Material: Solid virgin PTFE – Uncut – O-Ring and Back-Up Ring Assembly No. 2 – Spigot Outside Diameter: 272 mm' },
      { quantidade: 1, peca: '568-242V – O-Ring – Material: Viton (FKM) – O-Ring and Back-Up Ring Assembly No. 3' },
    ]);
  });

  it('keeps the cylinder bore, not a seal bore, and fills the other sections', () => {
    expect([r.camisa, r.haste, r.curso]).toEqual(['9.000” (228.60 mm)', '6.000” (152.40 mm)', '30.000” (762.00 mm)']);
    expect(r.servicos.map(s => s.nome)).toEqual(['Complete replacement of the sealing system', 'Verification of internal and external leakage']);
    expect(r.usinagem).toEqual([{ quantidade: 1, codigo: '', nome: 'Bronze Guide Bushing Manufacturing: Material: Bronze; Nominal Inside Diameter: 6.000” (152.40 mm); Overall Height: 3.125” (79.375 mm)' }]);
    expect(r.observacoes).toBe('All seal grooves must be verified before purchasing.');
    expect(r.precos).toEqual(['VS60008X150 – List Price: $156.19', 'SPR-9000 – Unit List Price: $96.70 – Total: $386.80', '568-449V – List Price: $88.69', '568-242V – List Price: $11.41', 'Chevron Packing: $156.19']);
    expect(r.ignoradas).toEqual(['MEC-HYDRO – HYDRAULIC CYLINDER WORK ORDER']);
  });

  it('still reads a numbered list of parts as parts', () => {
    expect(parseOrderText('1. Piston Seal\n\n2. Rod Seal\n\n3. Wiper Ring').pecas.map(p => p.peca)).toEqual(['Piston Seal', 'Rod Seal', 'Wiper Ring']);
  });

  it('keeps a part name that has nothing under it', () => {
    const d = parseOrderText('Scope of Work\n\nReassembly.\n\nSeal List\n\nWear Ring\n\nTechnical Requirements\n\nCheck grooves.');
    expect(d.pecas).toEqual([{ quantidade: 1, peca: 'Wear Ring' }]);
  });
});

const SEAL_KIT = `MEC-HYDRO – HYDRAULIC CYLINDER WORK ORDER

1.\u2060 \u2060Cylinder Specifications

•\u2060  \u2060Bore Diameter: 45 mm (1.7717”)
•\u2060  \u2060Rod Diameter: 30 mm (1.1811”)
•\u2060  \u2060Rod Overall Length: 635 mm (25.0000”)
•\u2060  \u2060Stroke: 510 mm (20.0787”)

2.\u2060 \u2060Scope of Services

•\u2060  \u2060Complete seal kit replacement.

3.\u2060 \u2060Seal Kit – Hercules

Rod Wiper

•\u2060  \u2060Part Number: MSWE-30X38X5
•\u2060  \u2060Dimensions: 30 × 38 × 5 mm
•\u2060  \u2060Quantity: 1

Piston Seal

•\u2060  \u2060Part Number: MPS-45X4X2.9-B5
•\u2060  \u2060Dimensions: 34 × 45 × 4 mm
•\u2060  \u2060Required Material: Bronze-filled PTFE with NBR energizer
•\u2060  \u2060Quantity: 1

O-Ring No. 1

•\u2060  \u2060Dimensions: 38 mm ID × 3.53 mm CS
•\u2060  \u2060Closest standard ID below 38 mm
•\u2060  \u2060Material: NBR 90 Shore A
•\u2060  \u2060Quantity: 2

Total Seal Kit: 4 pieces.

4.\u2060 \u2060Technical Notes

•\u2060  \u2060Hydraulic test pressure to be confirmed.

⸻

MEC-HYDRO

Hydraulic Cylinder Repair, Manufacturing & Engineering

Waco, Texas – USA`;

describe('parseOrderText with a seal kit of bulleted parts', () => {
  const r = parseOrderText(SEAL_KIT);

  it('reads every seal, including ones with a description line or no part number', () => {
    expect(r.pecas).toEqual([
      { quantidade: 1, peca: 'MSWE-30X38X5 – Rod Wiper – Dimensions: 30 × 38 × 5 mm' },
      { quantidade: 1, peca: 'MPS-45X4X2.9-B5 – Piston Seal – Dimensions: 34 × 45 × 4 mm – Required Material: Bronze-filled PTFE with NBR energizer' },
      { quantidade: 2, peca: 'O-Ring No. 1 – Dimensions: 38 mm ID × 3.53 mm CS – Closest standard ID below 38 mm – Material: NBR 90 Shore A' },
    ]);
  });

  it('leaves the company signature out and keeps the kit total as a remark', () => {
    expect(r.usinagem).toEqual([]);
    expect(r.ignoradas).toEqual(['MEC-HYDRO – HYDRAULIC CYLINDER WORK ORDER', 'Total Seal Kit: 4 pieces.']);
    expect([r.camisa, r.haste, r.curso]).toEqual(['45 mm (1.7717”)', '30 mm (1.1811”) x 635 mm (25.0000”)', '510 mm (20.0787”)']);
    expect(r.observacoes).toBe('Hydraulic test pressure to be confirmed.');
  });

  it('reads the same seal kit under titles in capitals, on its own, and with no title at all', () => {
    const names = (text: string) => parseOrderText(text).pecas.map(p => p.peca.split(' – ').slice(0, 2).join(' – '));
    const all = ['MSWE-30X38X5 – Rod Wiper', 'MPS-45X4X2.9-B5 – Piston Seal', 'O-Ring No. 1 – Dimensions: 38 mm ID × 3.53 mm CS'];
    expect(names(SEAL_KIT.replace(/^(\d\..*)$/gm, m => m.toUpperCase()))).toEqual(all);
    const kit = SEAL_KIT.slice(SEAL_KIT.indexOf('3.'), SEAL_KIT.indexOf('4.\u2060'));
    expect(names(kit)).toEqual(all);
    expect(names(kit.replace(/^.*\n\n/, ''))).toEqual(all);
  });
});
