import { englishUi } from '@/i18n/english-ui';
import { companyLanguage } from '@/lib/company-features';
import type { Language } from '@/i18n/translations';
let activeLanguage: Language = companyLanguage(typeof localStorage === 'undefined' ? null : localStorage.getItem('empresa_atual_nome'));
/** Set by the company-locked language provider, never by a user language preference. */
export function setActiveUiLanguage(language: Language) { activeLanguage = language; }
export function companyUiText(text: string, language: Language = activeLanguage): string {
  return language === 'en' ? englishUi[text.trim().replace(/\s+/g, ' ')] ?? text : text;
}

/** Interpolated values (including proper names) are inserted only after translating the template. */
export function companyUiFormat(source: string, values: unknown[], language: Language = activeLanguage): string {
  return companyUiText(source, language).replace(/\{\{(\d+)\}\}/g, (_, index) => String(values[Number(index)] ?? ""));
}
