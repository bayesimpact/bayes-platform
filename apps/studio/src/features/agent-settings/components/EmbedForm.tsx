import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import {
  type AgentParamsDto,
  EMBED_BANNER_TEXT_MAX_LENGTH,
  type EmbedConfigOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { toast } from "sonner"
import { appConfig } from "@/app/config"
import { useUpdateEmbedConfig } from "../api/mutations"
import { embedConfigOf, embedFormValuesOf, embedLinksOf, helpPageUrlOf } from "../embed-form"
import { useLiveDraft } from "../hooks/use-live-draft"
import { EmbedCopyField } from "./EmbedCopyField"
import { LiveSettingsSection } from "./LiveSettingsSection"
import { SettingsSection } from "./SettingsSection"

export type EmbedFormProps = {
  agent: AgentParamsDto
  agentName: string
  config: EmbedConfigOutputDto
  isDisabled: boolean
}

/**
 * How an agent is embedded outside the platform, in the sections of the Studio of apps/web:
 * whether it is, how its widget looks, the widget on a website with the sites that may show it,
 * its public page, and its public API. It is not part of the draft: nothing is saved until the
 * person saves, and a save applies at once. The panel keeps what is not saved yet
 * (`useLiveDraft`), so it outlives the tab.
 */
export function EmbedForm({ agent, agentName, config, isDisabled }: EmbedFormProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const {
    value: values,
    hasChanges,
    setValue: setValues,
    reset,
  } = useLiveDraft("embed", embedFormValuesOf(config))
  const update = useUpdateEmbedConfig(agent, reset)
  // Where the widget calls the platform from: the origin of the embed bundle.
  const embedOrigin = appConfig.agentEmbedUrl ?? window.location.origin
  const links = embedLinksOf(config.embedToken, embedOrigin, window.location.origin)
  // The help center documents the widget and the API: without one, the links are left out.
  const widgetGuideUrl = helpPageUrlOf(appConfig.helpCenterUrl, i18n.locale, "agent-embed")
  const apiReferenceUrl = helpPageUrlOf(appConfig.helpCenterUrl, i18n.locale, "public-chat-api")
  const set = (changes: Partial<typeof values>) => setValues({ ...values, ...changes })

  const handleSave = () =>
    update.mutate(embedConfigOf(values), {
      onSuccess: () => toast.success(t`Embed config updated successfully`),
      onError: () => toast.error(t`Failed to update embed config`),
    })

  return (
    <LiveSettingsSection
      hasChanges={hasChanges}
      isSaving={update.isPending}
      isValid
      hasFailed={update.isError}
      isDisabled={isDisabled}
      onSave={handleSave}
      onReset={reset}
    >
      <SettingsSection
        title={<Trans>Enable embed</Trans>}
        description={
          <Trans>
            Makes {agentName} available outside the platform: the widget, the public page and the
            public API. When off, all three stop working.
          </Trans>
        }
        action={
          <Switch
            aria-label={t`Enable embed`}
            checked={values.isEnabled}
            disabled={isDisabled}
            onCheckedChange={(isEnabled) => set({ isEnabled })}
          />
        }
      />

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
              <Trans>
                Title shown in the chat header. Defaults to {agentName} when left empty.
              </Trans>
            </FieldDescription>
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
            <FieldDescription>
              <Trans>URL of the logo image shown in the chat header.</Trans>
            </FieldDescription>
            <Input
              id={`${id}-logo`}
              type="url"
              value={values.logoUrl}
              placeholder="https://example.com/logo.png"
              disabled={isDisabled}
              onChange={(event) => set({ logoUrl: event.target.value })}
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
                onChange={(event) => set({ primaryColor: event.target.value })}
              />
              <Input
                id={`${id}-color`}
                className="font-mono"
                value={values.primaryColor}
                placeholder="#000000"
                disabled={isDisabled}
                onChange={(event) => set({ primaryColor: event.target.value })}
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
              onChange={(event) => set({ bannerText: event.target.value })}
            />
          </Field>
        </FieldGroup>
      </SettingsSection>

      <SettingsSection
        title={<Trans>Widget on a website</Trans>}
        description={t`Paste this <script> tag before the closing </body> tag on each page where the chat widget must appear.`}
      >
        <EmbedCopyField
          label={t`Widget on a website`}
          copyLabel={t`Copy the snippet`}
          text={links.snippet}
          isMultiline
        />
        <p className="text-xs text-muted-foreground">
          {t`Optional attributes: data-color="#2563eb" (button color), data-locale="fr" (widget language), data-display-mode="drawer" (side panel instead of bubble), data-hint="Need help?" (tooltip shown on load and hover).`}
        </p>
        <Field>
          <FieldLabel htmlFor={`${id}-origins`}>
            <Trans>Allowed origins</Trans>
          </FieldLabel>
          <FieldDescription>
            <Trans>
              Leave empty for now. The widget calls the platform from {embedOrigin}, not from your
              website: a list without this address blocks the widget. The check of the website that
              shows the widget is not available yet.
            </Trans>
          </FieldDescription>
          <Input
            id={`${id}-origins`}
            value={values.allowedOrigins}
            placeholder="https://app.example.com, https://staging.example.com"
            disabled={isDisabled}
            onChange={(event) => set({ allowedOrigins: event.target.value })}
          />
        </Field>
        {widgetGuideUrl ? (
          <ExternalLink href={widgetGuideUrl} className="self-start text-sm font-medium">
            <Trans>Read the widget guide</Trans>
          </ExternalLink>
        ) : null}
      </SettingsSection>

      <SettingsSection
        title={<Trans>Public page</Trans>}
        description={
          <Trans>
            Share this link, or a QR code of it, to make {agentName} available without a host
            website.
          </Trans>
        }
      >
        <EmbedCopyField
          label={t`Public page`}
          copyLabel={t`Copy the link of the public page`}
          text={links.publicPage}
        />
        <p className="text-xs text-muted-foreground">
          {t`The page only works while embedding is enabled. Add &locale=fr to force the language.`}
        </p>
      </SettingsSection>

      <SettingsSection
        title={<Trans>Public API</Trans>}
        description={
          <Trans>
            To build your own chat interface, call the API directly instead of using the widget.
          </Trans>
        }
      >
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
      </SettingsSection>
    </LiveSettingsSection>
  )
}
