import { useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useClientes } from "@/hooks/use-clientes";

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

interface Props {
  clienteId?: string | null;
  clienteNome?: string | null;
  selected: string[];
  onChange: (emails: string[]) => void;
}

/** Same recipient pattern as Commercial emails: registered customer emails + typed ones, none preselected. */
export function RecipientPicker({ clienteId, clienteNome, selected, onChange }: Props) {
  const { clientes, adicionarEmail } = useClientes();
  const [novo, setNovo] = useState("");
  const cliente = useMemo(
    () => clientes.find((c) => (clienteId ? c.id === clienteId : c.nome === clienteNome)) || null,
    [clientes, clienteId, clienteNome],
  );
  const cadastrados = useMemo(
    () => [...new Set([cliente?.email, ...(cliente?.emails_adicionais || [])].filter(Boolean) as string[])],
    [cliente],
  );
  const todos = [...new Set([...cadastrados, ...selected])];
  const toggle = (e: string) => onChange(selected.includes(e) ? selected.filter((x) => x !== e) : [...selected, e]);

  const add = async () => {
    const e = novo.trim().toLowerCase();
    if (!isEmail(e)) return;
    if (cliente && !cadastrados.includes(e)) { try { await adicionarEmail(cliente.id, e); } catch { /* toast shown */ } }
    if (!selected.includes(e)) onChange([...selected, e]);
    setNovo("");
  };

  return (
    <div className="space-y-3">
      {todos.length === 0 && <p className="text-sm text-muted-foreground">No emails registered for this customer. Add one below.</p>}
      <div className="space-y-2">
        {todos.map((e) => (
          <label key={e} className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox checked={selected.includes(e)} onCheckedChange={() => toggle(e)} />
            {e}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Input type="email" placeholder="name@company.com" value={novo} onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <Button type="button" variant="outline" size="icon" onClick={add} disabled={!isEmail(novo.trim())} title="Add email">
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {selected.length > 0 && <p className="text-xs text-muted-foreground">Selected: {selected.join(", ")}</p>}
    </div>
  );
}
