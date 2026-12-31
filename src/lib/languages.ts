import { LANGUAGES } from './packs.ts';

const names = new Intl.DisplayNames(['en'], { type: 'language' });
/** Missing from the browsers' own lists. */
const OTHERS: Record<string, string> = { afb: 'Arabic (Gulf)', apc: 'Arabic (Levant)' };
export interface Language { tag: string; name: string; engine: string; pack: string }
export const languages: Language[] = LANGUAGES
  .map(([tag, engine, pack]) => ({ tag, engine, pack, name: OTHERS[tag] ?? names.of(tag) ?? tag }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export const findLanguage = (tag: string | undefined) => languages.find((l) => l.tag === tag);

/** Best match for the browser's languages, English otherwise. */
export function guessLanguage(preferred: readonly string[]): Language {
  for (const p of preferred) {
    const locale = new Intl.Locale(p).maximize();
    const match = findLanguage(p) ?? findLanguage(`${locale.language}-${locale.script}`) ?? findLanguage(locale.language);
    if (match) return match;
  }
  return findLanguage('en')!;
}
