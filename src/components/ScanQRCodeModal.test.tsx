import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ScanQRCodeModal } from "./ScanQRCodeModal";

const mocks = vi.hoisted(() => ({
  scanFile: vi.fn(),
  captureQRPhoto: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
  from: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("html5-qrcode", () => ({
  Html5Qrcode: class {
    start = mocks.start;
    stop = mocks.stop;
    clear = mocks.clear;
    scanFile = mocks.scanFile;
  },
}));

vi.mock("@/lib/qr-photo-capture", () => ({ captureQRPhoto: mocks.captureQRPhoto }));
vi.mock("@/components/EnviarAssinaturaEntregaModal", () => ({ EnviarAssinaturaEntregaModal: () => null }));
vi.mock("@/contexts/EmpresaContext", () => ({
  useEmpresa: () => ({ empresaAtual: { id: "empresa-us", nome: "MEC HYDRO" } }),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: mocks.from,
    storage: { from: vi.fn() },
    functions: { invoke: vi.fn() },
  },
}));

function queryResult(data: unknown[]) {
  return {
    select: () => ({
      eq: () => ({
        eq: () => ({ limit: () => Promise.resolve({ data }) }),
      }),
    }),
  };
}

describe("ScanQRCodeModal photo capture", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.start.mockResolvedValue(undefined);
    mocks.stop.mockResolvedValue(undefined);
    mocks.captureQRPhoto.mockResolvedValue(new File(["photo"], "etiqueta.jpg", { type: "image/jpeg" }));
    mocks.scanFile.mockResolvedValue("https://fixzys.lovable.app/ordem/MH-010-26?e=empresa-us");
    mocks.from.mockImplementation((table: string) => queryResult(table === "ordens_servico" ? [{
      id: "ordem-10",
      cliente_nome: "Cliente Teste",
      equipamento: "Cilindro",
      orcamento_id: "quote-10",
      documento_entrega_url: null,
      assinatura_entrega_path: null,
      data_assinatura_entrega: null,
    }] : []));
  });

  it("reads the captured photo and opens the identified order", async () => {
    render(<ScanQRCodeModal open onOpenChange={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Tirar foto e ler QR Code" }));

    await waitFor(() => expect(mocks.scanFile).toHaveBeenCalledTimes(1));
    expect(mocks.scanFile.mock.calls[0][0]).toBeInstanceOf(File);
    expect(mocks.scanFile.mock.calls[0][1]).toBe(false);
    expect(await screen.findByText("Ordem MH-010-26")).toBeInTheDocument();
    expect(screen.getByText("Cliente Teste • Cilindro")).toBeInTheDocument();
  });

  it("keeps the scanner open and asks for a clearer photo when no QR is found", async () => {
    mocks.scanFile.mockRejectedValue(new Error("No QR code found"));
    render(<ScanQRCodeModal open onOpenChange={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Tirar foto e ler QR Code" }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(
      "Não foi possível identificar o QR Code na foto. Aproxime a câmera, evite reflexos e tente novamente.",
    ));
    expect(screen.getByRole("button", { name: "Tirar foto e ler QR Code" })).toBeEnabled();
  });
});

describe("ScanQRCodeModal delivery by quote number", () => {
  const quote = { id: "quote-71", numero: "0071/26", cliente_id: null, cliente_nome: "Optimus Steel", equipamento: "Bracket", assunto_proposta: "Fabricated bracket", ordem_servico_id: null, documento_entrega_url: null, assinatura_entrega_path: null, data_assinatura_entrega: null };
  const order = { id: "ordem-10", numero_ordem: "MH-010-26", cliente_nome: "Cliente Teste", equipamento: "Cilindro", orcamento_id: "quote-71", documento_entrega_url: null, assinatura_entrega_path: null, data_assinatura_entrega: null };
  const filters: Array<[string, string, unknown]> = [];
  const tables = (linked: unknown[]) => (table: string) => ({
    select: () => ({
      eq: (c1: string, v1: unknown) => { filters.push([table, c1, v1]); return {
        or: () => Promise.resolve({ data: linked, error: null }),
        eq: (c2: string, v2: unknown) => { filters.push([table, c2, v2]); return { limit: () => Promise.resolve({ data: table === "orcamentos" ? [quote] : table === "ordens_servico" ? linked : [], error: null }) }; },
      }; },
    }),
  });
  const search = () => {
    render(<ScanQRCodeModal open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Quote number"), { target: { value: "71-26" } });
    fireEvent.click(screen.getByRole("button", { name: "Search quote" }));
  };
  beforeEach(() => { vi.clearAllMocks(); filters.length = 0; mocks.start.mockResolvedValue(undefined); mocks.stop.mockResolvedValue(undefined); });

  it("opens photo and signature on a quote that has no service order, inside the company", async () => {
    mocks.from.mockImplementation(tables([]));
    search();
    expect(await screen.findByText("Quote 0071/26")).toBeInTheDocument();
    expect(screen.getByText("Optimus Steel • Fabricated bracket")).toBeInTheDocument();
    expect(screen.getByTitle("Foto do serviço entregue")).toBeEnabled();
    expect(screen.getByTitle("Customer signature")).toBeEnabled();
    expect(screen.queryByTitle("Ordem de serviço")).toBeNull();
    expect(filters).toContainEqual(["orcamentos", "empresa_id", "empresa-us"]);
    expect(filters).toContainEqual(["orcamentos", "numero", "0071/26"]);
  });

  it("goes to the service order when the quote has one", async () => {
    mocks.from.mockImplementation(tables([order]));
    search();
    expect(await screen.findByText("Ordem MH-010-26")).toBeInTheDocument();
  });

  it("asks which order is being delivered when the quote has several", async () => {
    mocks.from.mockImplementation(tables([order, { ...order, id: "ordem-11", numero_ordem: "MH-011-26" }]));
    search();
    expect(await screen.findByRole("button", { name: "MH-011-26" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "MH-010-26" })).toBeInTheDocument();
  });
});
