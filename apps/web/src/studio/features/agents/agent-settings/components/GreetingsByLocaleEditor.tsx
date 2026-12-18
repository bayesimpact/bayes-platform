import {
  GREETING_LANGUAGES,
  GREETING_LOCALE_PATTERN,
  GREETING_MESSAGE_MAX_LENGTH,
} from "@bayes-platform/api-contracts"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@bayes-platform/ui/shad/command"
import { Label } from "@bayes-platform/ui/shad/label"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/ui/shad/popover"
import { Textarea } from "@bayes-platform/ui/shad/textarea"
import { PlusIcon, XIcon } from "lucide-react"
import { useId, useState } from "react"
import { useTranslation } from "react-i18next"

export type GreetingsByLocale = Record<string, string> | null | undefined

/**
 * The greetings of an agent by page language, under its greeting: none at first, one row per
 * language added. The embedded chat opens with the row of its page's `data-locale`, and with the
 * greeting otherwise.
 */
export function GreetingsByLocaleEditor({
  value,
  onChange,
}: {
  value: GreetingsByLocale
  onChange: (value: Record<string, string> | null) => void
}) {
  const { t, i18n } = useTranslation()
  const id = useId()
  // The language just added, whose field takes the focus as it appears.
  const [addedLocale, setAddedLocale] = useState<string | null>(null)
  const greetings = value ?? {}
  const locales = Object.keys(greetings)
  const languageName = (locale: string) => languageNameOf(locale, i18n.language)

  const setGreeting = (locale: string, text: string) =>
    onChange(Object.fromEntries([...Object.entries(greetings), [locale, text]]))
  const removeGreeting = (locale: string) => {
    const others = Object.entries(greetings).filter(([key]) => key !== locale)
    onChange(others.length > 0 ? Object.fromEntries(others) : null)
  }
  const addGreeting = (locale: string) => {
    setAddedLocale(locale)
    setGreeting(locale, "")
  }

  return (
    <div className="space-y-4">
      {Object.entries(greetings).map(([locale, text]) => {
        const fieldId = `${id}-${locale}`
        return (
          <div key={locale} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={fieldId}>
                {t("agentSettings:props.greetingIn", { language: languageName(locale) })}
                <span className="font-normal text-muted-foreground">
                  {t("agentSettings:props.characterCountWithMax", {
                    current: text.length.toLocaleString(i18n.language),
                    max: GREETING_MESSAGE_MAX_LENGTH.toLocaleString(i18n.language),
                  })}
                </span>
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={t("agentSettings:props.greetingRemoveLanguage", {
                  language: languageName(locale),
                })}
                onClick={() => removeGreeting(locale)}
              >
                <XIcon aria-hidden />
              </Button>
            </div>
            <Textarea
              id={fieldId}
              lang={locale}
              autoFocus={locale === addedLocale}
              className="min-h-16 resize-none font-mono"
              maxLength={GREETING_MESSAGE_MAX_LENGTH}
              value={text}
              onChange={(event) => setGreeting(locale, event.target.value)}
            />
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <LanguagePicker usedLocales={locales} languageName={languageName} onAdd={addGreeting} />
        <p className="text-muted-foreground text-sm">
          {t("agentSettings:props.greetingByLocaleDescription")}
        </p>
      </div>
    </div>
  )
}

/**
 * The button that adds a language: the languages of the platform not used yet, and any code the
 * person types ("pt", "fr-CG").
 */
function LanguagePicker({
  usedLocales,
  languageName,
  onAdd,
}: {
  usedLocales: string[]
  languageName: (locale: string) => string
  onAdd: (locale: string) => void
}) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  const query = search.trim().toLowerCase()
  const shownLanguages = GREETING_LANGUAGES.filter((locale) => !usedLocales.includes(locale))
    .map((locale) => ({ locale, name: languageName(locale) }))
    .filter(
      (language) => language.locale.includes(query) || language.name.toLowerCase().includes(query),
    )
  const typedLocale = normalizeLocale(search)
  const canAddTyped =
    GREETING_LOCALE_PATTERN.test(search.trim()) &&
    !usedLocales.includes(typedLocale) &&
    !shownLanguages.some((language) => language.locale === typedLocale)

  const add = (locale: string) => {
    onAdd(locale)
    setIsOpen(false)
    setSearch("")
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1">
          <PlusIcon className="size-3" aria-hidden />
          {t("agentSettings:props.greetingAddLanguage")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t("agentSettings:props.greetingLanguageSearch")}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            {shownLanguages.length === 0 && !canAddTyped && (
              <CommandEmpty>{t("agentSettings:props.greetingLanguageNone")}</CommandEmpty>
            )}
            {(shownLanguages.length > 0 || canAddTyped) && (
              <CommandGroup>
                {shownLanguages.map((language) => (
                  <CommandItem
                    key={language.locale}
                    value={language.locale}
                    onSelect={() => add(language.locale)}
                  >
                    {language.name}
                    <span className="ml-auto text-muted-foreground text-xs">{language.locale}</span>
                  </CommandItem>
                ))}
                {canAddTyped && (
                  <CommandItem value={`typed-${typedLocale}`} onSelect={() => add(typedLocale)}>
                    <PlusIcon aria-hidden />
                    {t("agentSettings:props.greetingAddLocale", { locale: typedLocale })}
                  </CommandItem>
                )}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** A locale as the API stores it: lowercase, with a hyphen ("fr_CG" gives "fr-cg"). */
function normalizeLocale(locale: string): string {
  return locale.trim().toLowerCase().replace("_", "-")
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
