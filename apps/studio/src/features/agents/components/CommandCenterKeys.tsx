import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import { Trans, useLingui } from "@lingui/react/macro"

export type CommandCenterKeysProps = {
  /** Whether the command center shows tabs, which have keys of their own. */
  hasTabs: boolean
}

/** The keys of the command center, at its foot, for who has a keyboard: a phone shows none. */
export function CommandCenterKeys({ hasTabs }: CommandCenterKeysProps) {
  const { t } = useLingui()
  return (
    <div className="hidden flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground sm:flex">
      <span className="flex items-center gap-1.5">
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
        <Trans comment="What the arrow keys do in the list that switches agent">to move</Trans>
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd>↵</Kbd>
        <Trans comment="What the Enter key does in the list that switches agent">to open</Trans>
      </span>
      {hasTabs ? (
        <span className="flex items-center gap-1.5">
          <Kbd>{t({ message: "Tab", comment: "The Tab key of a keyboard" })}</Kbd>
          <Kbd>1–9</Kbd>
          <Trans comment="What the Tab key and the digits do in the list that switches agent">
            to change tab
          </Trans>
        </span>
      ) : null}
    </div>
  )
}
