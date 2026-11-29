'use client';
import { createContext, useCallback, useContext } from 'react';
import type { ClientLanguage } from '../lib/client-language';
import { uiText } from '../lib/ui-text';
const LanguageContext = createContext<ClientLanguage>('ru');
export function UiLanguage({ language, children }: { language: ClientLanguage; children: React.ReactNode }) {
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}
export function useUiLanguage() { return useContext(LanguageContext); }
export function useUiText() {
  const language = useUiLanguage();
  return useCallback((text: string) => uiText(language, text), [language]);
}
