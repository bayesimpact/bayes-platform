import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { GREETING_MESSAGE_MAX_LENGTH } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { useId, useState } from "react"
import {
  availableGreetingLanguages,
  isGreetingLocale,
  languageNameOf,
  normalizeGreetingLocale,
  withGreeting,
  withoutGreeting,
} from "../greeting-languages"
import { AddItemPicker } from "./AddItemPicker"

export type GreetingsByLocaleFieldsProps = {
  /** The greeting of each page language added, keyed by locale. */
  value: Record<string, string>
  onChange: (value: Record<string, string>) => void
  isDisabled: boolean
}

/**
 * The greetings of an agent by page language, under its greeting: none at first, one field per
 * language added. The embedded chat opens with the one of its page's `data-locale`, and with the
 * greeting otherwise.
 */
export function GreetingsByLocaleFields({
  value,
  onChange,
  isDisabled,
}: GreetingsByLocaleFieldsProps) {
  const { i18n, t } = useLingui()
  const id = useId()
  // The language just added, whose field takes the focus as it appears.
  const [addedLocale, setAddedLocale] = useState<string | null>(null)
  const locales = Object.keys(value)
  const numbers = new Intl.NumberFormat(i18n.locale)
  const max = numbers.format(GREETING_MESSAGE_MAX_LENGTH)
  const nameOf = (locale: string) => languageNameOf(locale, i18n.locale)

  const add = (code: string) => {
    const locale = normalizeGreetingLocale(code)
    setAddedLocale(locale)
    onChange(withGreeting(value, locale, ""))
  }
  const remove = (locale: string) => onChange(withoutGreeting(value, locale))

  return (
    <div className="flex flex-col gap-4">
      {Object.entries(value).map(([locale, text]) => {
        const current = numbers.format(text.length)
        const language = nameOf(locale)
        return (
          <Field key={locale}>
            <div className="flex items-center gap-2">
              <FieldLabel htmlFor={`${id}-${locale}`}>
                <Trans>Greeting · {language}</Trans>
              </FieldLabel>
              <span className="text-sm text-muted-foreground">
                <Trans>
                  {current} / {max} characters
                </Trans>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="ml-auto"
                disabled={isDisabled}
                aria-label={t`Remove the greeting in ${language}`}
                onClick={() => remove(locale)}
              >
                <XIcon aria-hidden />
              </Button>
            </div>
            <Textarea
              id={`${id}-${locale}`}
              lang={locale}
              autoFocus={locale === addedLocale}
              className="min-h-16 resize-none font-mono"
              maxLength={GREETING_MESSAGE_MAX_LENGTH}
              disabled={isDisabled}
              value={text}
              onChange={(event) => onChange(withGreeting(value, locale, event.target.value))}
            />
          </Field>
        )
      })}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <AddItemPicker
          label={<Trans>Add a language</Trans>}
          searchPlaceholder={t`Language or code (fr-CG)`}
          emptyText={<Trans>No language found</Trans>}
          items={availableGreetingLanguages(locales, i18n.locale)}
          isDisabled={isDisabled}
          onAdd={add}
          onCreate={add}
          canCreate={(code) =>
            isGreetingLocale(code) && !locales.includes(normalizeGreetingLocale(code))
          }
        />
        <FieldDescription>
          <Trans>
            The embedded chat opens with the greeting in its page's language (data-locale), and with
            the greeting above otherwise.
          </Trans>
        </FieldDescription>
      </div>
    </div>
  )
}
