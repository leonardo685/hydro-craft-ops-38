import { useOptionalLanguage } from '@/contexts/LanguageContext';
import { companyUiText } from '@/lib/company-ui-text';
export { companyUiText, companyUiFormat } from '@/lib/company-ui-text';
/** Static application copy follows the active company; proper-name data is never passed here. */
export function CompanyText({ text }: { text: string }) {
  const context = useOptionalLanguage();
  return <>{companyUiText(text, context?.language)}</>;
}
