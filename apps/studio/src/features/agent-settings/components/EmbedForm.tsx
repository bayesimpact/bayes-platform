import { Switch } from "@bayes-platform/app-ui/components/switch"
import type { AgentParamsDto, EmbedConfigOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useState } from "react"
import { toast } from "sonner"
import { appConfig } from "@/app/config"
import { useUpdateEmbedConfig } from "../api/mutations"
import {
  type EmbedFormValues,
  embedFormValuesOf,
  embedLinksOf,
  embedSaveOf,
  helpPageUrlOf,
} from "../embed-form"
import { EmbedAppearanceSection } from "./EmbedAppearanceSection"
import { EmbedModeSection } from "./EmbedModeSection"
import { EmbedPublicPageSection } from "./EmbedPublicPageSection"
import { EmbedSitesSection } from "./EmbedSitesSection"
import { LiveSettingsSection } from "./LiveSettingsSection"
import { SettingsSection } from "./SettingsSection"

export type EmbedFormProps = {
  agent: AgentParamsDto
  agentName: string
  config: EmbedConfigOutputDto
  /** What the person changed and did not save yet: `undefined` while nothing differs. */
  draft: EmbedFormValues | undefined
  /** Keeps a change, or forgets it with `undefined` once the form is back on what was saved. */
  onDraftChange: (draft: EmbedFormValues | undefined) => void
  isDisabled: boolean
}

/**
 * How an agent is integrated outside the platform, in the sections of the Studio of apps/web:
 * whether it is, through the platform's widget or a chat built on the public API, the sites
 * allowed to use it, then, for the widget, its public page and how it looks. Off, the tab
 * shows none of its settings: they are kept, and come back when it is turned on again. It is
 * not part of the draft: nothing is saved until the person saves, and a save applies at once.
 * Its sheet keeps what is not saved yet (`draft`), and asks before it is lost.
 */
export function EmbedForm({
  agent,
  agentName,
  config,
  draft,
  onDraftChange,
  isDisabled,
}: EmbedFormProps) {
  const { t, i18n } = useLingui()
  const saved = embedFormValuesOf(config)
  const savedText = JSON.stringify(saved)
  const values = draft ?? saved
  const hasChanges = draft !== undefined && JSON.stringify(draft) !== savedText
  const setValues = (next: EmbedFormValues) =>
    onDraftChange(JSON.stringify(next) === savedText ? undefined : next)
  const reset = () => onDraftChange(undefined)
  const update = useUpdateEmbedConfig(agent, reset)
  // The entries the last save was refused for, until the person edits the list.
  const [refusedSites, setRefusedSites] = useState<string[]>([])
  // Where the widget is served from: the origin of the embed bundle.
  const embedOrigin = appConfig.agentWidgetUrl ?? window.location.origin
  const links = embedLinksOf(config.embedToken, embedOrigin, window.location.origin)
  const isWidget = values.integrationMode === "widget"
  const set = (changes: Partial<typeof values>) => setValues({ ...values, ...changes })

  const handleSave = () => {
    const save = embedSaveOf(values)
    if (!save.isValid) return setRefusedSites(save.invalidSites)
    update.mutate(save.changes, {
      onSuccess: () => toast.success(t`Embed config updated successfully`),
      onError: () => toast.error(t`Failed to update embed config`),
    })
  }
  const handleReset = () => {
    reset()
    setRefusedSites([])
  }

  return (
    <LiveSettingsSection
      hasChanges={hasChanges}
      isSaving={update.isPending}
      isValid
      hasFailed={update.isError}
      isDisabled={isDisabled}
      onSave={handleSave}
      onReset={handleReset}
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
      {values.isEnabled ? (
        <>
          <EmbedModeSection
            agentName={agentName}
            mode={values.integrationMode}
            links={links}
            // The help center documents the widget and the API: without one, no link shows.
            widgetGuideUrl={helpPageUrlOf(appConfig.helpCenterUrl, i18n.locale, "agent-embed")}
            apiReferenceUrl={helpPageUrlOf(appConfig.helpCenterUrl, i18n.locale, "public-chat-api")}
            isDisabled={isDisabled}
            onModeChange={(integrationMode) => set({ integrationMode })}
          />
          <EmbedSitesSection
            mode={values.integrationMode}
            value={values.allowedOrigins}
            refusedSites={refusedSites}
            isDisabled={isDisabled}
            onChange={(allowedOrigins) => {
              set({ allowedOrigins })
              setRefusedSites([])
            }}
          />
          {/* The public page and the looks are the widget's: a chat on the API has its own. */}
          {isWidget ? (
            <>
              <EmbedPublicPageSection
                agentName={agentName}
                isOn={values.isPublicPageEnabled}
                link={links.publicPage}
                isDisabled={isDisabled}
                onToggle={(isPublicPageEnabled) => set({ isPublicPageEnabled })}
              />
              <EmbedAppearanceSection
                agentName={agentName}
                values={values}
                isDisabled={isDisabled}
                onChange={set}
              />
            </>
          ) : null}
        </>
      ) : null}
    </LiveSettingsSection>
  )
}
