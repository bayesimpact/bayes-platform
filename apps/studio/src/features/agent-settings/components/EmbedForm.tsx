import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import type { AgentParamsDto, EmbedConfigOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { toast } from "sonner"
import { appConfig } from "@/app/config"
import { useUpdateEmbedConfig } from "../api/mutations"
import { embedConfigOf, embedFormValuesOf, embedLinksOf } from "../embed-form"
import { EmbedCopyField } from "./EmbedCopyField"
import { LiveSaveBar } from "./LiveSaveBar"
import { LiveSettingNotice } from "./LiveSettingNotice"

export type EmbedFormProps = {
  agent: AgentParamsDto
  agentName: string
  config: EmbedConfigOutputDto
  isDisabled: boolean
}

/**
 * How an agent is embedded outside the platform: whether it is, how its widget looks, which
 * sites may show it, and what to copy to show it. It is not part of the draft: nothing is saved
 * until the person saves, and a save applies at once.
 */
export function EmbedForm({ agent, agentName, config, isDisabled }: EmbedFormProps) {
  const { t } = useLingui()
  const id = useId()
  const update = useUpdateEmbedConfig(agent)
  const saved = embedFormValuesOf(config)
  const [values, setValues] = useState(saved)
  const hasChanges = JSON.stringify(values) !== JSON.stringify(saved)
  // Where the widget calls the platform from: the origin of the embed bundle.
  const embedOrigin = appConfig.agentEmbedUrl ?? window.location.origin
  const links = embedLinksOf(config.embedToken, embedOrigin, window.location.origin)
  const set = (changes: Partial<typeof values>) => setValues({ ...values, ...changes })

  const handleSave = () =>
    update.mutate(embedConfigOf(values), {
      onSuccess: (next) => {
        setValues(embedFormValuesOf(next))
        toast.success(t`Embed config updated successfully`)
      },
    })

  return (
    <div className="flex flex-col gap-4">
      <LiveSettingNotice />
      <FieldGroup>
        <Field orientation="horizontal">
          <Checkbox
            id={`${id}-enabled`}
            checked={values.isEnabled}
            disabled={isDisabled}
            onCheckedChange={(isChecked) => set({ isEnabled: isChecked === true })}
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor={`${id}-enabled`} className="font-normal">
              <Trans>Enable embed</Trans>
            </FieldLabel>
            <FieldDescription>
              <Trans>
                Makes {agentName} available outside the platform: the widget, the public page and
                the public API. When off, all three stop working.
              </Trans>
            </FieldDescription>
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-title`}>
            <Trans>Widget title</Trans>
          </FieldLabel>
          <Input
            id={`${id}-title`}
            value={values.title}
            placeholder={agentName}
            disabled={isDisabled}
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-logo`}>
            <Trans>Logo URL</Trans>
          </FieldLabel>
          <Input
            id={`${id}-logo`}
            type="url"
            value={values.logoUrl}
            disabled={isDisabled}
            onChange={(event) => set({ logoUrl: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-color`}>
            <Trans>Brand color</Trans>
          </FieldLabel>
          <Input
            id={`${id}-color`}
            value={values.primaryColor}
            placeholder="#6d28d9"
            disabled={isDisabled}
            onChange={(event) => set({ primaryColor: event.target.value })}
          />
          <FieldDescription>
            <Trans>
              Primary color used in the chat widget header. Enter a hex value (e.g. #2563eb).
            </Trans>
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-banner`}>
            <Trans>Banner text</Trans>
          </FieldLabel>
          <Textarea
            id={`${id}-banner`}
            rows={2}
            value={values.bannerText}
            disabled={isDisabled}
            onChange={(event) => set({ bannerText: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-origins`}>
            <Trans>Allowed origins</Trans>
          </FieldLabel>
          <Textarea
            id={`${id}-origins`}
            rows={3}
            value={values.allowedOrigins}
            placeholder="https://www.example.org"
            disabled={isDisabled}
            onChange={(event) => set({ allowedOrigins: event.target.value })}
          />
          <FieldDescription>
            <Trans>
              Leave empty for now. The widget calls the platform from {embedOrigin}, not from your
              website: a list without this address blocks the widget. The check of the website that
              shows the widget is not available yet.
            </Trans>
          </FieldDescription>
        </Field>
        <EmbedCopyField
          label={<Trans>Widget on a website</Trans>}
          copyLabel={t`Copy the snippet`}
          description={t`Paste this <script> tag before the closing </body> tag on each page where the chat widget must appear.`}
          text={links.snippet}
        />
        <EmbedCopyField
          label={<Trans>Public page</Trans>}
          copyLabel={t`Copy the link of the public page`}
          description={
            <Trans>
              Share this link, or a QR code of it, to make {agentName} available without a host
              website.
            </Trans>
          }
          text={links.publicPage}
        />
        <EmbedCopyField
          label={<Trans>Base URL</Trans>}
          copyLabel={t`Copy the base URL of the public API`}
          description={
            <Trans>
              Every route of the API starts with this URL. It contains the embed token of this
              agent.
            </Trans>
          }
          text={links.apiBaseUrl}
        />
      </FieldGroup>
      {isDisabled ? null : (
        <LiveSaveBar
          hasChanges={hasChanges}
          isSaving={update.isPending}
          isValid
          hasFailed={update.isError}
          onSave={handleSave}
          onReset={() => setValues(saved)}
        />
      )}
    </div>
  )
}
