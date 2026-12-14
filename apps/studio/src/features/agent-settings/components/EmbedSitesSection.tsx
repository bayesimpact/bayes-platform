import { Field, FieldDescription, FieldError } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import type { EmbedIntegrationModeDto } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { SettingsSection } from "./SettingsSection"
import { SettingsWarning } from "./SettingsWarning"

/** What the list of sites does in each mode: who it filters, and what an empty or a filled one means. */
const SITES_TEXTS = {
  widget: {
    section: msg`The sites that may show the widget. The visitor's browser refuses to show it anywhere else.`,
    empty: msg`Empty list: any site can show the widget.`,
    filled: msg`Only these sites can show the widget.`,
  },
  api: {
    section: msg`The sites whose pages may call the API from a browser.`,
    empty: msg`Empty list: any page can call the API.`,
    filled: msg`Only the pages of these sites can call the API. For a mobile app or a server, leave the list empty: their calls carry no site address.`,
  },
} satisfies Record<
  EmbedIntegrationModeDto,
  { section: MessageDescriptor; empty: MessageDescriptor; filled: MessageDescriptor }
>

export type EmbedSitesSectionProps = {
  mode: EmbedIntegrationModeDto
  /** The sites as the person types them, one per line. */
  value: string
  /** The entries a save was just refused for: none once the person edits the list. */
  refusedSites: string[]
  isDisabled: boolean
  onChange: (value: string) => void
}

/**
 * The sites allowed to use an agent: those that may show its widget, or those whose pages may
 * call its API. Under the list, what it does as it stands, or the entries that are no site
 * address once a save was refused for them.
 */
export function EmbedSitesSection({
  mode,
  value,
  refusedSites,
  isDisabled,
  onChange,
}: EmbedSitesSectionProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const texts = SITES_TEXTS[mode]
  const isRefused = refusedSites.length > 0
  const entries = refusedSites.join(", ")
  return (
    <SettingsSection title={<Trans>Allowed sites</Trans>} description={i18n._(texts.section)}>
      <Field data-invalid={isRefused}>
        <FieldDescription id={`${id}-format`}>
          <Trans>One address per line, such as https://www.example.org, with no path.</Trans>
        </FieldDescription>
        <Textarea
          aria-label={t`Allowed sites`}
          aria-describedby={`${id}-format`}
          aria-invalid={isRefused}
          rows={3}
          className="font-mono text-xs md:text-xs"
          value={value}
          placeholder={"https://www.example.org\nhttps://app.example.org"}
          disabled={isDisabled}
          onChange={(event) => onChange(event.target.value)}
        />
        {isRefused ? (
          <FieldError>
            <Trans>
              Not a site address: {entries}. Write each one as https://www.example.org, with no
              path.
            </Trans>
          </FieldError>
        ) : (
          <p className="text-sm">{i18n._(value.trim() ? texts.filled : texts.empty)}</p>
        )}
      </Field>
      {/* The list only binds browsers: a script or a server writes the origin it wants. */}
      {mode === "api" ? (
        <SettingsWarning>
          <Trans>
            This filter is a first level of security. It is not infallible: a script or a server can
            get around it.
          </Trans>
        </SettingsWarning>
      ) : null}
    </SettingsSection>
  )
}
