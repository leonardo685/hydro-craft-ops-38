import { useCallback, useRef, type FocusEvent, type ChangeEvent } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOptionalLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';
import { beginEnglishTranslation, isTranslatableField, setEnglishTranslationFailure } from '@/lib/automatic-english';

type TextField = HTMLInputElement | HTMLTextAreaElement;
export function useAutomaticEnglish(onChange?: (event: ChangeEvent<TextField>) => void) {
  const context = useOptionalLanguage();
  const lastTranslation = useRef<{ companyId: string; text: string; descriptor: string }>();
  // The translation returns later: use the handler of the latest render, so a parent that
  // spreads its form state does not put back the values other fields had at blur time.
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;
  return useCallback(async (event: FocusEvent<TextField>) => {
    const field = event.currentTarget;
    const original = field.value;
    const label = field.id ? [...field.ownerDocument.querySelectorAll('label')].find(item => item.htmlFor === field.id)?.textContent : '';
    const descriptor = [field.name, field.id, field.placeholder, field.getAttribute('aria-label'), label].filter(Boolean).join(' ');
    if (context?.language !== 'en' || !isTranslatableField({ type: field instanceof HTMLTextAreaElement ? 'textarea' : field.type, descriptor, translate: field.getAttribute('translate') || '', disabled: field.disabled, readOnly: field.readOnly }, original)) return;
    const companyId = localStorage.getItem('empresa_atual_id');
    if (!companyId) return;
    if (lastTranslation.current?.companyId === companyId && lastTranslation.current.text === original && lastTranslation.current.descriptor === descriptor) return;
    const finish = beginEnglishTranslation();
    setEnglishTranslationFailure(field);
    field.setAttribute('aria-busy', 'true');
    const notification = toast.loading('Translating to English…');
    try {
      const { data, error } = await supabase.functions.invoke('translate-company-text', { body: { empresa_id: companyId, text: original, field: descriptor.slice(0, 160) } });
      if (error || typeof data?.text !== 'string') throw new Error('Translation failed');
      // Never replace newer typing, an unmounted field, or text from another company.
      if (!field.isConnected || field.value !== original || localStorage.getItem('empresa_atual_id') !== companyId) return;
      lastTranslation.current = { companyId, text: data.text, descriptor };
      if (data.text === original) return;
      field.value = data.text;
      const onChange = latestOnChange.current;
      if (onChange) onChange({ target: field, currentTarget: field, type: 'change' } as ChangeEvent<TextField>);
      else field.dispatchEvent(new Event('input', { bubbles: true }));
    } catch {
      if (field.isConnected && field.value === original) setEnglishTranslationFailure(field, original);
      toast.error('Translation unavailable. Your text was kept. Leave the field again to retry before saving.');
    } finally {
      field.removeAttribute('aria-busy');
      toast.dismiss(notification);
      finish();
    }
  }, [context?.language]);
}
