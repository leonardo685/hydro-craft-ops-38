/** Field identity, not user-entered content, decides whether translation is safe. */
export function isTranslatableField(field: { type?: string; descriptor?: string; translate?: string; readOnly?: boolean; disabled?: boolean }, value: string): boolean {
  if (field.translate === 'no' || field.readOnly || field.disabled || !value.trim() || value.length > 12000) return false;
  if (field.type && !['text', 'textarea'].includes(field.type)) return false;
  if (!/[\p{L}]{2}/u.test(value) || /^(https?:\/\/|[^\s]+@[^\s]+$)/i.test(value.trim())) return false;
  const descriptor = (field.descriptor || '').replace(/([a-z])([A-Z])/g, '$1 $2').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/(^|[^a-z])(serial|serie|codigo|code|tag|search|buscar|token|url|cnpj|ein)([^a-z]|$)/.test(descriptor)) return false;
  if (/(part|peca|equipment|equipamento|service|servico|subject|assunto|description|descricao|notes|observac|report|laudo|findings|problem|problema|material|message|mensagem)/.test(descriptor)) return true;
  if (/(^|[^a-z])(nome|name|razao|cliente|customer|supplier|fornecedor|contact|contato|email|e-mail|phone|telefone|senha|password|address|endereco|cidade|city|estado|state|zip|cep|cnpj|ein|tax|serial|serie|codigo|code|tag|search|buscar|pesquis|token|url|link|numero|number)([^a-z]|$)/.test(descriptor)) return false;
  return /[\p{L}]{2}/u.test(value);
}

let pending = 0;
const failures = new Map<HTMLInputElement | HTMLTextAreaElement, string>();
export function setEnglishTranslationFailure(field: HTMLInputElement | HTMLTextAreaElement, original?: string) {
  if (original === undefined) failures.delete(field);
  else failures.set(field, original);
}
export function hasFailedEnglishTranslation() {
  for (const [field, original] of failures) {
    if (!field.isConnected || field.value !== original) failures.delete(field);
  }
  return failures.size > 0;
}
export function beginEnglishTranslation(): () => void {
  pending++;
  let finished = false;
  return () => { if (!finished) { pending--; finished = true; } };
}
export function hasPendingEnglishTranslation() { return pending > 0; }
