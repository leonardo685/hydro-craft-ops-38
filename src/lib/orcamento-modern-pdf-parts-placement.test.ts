import { describe, expect, it, vi } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { gerarOrcamentoModernoPDF } from "./orcamento-modern-pdf";

vi.mock("@/lib/pdf-logo-utils", () => ({
  addLogoToPDF: vi.fn().mockResolvedValue(undefined),
}));

async function pdfText(bytes: ArrayBuffer): Promise<string> {
  const pdf = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  const pages = await Promise.all(
    Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1)),
  );
  const contents = await Promise.all(pages.map((page) => page.getTextContent()));
  return contents
    .flatMap((content) => content.items)
    .map((item) => ("str" in item ? item.str : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("posição de Parts Used no PDF moderno", () => {
  it.each([
    ["Quote", "aguardando_aprovacao"],
    ["Invoice", "aprovado"],
  ])("coloca peças e quantidades entre o cliente e o preço no %s", async (_label, status) => {
    const bytes = (await gerarOrcamentoModernoPDF({
      orcamento: {
        numero: "0045/26",
        status,
        cliente_nome: "Non Ferrous Extrusion",
        assunto_proposta: "Hydraulic cylinder repair",
        data_orcamento: "2026-12-03T12:00:00Z",
        valor: 350,
        tax_exempt: true,
        mostrar_valores_pecas: true,
      },
      itens: [
        { tipo: "peca", descricao: "Piston seal", quantidade: 1, valorUnitario: 100, valorTotal: 100 },
        { tipo: "peca", descricao: "Rod seal", quantidade: 2, valorUnitario: 125, valorTotal: 250 },
      ],
      fotos: [],
      dadosTecnicos: null,
      laudo: "",
      clienteDoc: "",
      empresa: { nome: "MEC HYDRO" },
      language: "en",
      somenteBytes: true,
    })) as ArrayBuffer;

    const text = await pdfText(bytes);
    const client = text.indexOf("Non Ferrous Extrusion");
    const parts = text.indexOf("PARTS USED");
    const firstPart = text.indexOf("Piston seal");
    const secondPart = text.indexOf("Rod seal");
    const price = text.indexOf("Repair subtotal");

    expect(client).toBeGreaterThanOrEqual(0);
    expect(parts).toBeGreaterThan(client);
    expect(firstPart).toBeGreaterThan(parts);
    expect(secondPart).toBeGreaterThan(firstPart);
    expect(price).toBeGreaterThan(secondPart);
    expect(text).toMatch(/Piston seal 1 \$100\.00 \$100\.00/);
    expect(text).toMatch(/Rod seal 2 \$125\.00 \$250\.00/);
    expect(text).not.toContain("Technical scope");
  });
});
