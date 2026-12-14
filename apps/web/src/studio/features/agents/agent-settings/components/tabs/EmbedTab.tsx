import { Alert, AlertDescription } from "@bayes-platform/ui/shad/alert"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@bayes-platform/ui/shad/field"
import { Input } from "@bayes-platform/ui/shad/input"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/ui/shad/radio-group"
import { Switch } from "@bayes-platform/ui/shad/switch"
import { Textarea } from "@bayes-platform/ui/shad/textarea"
import { CheckIcon, CopyIcon, ExternalLinkIcon, TriangleAlertIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  selectCurrentAgentData,
  selectCurrentAgentId,
} from "@/common/features/agents/agents.selectors"
import { useMount } from "@/common/hooks/use-mount"
import { useCurrentId, useValue } from "@/common/hooks/use-value"
import { AsyncRoute } from "@/common/routes/AsyncRoute"
import { ADS } from "@/common/store/async-data-status"
import { useAppDispatch, useAppSelector } from "@/common/store/hooks"
import { runtimeConfig } from "@/config/runtime-config"
import { useReportDirty } from "@/studio/features/agents/agent-settings/components/agent-tab-form.shared"
import { AgentTabSectionHeader } from "@/studio/features/agents/agent-settings/components/tabs/AgentTabSectionHeader"
import {
  parseAllowedOriginsText,
  toHelpPageUrl,
  toPublicApiOrigin,
} from "@/studio/features/agents/agent-settings/components/tabs/embed-tab.helpers"
import type {
  AgentEmbedConfig,
  EmbedIntegrationMode,
} from "../../../../agent-embed-configs/agent-embed-configs.models"
import { selectAgentEmbedConfig } from "../../../../agent-embed-configs/agent-embed-configs.selectors"
import { agentEmbedConfigsActions } from "../../../../agent-embed-configs/agent-embed-configs.slice"
import { LiveSettingsSection } from "../LiveSettingsSection"

const FORM_ID = "agent-embed-form"

type EmbedFormState = {
  isEnabled: boolean
  integrationMode: EmbedIntegrationMode
  /** One site per line, as the admin types them. */
  allowedOriginsText: string
  isPublicPageEnabled: boolean
  title: string
  logoUrl: string
  primaryColor: string
  bannerText: string
}

function toFormState(config: AgentEmbedConfig): EmbedFormState {
  return {
    isEnabled: config.isEnabled,
    integrationMode: config.integrationMode,
    allowedOriginsText: config.allowedOrigins.join("\n"),
    isPublicPageEnabled: config.isPublicPageEnabled,
    title: config.title ?? "",
    logoUrl: config.logoUrl ?? "",
    primaryColor: config.primaryColor ?? "",
    bannerText: config.bannerText ?? "",
  }
}

const emptyFormState: EmbedFormState = {
  isEnabled: false,
  integrationMode: "widget",
  allowedOriginsText: "",
  isPublicPageEnabled: false,
  title: "",
  logoUrl: "",
  primaryColor: "",
  bannerText: "",
}

const INTEGRATION_MODES: EmbedIntegrationMode[] = ["widget", "api"]

type CopyTarget = "snippet" | "publicPage" | "apiBaseUrl"

type EmbedTabProps = {
  onDirtyChange: (dirty: boolean) => void
}

/**
 * How the agent is integrated outside the platform: the platform's widget or the partner's own
 * chat on the public API, the sites allowed to use it, and the public page. The configuration
 * is not part of the draft: a save applies it at once.
 */
export function EmbedTab({ onDirtyChange }: EmbedTabProps) {
  const agentId = useCurrentId(selectCurrentAgentId)
  const config = useAppSelector(selectAgentEmbedConfig)

  useMount({ actions: agentEmbedConfigsActions, refreshOn: [agentId] })

  if (ADS.isFulfilled(config)) return <WithData onDirtyChange={onDirtyChange} />

  // The loading or the error of the configuration.
  return <AsyncRoute data={[config]}>{null}</AsyncRoute>
}

