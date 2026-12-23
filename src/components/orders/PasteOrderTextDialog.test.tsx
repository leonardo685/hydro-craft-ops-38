import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const invoke = vi.fn();
let language = "pt";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));
vi.mock("@/contexts/LanguageContext", () => ({ useOptionalLanguage: () => ({ language }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() } }));

import { PasteOrderTextDialog } from "./PasteOrderTextDialog";

const TEXT = "1. MOR-96X3 – O-ring nitrílico\nCamisa 80 x 1520\nCurso 1409 mm";

beforeEach(() => { invoke.mockReset(); language = "pt"; localStorage.setItem("empresa_atual_id", "c1"); });

describe("PasteOrderTextDialog", () => {
  it("fills the order with what was pasted, without calling any service in Portuguese", async () => {
    const onApply = vi.fn();
    render(<PasteOrderTextDialog onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: "Colar texto" }));
    expect(screen.getByRole("button", { name: "Preencher ordem" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Texto"), { target: { value: TEXT } });
    fireEvent.click(screen.getByRole("button", { name: "Preencher ordem" }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply.mock.calls[0][0]).toMatchObject({ camisa: "80 x 1520", curso: "1409 mm", pecas: [{ quantidade: 1, peca: "MOR-96X3 – O-ring nitrílico" }] });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("fills services and puts the prices in the observations as suggested prices, not in the part", async () => {
    const onApply = vi.fn();
    render(<PasteOrderTextDialog onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: "Colar texto" }));
    fireEvent.change(screen.getByLabelText("Texto"), { target: { value: "1. SEAL KIT\n4 × SPR-7005 – Piston Ring – Unit price: $53.75\n2. SCOPE OF SERVICES\nHoning.\n3. ENGINEERING NOTES\nCheck bore." } });
    fireEvent.click(screen.getByRole("button", { name: "Preencher ordem" }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply.mock.calls[0][0]).toMatchObject({
      pecas: [{ quantidade: 4, peca: "SPR-7005 – Piston Ring" }],
      servicos: [{ quantidade: 1, nome: "Honing" }],
      observacoes: "Check bore.\nPreços sugeridos:\n- SPR-7005 – Unit price: $53.75",
    });
  });

  it("translates descriptions for the English company and keeps measures", async () => {
    language = "en";
    invoke.mockResolvedValue({ data: { text: "MOR-96X3 – Nitrile O-ring" }, error: null });
    const onApply = vi.fn();
    render(<PasteOrderTextDialog onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: "Paste text" }));
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: TEXT } });
    fireEvent.click(screen.getByRole("button", { name: "Fill order" }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledWith("translate-company-text", { body: { empresa_id: "c1", text: "MOR-96X3 – O-ring nitrílico", field: "part description" } });
    expect(onApply.mock.calls[0][0]).toMatchObject({ camisa: "80 x 1520", pecas: [{ quantidade: 1, peca: "MOR-96X3 – Nitrile O-ring" }] });
  });

  it("fills nothing when the translation fails", async () => {
    language = "en";
    invoke.mockResolvedValue({ data: null, error: new Error("down") });
    const onApply = vi.fn();
    render(<PasteOrderTextDialog onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: "Paste text" }));
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: TEXT } });
    fireEvent.click(screen.getByRole("button", { name: "Fill order" }));
    expect(await screen.findByText(/could not be translated/)).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });
});
