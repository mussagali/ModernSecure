import type { ClientLanguage } from './client-language';
import { kazakhUi } from './ui-translations';

/** Translate product copy, never arbitrary messages, filenames or legal document bodies. */
export function uiText(language: ClientLanguage, text: string): string {
  if (language !== 'kk') return text;
  const key = text.trim();
  const translation = kazakhUi[key];
  if (translation) return text.replace(key, translation);
  return text;
}
