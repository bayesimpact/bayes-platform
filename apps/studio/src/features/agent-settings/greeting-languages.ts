import { GREETING_LANGUAGES, GREETING_LOCALE_PATTERN } from "@bayes-platform/studio-contracts"

/** A locale as the API stores it: lowercase, with a hyphen ("fr_CG" gives "fr-cg"). */
export function normalizeGreetingLocale(locale: string): string {
  return locale.trim().toLowerCase().replace("_", "-")
}

/** Whether a typed code can name a page language ("pt", "fr-CG"). */
export function isGreetingLocale(locale: string): boolean {
  return GREETING_LOCALE_PATTERN.test(locale.trim())
}

/** The name of a language in the person's language ("fr-cg" gives "Français (Congo)"), or its code. */
export function languageNameOf(locale: string, displayLanguage: string): string {
  try {
    const name = new Intl.DisplayNames([displayLanguage], { type: "language" }).of(locale)
    if (!name || name.toLowerCase() === locale.toLowerCase()) return locale
    return name.charAt(0).toLocaleUpperCase(displayLanguage) + name.slice(1)
  } catch {
    return locale
  }
}

/** The languages of the platform a greeting can still be added for, by their name. */
export function availableGreetingLanguages(usedLocales: string[], displayLanguage: string) {
  return GREETING_LANGUAGES.filter((locale) => !usedLocales.includes(locale)).map((locale) => ({
    id: locale,
    label: languageNameOf(locale, displayLanguage),
  }))
}

/** The greetings with the one of a locale set, a locale just added holding "". */
export function withGreeting(
  greetings: Record<string, string>,
  locale: string,
  text: string,
): Record<string, string> {
  return Object.fromEntries([...Object.entries(greetings), [locale, text]])
}

/** The greetings without the one of a locale. */
export function withoutGreeting(
  greetings: Record<string, string>,
  locale: string,
): Record<string, string> {
  return Object.fromEntries(Object.entries(greetings).filter(([key]) => key !== locale))
}
