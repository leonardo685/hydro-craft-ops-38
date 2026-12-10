export function isStaleQuoteSave(
  loadedUpdatedAt: string | null | undefined,
  currentUpdatedAt: string | null | undefined,
): boolean {
  if (!loadedUpdatedAt || !currentUpdatedAt) return false;
  const loadedMs = new Date(loadedUpdatedAt).getTime();
  const currentMs = new Date(currentUpdatedAt).getTime();
  if (Number.isNaN(loadedMs) || Number.isNaN(currentMs)) return false;
  return currentMs > loadedMs;
}

export function wouldZeroExistingPrice(
  currentValor: number | string | null | undefined,
  nextValor: number | string | null | undefined,
): boolean {
  const existing = Number(currentValor ?? 0);
  const incoming = Number(nextValor ?? 0);
  return Number.isFinite(existing) && existing > 0 && (!Number.isFinite(incoming) || incoming <= 0);
}