import { Switch } from "@bayes-platform/app-ui/components/switch"
import { Trans, useLingui } from "@lingui/react/macro"
import { EmbedCopyField } from "./EmbedCopyField"
import { SettingsSection } from "./SettingsSection"
import { SettingsWarning } from "./SettingsWarning"

export type EmbedPublicPageSectionProps = {
  agentName: string
  isOn: boolean
  /** The address of the page, to share as a link or a QR code. */
  link: string
  isDisabled: boolean
  onToggle: (isOn: boolean) => void
}

/**
 * The public page of an agent's widget: the chat as a page of its own, outside a frame. On, it
 * shows its link and says what a link that circulates gives access to.
 */
export function EmbedPublicPageSection({
  agentName,
  isOn,
  link,
  isDisabled,
  onToggle,
}: EmbedPublicPageSectionProps) {
  const { t } = useLingui()
  return (
    <SettingsSection
      title={<Trans>Public page</Trans>}
      description={
        <Trans>
          Opens the chat with {agentName} as a page of its own, from a link or a QR code, without a
          host site.
        </Trans>
      }
      action={
        <Switch
          aria-label={t`Public page`}
          checked={isOn}
          disabled={isDisabled}
          onCheckedChange={onToggle}
        />
      }
    >
      {isOn ? (
        <>
          <SettingsWarning>
            <Trans>
              The link gives access: anyone who gets it can talk to {agentName}, and no list of
              sites filters it. Turn the page on only if a link must circulate.
            </Trans>
          </SettingsWarning>
          <EmbedCopyField
            label={t`Public page`}
            copyLabel={t`Copy the link of the public page`}
            text={link}
          />
          <p className="text-xs text-muted-foreground">{t`Add &locale=fr to force the language.`}</p>
        </>
      ) : null}
    </SettingsSection>
  )
}
