import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { EMBED_BANNER_TEXT_MAX_LENGTH } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import type { EmbedFormValues } from "../embed-form"
import { SettingsSection } from "./SettingsSection"

/** What the widget and the public page show of an agent, which the person sets. */
type EmbedAppearance = Pick<EmbedFormValues, "title" | "logoUrl" | "primaryColor" | "bannerText">

export type EmbedAppearanceSectionProps = {
  agentName: string
  values: EmbedAppearance
  isDisabled: boolean
  onChange: (changes: Partial<EmbedAppearance>) => void
}

/** How an agent's widget and public page look: their title, logo, colour and notice. */
export function EmbedAppearanceSection({
  agentName,
  values,
  isDisabled,
  onChange,
}: EmbedAppearanceSectionProps) {
  const { t } = useLingui()
  const id = useId()
  return (
    <SettingsSection
      title={<Trans comment="How an agent's widget and public page look">Appearance</Trans>}
      description={<Trans>Shown in the header of the widget and of the public page.</Trans>}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${id}-title`}>
            <Trans>Widget title</Trans>
          </FieldLabel>
          <FieldDescription>
            <Trans>Title shown in the chat header. Defaults to {agentName} when left empty.</Trans>
          </FieldDescription>
          <Input
            id={`${id}-title`}
            value={values.title}
            placeholder={agentName}
            disabled={isDisabled}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-logo`}>
            <Trans>Logo URL</Trans>
          </FieldLabel>
          <FieldDescription>
            <Trans>URL of the logo image shown in the chat header.</Trans>
          </FieldDescription>
          <Input
            id={`${id}-logo`}
            type="url"
            value={values.logoUrl}
            placeholder="https://example.com/logo.png"
            disabled={isDisabled}
            onChange={(event) => onChange({ logoUrl: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-color`}>
            <Trans>Brand color</Trans>
          </FieldLabel>
          <FieldDescription>
            <Trans>
              Primary color used in the chat widget header. Enter a hex value (e.g. #2563eb).
            </Trans>
          </FieldDescription>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={t`Pick the brand color`}
              value={values.primaryColor || "#000000"}
              disabled={isDisabled}
              className="h-9 w-10 cursor-pointer rounded border border-input p-0.5"
              onChange={(event) => onChange({ primaryColor: event.target.value })}
            />
            <Input
              id={`${id}-color`}
              className="font-mono"
              value={values.primaryColor}
              placeholder="#000000"
              disabled={isDisabled}
              onChange={(event) => onChange({ primaryColor: event.target.value })}
            />
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-banner`}>
            <Trans>Banner text</Trans>
          </FieldLabel>
          <FieldDescription>
            <Trans>
              Optional notice pinned above the conversation, on the public page and in the widget.
              Use it to state the context, such as a test version or the intended audience.
            </Trans>
          </FieldDescription>
          <Textarea
            id={`${id}-banner`}
            rows={2}
            maxLength={EMBED_BANNER_TEXT_MAX_LENGTH}
            value={values.bannerText}
            placeholder={t`Test version, for the pilot team only`}
            disabled={isDisabled}
            onChange={(event) => onChange({ bannerText: event.target.value })}
          />
        </Field>
      </FieldGroup>
    </SettingsSection>
  )
}