function WithData({ onDirtyChange }: EmbedTabProps) {
  const { t, i18n } = useTranslation()
  const dispatch = useAppDispatch()
  const agent = useValue(selectCurrentAgentData)
  const config = useValue(selectAgentEmbedConfig)

  const { copied, copy } = useCopied<CopyTarget>()
  const [form, setForm] = useState<EmbedFormState>(emptyFormState)
  // The entries of the last refused save that are not a site address.
  const [invalidOrigins, setInvalidOrigins] = useState<string[]>([])

  useEffect(() => {
    if (config) setForm(toFormState(config))
    setInvalidOrigins([])
  }, [config])

  const isDirty = config ? JSON.stringify(form) !== JSON.stringify(toFormState(config)) : false
  useReportDirty(isDirty, onDirtyChange)

  const isWidget = form.integrationMode === "widget"
  const hasAllowedOrigins = form.allowedOriginsText.trim().length > 0

  const embedBaseUrl = runtimeConfig.agentWidgetUrl ?? window.location.origin
  const embedSnippet = config
    ? `<script src="${embedBaseUrl}/launcher.js" data-token="${config.embedToken}"></script>`
    : ""
  // Standalone hosted page: the same chat, served full-screen at a shareable URL (link or QR code).
  const publicPageUrl = config
    ? `${embedBaseUrl}/index.html?embedToken=${config.embedToken}&displayMode=drawer`
    : ""
  const apiBaseUrl = config
    ? `${toPublicApiOrigin(runtimeConfig.apiUrl)}/public/v1/agents/${config.embedToken}`
    : ""
  // The help center documents the widget and the API; without one, the links are hidden.
  const widgetGuideUrl = toHelpPageUrl(runtimeConfig.helpCenterUrl, i18n.language, "agent-embed")
  const apiReferenceUrl = toHelpPageUrl(
    runtimeConfig.helpCenterUrl,
    i18n.language,
    "public-chat-api",
  )

  const copyTexts: Record<CopyTarget, string> = {
    snippet: embedSnippet,
    publicPage: publicPageUrl,
    apiBaseUrl,
  }

  const handleCopy = async (target: CopyTarget) => {
    const text = copyTexts[target]
    if (text) await copy(target, text)
  }

  const handleUpdate = () => {
    // Off, the settings are hidden: a save only turns the integration off and keeps them as saved.
    if (!form.isEnabled && config) {
      dispatch(
        agentEmbedConfigsActions.updateConfig({
          isEnabled: false,
          integrationMode: config.integrationMode,
          allowedOrigins: config.allowedOrigins,
          isPublicPageEnabled: config.isPublicPageEnabled,
          title: config.title,
          logoUrl: config.logoUrl,
          primaryColor: config.primaryColor,
          bannerText: config.bannerText,
        }),
      )
      return
    }
    const { origins, invalid } = parseAllowedOriginsText(form.allowedOriginsText)
    setInvalidOrigins(invalid)
    if (invalid.length > 0) {
      // After the confirmation dialog closed and gave the focus back to the Save button.
      setTimeout(() => document.getElementById("allowed-origins")?.focus(), 300)
      return
    }
    dispatch(
      agentEmbedConfigsActions.updateConfig({
        isEnabled: form.isEnabled,
        integrationMode: form.integrationMode,
        allowedOrigins: origins,
        isPublicPageEnabled: form.isPublicPageEnabled,
        title: form.title.trim() || null,
        logoUrl: form.logoUrl.trim() || null,
        primaryColor: form.primaryColor.trim() || null,
        bannerText: form.bannerText.trim() || null,
      }),
    )
  }

  const copyButton = (target: CopyTarget) => (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={t("actions:copy")}
      onClick={() => handleCopy(target)}
    >
      {copied === target ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
    </Button>
  )

  const allowedOriginsEffect = isWidget
    ? hasAllowedOrigins
      ? t("agentSettings:embed.allowedOriginsEffect.widgetFilled")
      : t("agentSettings:embed.allowedOriginsEffect.widgetEmpty")
    : hasAllowedOrigins
      ? t("agentSettings:embed.allowedOriginsEffect.apiFilled")
      : t("agentSettings:embed.allowedOriginsEffect.apiEmpty")

  return (
    <LiveSettingsSection
      formId={FORM_ID}
      isDirty={isDirty}
      onReset={() => {
        if (config) setForm(toFormState(config))
        setInvalidOrigins([])
      }}
    >
      <form
        id={FORM_ID}
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          handleUpdate()
        }}
      >
        <section className="min-w-0 rounded-lg border p-4">
          <AgentTabSectionHeader
            title={t("agentSettings:embed.enabledLabel")}
            description={t("agentSettings:embed.enabledDescription", { name: agent.name })}
            action={
              <Switch
                id="embed-enabled"
                aria-label={t("agentSettings:embed.enabledLabel")}
                checked={form.isEnabled}
                onCheckedChange={(isEnabled) => setForm((prev) => ({ ...prev, isEnabled }))}
              />
            }
          />
        </section>

        {/* Off, the integration shows nothing of its settings: they are kept, and come back
            when it is turned on again. */}
        {form.isEnabled && (
          <>
            <section className="min-w-0 space-y-4 rounded-lg border p-4">
              <AgentTabSectionHeader
                title={t("agentSettings:embed.mode.title")}
                description={t("agentSettings:embed.mode.description", { name: agent.name })}
              />
              <RadioGroup
                aria-label={t("agentSettings:embed.mode.title")}
                value={form.integrationMode}
                onValueChange={(value) => {
                  const integrationMode = INTEGRATION_MODES.find((mode) => mode === value)
                  if (integrationMode) setForm((prev) => ({ ...prev, integrationMode }))
                }}
                className="grid gap-3 sm:grid-cols-2"
              >
                {INTEGRATION_MODES.map((mode) => (
                  <FieldLabel key={mode} htmlFor={`embed-mode-${mode}`} className="cursor-pointer">
                    <Field orientation="horizontal">
                      <FieldContent>
                        <FieldTitle>{t(`agentSettings:embed.mode.${mode}.label`)}</FieldTitle>
                        <FieldDescription>
                          {t(`agentSettings:embed.mode.${mode}.description`)}
                        </FieldDescription>
                      </FieldContent>
                      <RadioGroupItem value={mode} id={`embed-mode-${mode}`} />
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>

              {config && isWidget && (
                <Field>
                  <FieldLabel htmlFor="embed-snippet">
                    {t("agentSettings:embed.snippetLabel")}
                  </FieldLabel>
                  <FieldDescription>{t("agentSettings:embed.snippetDescription")}</FieldDescription>
                  <div className="flex gap-2 items-start">
                    <Textarea
                      id="embed-snippet"
                      readOnly
                      value={embedSnippet}
                      rows={2}
                      className="font-mono text-xs resize-none"
                    />
                    {copyButton("snippet")}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("agentSettings:embed.snippetHint")}
                  </p>
                </Field>
              )}
              {config && !isWidget && (
                <Field>
                  <FieldLabel htmlFor="embed-api-base-url">
                    {t("agentSettings:embed.apiBaseUrlLabel")}
                  </FieldLabel>
                  <FieldDescription>
                    {t("agentSettings:embed.apiBaseUrlDescription")}
                  </FieldDescription>
                  <div className="flex gap-2 items-start">
                    <Input
                      id="embed-api-base-url"
                      readOnly
                      value={apiBaseUrl}
                      className="font-mono text-xs"
                    />
                    {copyButton("apiBaseUrl")}
                  </div>
                </Field>
              )}
              {isWidget && widgetGuideUrl && (
                <HelpLink href={widgetGuideUrl} label={t("agentSettings:embed.widgetGuideLink")} />
              )}
              {!isWidget && apiReferenceUrl && (
                <HelpLink
                  href={apiReferenceUrl}
                  label={t("agentSettings:embed.apiReferenceLink")}
                />
              )}
            </section>

            <section className="min-w-0 space-y-4 rounded-lg border p-4">
              <AgentTabSectionHeader
                title={t("agentSettings:embed.allowedOriginsLabel")}
                description={t(
                  isWidget
                    ? "agentSettings:embed.allowedOriginsSection.widget"
                    : "agentSettings:embed.allowedOriginsSection.api",
                  { name: agent.name },
                )}
              />
              <Field data-invalid={invalidOrigins.length > 0}>
                <FieldDescription id="allowed-origins-format">
                  {t("agentSettings:embed.allowedOriginsDescription")}
                </FieldDescription>
                <Textarea
                  id="allowed-origins"
                  aria-label={t("agentSettings:embed.allowedOriginsLabel")}
                  aria-describedby="allowed-origins-format"
                  aria-invalid={invalidOrigins.length > 0}
                  value={form.allowedOriginsText}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, allowedOriginsText: e.target.value }))
                    setInvalidOrigins([])
                  }}
                  placeholder={t("agentSettings:embed.allowedOriginsPlaceholder")}
                  rows={3}
                  className="font-mono text-xs"
                />
                {invalidOrigins.length > 0 ? (
                  <FieldError>
                    {t("agentSettings:embed.allowedOriginsInvalid", {
                      entries: invalidOrigins.join(", "),
                    })}
                  </FieldError>
                ) : (
                  <p className="text-sm">{allowedOriginsEffect}</p>
                )}
              </Field>
              {/* The list only binds browsers: a script or a proxy writes the origin it wants. */}
              {!isWidget && (
                <Alert variant="warning">
                  <TriangleAlertIcon />
                  <AlertDescription>
                    {t("agentSettings:embed.allowedOriginsApiWarning")}
                  </AlertDescription>
                </Alert>
              )}
            </section>

            {isWidget && (
              <section className="min-w-0 space-y-4 rounded-lg border p-4">
                <AgentTabSectionHeader
                  title={t("agentSettings:embed.publicPageLabel")}
                  description={t("agentSettings:embed.publicPageDescription", { name: agent.name })}
                  action={
                    <Switch
                      id="embed-public-page-enabled"
                      aria-label={t("agentSettings:embed.publicPageLabel")}
                      checked={form.isPublicPageEnabled}
                      onCheckedChange={(isPublicPageEnabled) =>
                        setForm((prev) => ({ ...prev, isPublicPageEnabled }))
                      }
                    />
                  }
                />
                {config && form.isPublicPageEnabled && (
                  <>
                    <Alert variant="warning">
                      <TriangleAlertIcon />
                      <AlertDescription>
                        {t("agentSettings:embed.publicPageWarning", { name: agent.name })}
                      </AlertDescription>
                    </Alert>
                    <div className="flex gap-2 items-start">
                      <Input
                        id="embed-public-page-url"
                        aria-label={t("agentSettings:embed.publicPageLabel")}
                        readOnly
                        value={publicPageUrl}
                        className="font-mono text-xs"
                      />
                      {copyButton("publicPage")}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("agentSettings:embed.publicPageHint")}
                    </p>
                  </>
                )}
              </section>
            )}

            {isWidget && (
              <section className="min-w-0 space-y-4 rounded-lg border p-4">
                <AgentTabSectionHeader
                  title={t("agentSettings:embed.appearance.title")}
                  description={t("agentSettings:embed.appearance.description")}
                />
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="embed-title">
                      {t("agentSettings:embed.titleLabel")}
                    </FieldLabel>
                    <FieldDescription>
                      {t("agentSettings:embed.titleDescription", { name: agent.name })}
                    </FieldDescription>
                    <Input
                      id="embed-title"
                      value={form.title}
                      onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder={agent.name}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="embed-logo-url">
                      {t("agentSettings:embed.logoUrlLabel")}
                    </FieldLabel>
                    <FieldDescription>
                      {t("agentSettings:embed.logoUrlDescription")}
                    </FieldDescription>
                    <Input
                      id="embed-logo-url"
                      type="url"
                      value={form.logoUrl}
                      onChange={(e) => setForm((prev) => ({ ...prev, logoUrl: e.target.value }))}
                      placeholder={t("agentSettings:embed.logoUrlPlaceholder")}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="embed-primary-color">
                      {t("agentSettings:embed.primaryColorLabel")}
                    </FieldLabel>
                    <FieldDescription>
                      {t("agentSettings:embed.primaryColorDescription")}
                    </FieldDescription>
                    <div className="flex items-center gap-2">
                      <input
                        id="embed-primary-color-picker"
                        type="color"
                        value={form.primaryColor || "#000000"}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, primaryColor: e.target.value }))
                        }
                        className="h-9 w-10 cursor-pointer rounded border border-input p-0.5"
                      />
                      <Input
                        id="embed-primary-color"
                        value={form.primaryColor}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, primaryColor: e.target.value }))
                        }
                        placeholder="#000000"
                        className="font-mono"
                      />
                    </div>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="embed-banner-text">
                      {t("agentSettings:embed.bannerTextLabel")}
                    </FieldLabel>
                    <FieldDescription>
                      {t("agentSettings:embed.bannerTextDescription")}
                    </FieldDescription>
                    <Textarea
                      id="embed-banner-text"
                      value={form.bannerText}
                      onChange={(e) => setForm((prev) => ({ ...prev, bannerText: e.target.value }))}
                      placeholder={t("agentSettings:embed.bannerTextPlaceholder")}
                      rows={2}
                      maxLength={300}
                    />
                  </Field>
                </FieldGroup>
              </section>
            )}
          </>
        )}
      </form>
    </LiveSettingsSection>
  )
}

/** Copies a text to the clipboard and says for two seconds which one was copied. */
function useCopied<Target extends string>() {
  const [copied, setCopied] = useState<Target | null>(null)
  const copy = async (target: Target, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(target)
    setTimeout(() => setCopied(null), 2000)
  }
  return { copied, copy }
}

function HelpLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
    >
      {label}
      <ExternalLinkIcon className="size-3.5" />
    </a>
  )
}
