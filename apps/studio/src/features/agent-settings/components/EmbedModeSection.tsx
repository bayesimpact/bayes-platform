import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@bayes-platform/app-ui/components/field"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import {
  DOCUMENT_TAG_FILTER_VARIABLE,
  EMBED_INTEGRATION_MODES,
  type EmbedIntegrationModeDto,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { EmbedCopyField } from "./EmbedCopyField"
import { SettingsSection } from "./SettingsSection"

/**
 * The attribute that gives a widget's conversations their variables, the id of the document tag
 * among them, as the Sources tab lists it.
 */
const variablesExample = `data-variables='{"${DOCUMENT_TAG_FILTER_VARIABLE}":"<tag id>"}'`

/** How each way to integrate an agent is named and explained. */
const MODE_TEXTS = {
  widget: {
    label: msg({ message: "Widget", comment: "A way to integrate an agent: the platform's chat" }),
    description: msg`Our chat, in a frame on your site or on a public page. No development.`,
  },
  api: {
    label: msg({ message: "API", comment: "A way to integrate an agent: its public API" }),
    description: msg`Your own chat interface, which calls the public API.`,
  },
} satisfies Record<
  EmbedIntegrationModeDto,
  { label: MessageDescriptor; description: MessageDescriptor }
>

export type EmbedModeSectionProps = {
  agentName: string
  mode: EmbedIntegrationModeDto
  /** What the person copies for each mode: the widget's script tag, the API's base URL. */
  links: { snippet: string; apiBaseUrl: string }
  /** The pages of the help center about each mode: none without a help center. */
  widgetGuideUrl: string | null
  apiReferenceUrl: string | null
  isDisabled: boolean
  onModeChange: (mode: EmbedIntegrationModeDto) => void
}

/**
 * How an agent reaches its users outside the platform: the platform's widget, or a chat its
 * owner builds on the public API. Each mode shows what to copy to use it, and its guide.
 */
export function EmbedModeSection({
  agentName,
  mode,
  links,
  widgetGuideUrl,
  apiReferenceUrl,
  isDisabled,
  onModeChange,
}: EmbedModeSectionProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  return (
    <SettingsSection
      title={<Trans>Integration mode</Trans>}
      description={
        <Trans>
          How {agentName} reaches its users. The mode also says who checks the allowed sites.
        </Trans>
      }
    >
      <RadioGroup
        aria-label={t`Integration mode`}
        value={mode}
        disabled={isDisabled}
        onValueChange={(value) => {
          const picked = EMBED_INTEGRATION_MODES.find((candidate) => candidate === value)
          if (picked) onModeChange(picked)
        }}
        className="gap-3"
      >
        {EMBED_INTEGRATION_MODES.map((candidate) => (
          <FieldLabel key={candidate} htmlFor={`${id}-${candidate}`}>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{i18n._(MODE_TEXTS[candidate].label)}</FieldTitle>
                <FieldDescription>{i18n._(MODE_TEXTS[candidate].description)}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={candidate} id={`${id}-${candidate}`} />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
      {mode === "widget" ? (
        <>
          <Field>
            <FieldLabel>
              <Trans>Script tag</Trans>
            </FieldLabel>
            <FieldDescription>
              {t`Paste this <script> tag before the closing </body> tag on each page where the chat widget must appear.`}
            </FieldDescription>
            <EmbedCopyField
              label={t`Script tag`}
              copyLabel={t`Copy the snippet`}
              text={links.snippet}
              isMultiline
            />
            <p className="text-xs text-muted-foreground">
              {t`Optional attributes: data-color="#2563eb" (button color), data-locale="fr" (widget language), data-display-mode="drawer" (side panel instead of bubble), data-hint="Need help?" (tooltip shown on load and hover).`}
            </p>
            <p className="text-xs text-muted-foreground">
              {t({
                message: `${variablesExample} gives the session variables each conversation opens with, such as the id of the tag of the conversation scope, which the Sources tab lists.`,
                comment: "The code at the start is an HTML attribute: it stays as it is",
              })}
            </p>
          </Field>
          {widgetGuideUrl ? (
            <ExternalLink href={widgetGuideUrl} className="self-start text-sm font-medium">
              <Trans>Read the widget guide</Trans>
            </ExternalLink>
          ) : null}
        </>
      ) : (
        <>
          <Field>
            <FieldLabel>
              <Trans>Base URL</Trans>
            </FieldLabel>
            <FieldDescription>
              <Trans>
                Every route of the API starts with this URL. It contains the embed token of this
                agent.
              </Trans>
            </FieldDescription>
            <EmbedCopyField
              label={t`Base URL`}
              copyLabel={t`Copy the base URL of the public API`}
              text={links.apiBaseUrl}
            />
          </Field>
          {apiReferenceUrl ? (
            <ExternalLink href={apiReferenceUrl} className="self-start text-sm font-medium">
              <Trans>Read the API reference</Trans>
            </ExternalLink>
          ) : null}
        </>
      )}
    </SettingsSection>
  )
}
