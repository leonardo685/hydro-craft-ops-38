/** Parts of a service order that can be sent to a supplier, keeping their position in the saved list. */
export type RequestablePart = { index: number; descricao: string; quantidade: number };
export type SupplierChoice = { partIndexes: number[]; recipients: { fornecedorId: string; email: string }[]; mensagem: string };

const key = (text: string) => text.trim().toLowerCase();

export function requestableParts(parts: unknown): RequestablePart[] {
  return (Array.isArray(parts) ? parts : []).flatMap((row: any, index) => {
    const descricao = String(row?.peca || row?.descricao || row?.nome || '').trim();
    const quantidade = Number(row?.quantidade ?? 1);
    return descricao && quantidade > 0 ? [{ index, descricao, quantidade }] : [];
  });
}

/** Parts not yet asked to any supplier for this order; only these are ticked, so a later save never asks twice. */
export function pendingParts(parts: RequestablePart[], alreadyRequested: Iterable<string>): RequestablePart[] {
  const requested = new Set([...alreadyRequested].map(key));
  return parts.filter(part => !requested.has(key(part.descricao)));
}
