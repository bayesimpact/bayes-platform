import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import { Trans, useLingui } from "@lingui/react/macro"

export type CommandCenterKeysProps = {
  /** How many tabs the command center shows: none, or the tabs, which have keys of their own. */
  tabCount: number
  /** Whether a digit opens a tab now: once the person types a search, a digit is a letter. */
  hasDigits: boolean
}

/**
 * A key of the foot: on the foot's own grey, the grey of a key would not show, so it takes the
 * background of the page and a border.
 */
const KEY_CLASSES = "border bg-background text-foreground/80 shadow-xs"

/** The last digit that opens a tab: 9 opens the ninth, and the tabs past it have none. */
const LAST_DIGIT = 9

/**
 * The keys of the command center, at its foot, for who has a keyboard: a phone shows none. The
 * digits it names are those of the tabs, 1 alone for a single one.
 */
export function CommandCenterKeys({ tabCount, hasDigits }: CommandCenterKeysProps) {
  const { t } = useLingui()
  const hasTabs = tabCount > 0
  const lastDigit = Math.min(tabCount, LAST_DIGIT)
  return (
    <div className="hidden flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground sm:flex">
      <span className="flex items-center gap-1.5">
        <Kbd className={KEY_CLASSES}>↑</Kbd>
        <Kbd className={KEY_CLASSES}>↓</Kbd>
        <Trans comment="What the arrow keys do in the list that switches agent">to move</Trans>
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd className={KEY_CLASSES}>↵</Kbd>
        <Trans comment="What the Enter key does in the list that switches agent">to open</Trans>
      </span>
      {hasTabs ? (
        <span className="flex items-center gap-1.5">
          <Kbd className={KEY_CLASSES}>
            {t({ message: "Tab", comment: "The Tab key of a keyboard" })}
          </Kbd>
          {hasDigits ? (
            <Kbd className={KEY_CLASSES}>{lastDigit > 1 ? `1–${lastDigit}` : "1"}</Kbd>
          ) : null}
          <Trans comment="What the Tab key and the digits do in the list that switches agent">
            to change tab
          </Trans>
        </span>
      ) : null}
    </div>
  )
}
