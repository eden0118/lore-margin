import {en} from './locales/en';

export type Language = 'zh-TW' | 'en';
export type LanguagePreference = 'auto' | Language;
let current: Language = 'zh-TW';
const listeners = new Set<() => void>();

export function languagePreference(value: unknown): LanguagePreference {
  return value === 'zh-TW' || value === 'en' ? value : 'auto';
}
export function resolveLanguage(preference: LanguagePreference, hostLanguage: string): Language {
  return preference === 'auto' ? (/^zh(?:[-_]|$)/i.test(hostLanguage) ? 'zh-TW' : 'en') : preference;
}
export function language(): Language { return current; }
export function setLanguage(preference: LanguagePreference, hostLanguage: string): void {
  const next = resolveLanguage(preference, hostLanguage);
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}
export function onLanguageChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** Only interface message keys enter here. User content is passed as opaque parameters. */
export function t(key: string, values: readonly unknown[] = []): string {
  const message = current === 'en' ? en[key] ?? key : key;
  return message.replace(/\{(\d+)\}/g, (token, index: string) =>
    Number(index) < values.length ? String(values[Number(index)]) : token);
}
