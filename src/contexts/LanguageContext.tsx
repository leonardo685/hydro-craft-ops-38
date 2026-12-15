import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { translations, Language } from '@/i18n/translations';
import { companyLanguage } from '@/lib/company-features';
import { companyUiText, setActiveUiLanguage } from '@/lib/company-ui-text';
import { hasPendingEnglishTranslation, hasFailedEnglishTranslation, isTranslatableField } from '@/lib/automatic-english';
import { toast } from 'sonner';

interface LanguageContextType {
  language: Language;
  setCompanyLanguage: (companyName: string | null | undefined) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

interface LanguageProviderProps {
  children: ReactNode;
}

export function LanguageProvider({ children }: LanguageProviderProps) {
  const [language, setLanguage] = useState<Language>(() =>
    companyLanguage(localStorage.getItem('empresa_atual_nome')),
  );

  setActiveUiLanguage(language);

  const setCompanyLanguage = useCallback((companyName: string | null | undefined) => {
    const nextLanguage = companyLanguage(companyName);
    setActiveUiLanguage(nextLanguage);
    setLanguage(nextLanguage);
    localStorage.setItem('app_language', nextLanguage);
  }, []);

  // Translation function that supports nested keys like "menu.recebimentos"
  const t = (key: string): string => {
    const keys = key.split('.');
    let value: any = translations[language];

    for (const k of keys) {
      if (value && typeof value === 'object' && k in value) {
        value = value[k];
      } else {
        // English company interfaces must never fall back to Portuguese.
        let fallback: any = translations['en'];
        for (const fk of keys) {
          if (fallback && typeof fallback === 'object' && fk in fallback) {
            fallback = fallback[fk];
          } else {
            if (language === 'en') return key;
            let fallback2: any = translations['pt-BR'];
            for (const fk2 of keys) {
              if (fallback2 && typeof fallback2 === 'object' && fk2 in fallback2) {
                fallback2 = fallback2[fk2];
              } else {
                return key;
              }
            }
            return typeof fallback2 === 'string' ? fallback2 : key;
          }
        }
        return typeof fallback === 'string' ? fallback : key;
      }
    }

    return typeof value === 'string' ? companyUiText(value, language) : key;
  };

  useEffect(() => {
    document.documentElement.lang = language === 'pt-BR' ? 'pt-BR' : language === 'es' ? 'es' : 'en';
  }, [language]);

  useEffect(() => {
    if (language !== 'en') return;
    const guard = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Enter') return;
        if (target instanceof HTMLTextAreaElement && !event.ctrlKey && !event.metaKey) return;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          const descriptor = [target.name, target.id, target.placeholder, target.getAttribute('aria-label')].join(' ');
          if (isTranslatableField({ type: target instanceof HTMLTextAreaElement ? 'textarea' : target.type, descriptor, translate: target.getAttribute('translate') || '' }, target.value)) target.blur();
        }
      }
      if (!hasPendingEnglishTranslation() && !hasFailedEnglishTranslation()) return;
      if (event.type === 'click' && !target?.closest('button, [role="button"], a')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      toast.info(hasFailedEnglishTranslation() ? 'Retry the translation by leaving the field again before saving.' : 'Please wait for the English translation, then click again.');
    };
    document.addEventListener('click', guard, true);
    document.addEventListener('submit', guard, true);
    document.addEventListener('keydown', guard, true);
    return () => {
      document.removeEventListener('click', guard, true);
      document.removeEventListener('submit', guard, true);
      document.removeEventListener('keydown', guard, true);
    };
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setCompanyLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

/** Shared form primitives also render in isolated dialogs and tests. */
export function useOptionalLanguage() {
  return useContext(LanguageContext);
}
