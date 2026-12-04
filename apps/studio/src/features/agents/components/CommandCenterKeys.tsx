import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import { Trans, useLingui } from "@lingui/react/macro"

/** The last digit that opens a tab: the keyboard has no key past 9. */
const LAST_DIGIT = 9

export type CommandCenterKeysProps = {
  /** How many tabs the command center shows, which have keys of their own: none without tabs. */
  tabCount: number
  /** Whether a digit opens a tab now: once the person types a search, a digit is a letter. */
  hasDigits: boolean
}

/**
 * A key of the foot: on the foot's own grey, the grey of a key would not show, so it takes the
 * background of the page and a border.
 */
const KEY_CLASSES = "border bg-background text-foreground/80 shadow-xs"

/**
 * The keys of the command center, at its foot, for who has a keyboard: a phone shows none. It
 * names a key only while the key does what it says: the digits leave once a search starts.
 */
export function CommandCenterKeys({ tabCount, hasDigits }: CommandCenterKeysProps) {
  const { t } = useLingui()
  // The digits name the tabs up to the last one, or up to 9: just 1 with a single tab.
  const lastDigit = Math.min(tabCount, LAST_DIGIT)
  const digits = lastDigit === 1 ? "1" : `1–${lastDigit}`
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
      {tabCount > 0 ? (
        <span className="flex items-center gap-1.5">
          <Kbd className={KEY_CLASSES}>
            {t({ message: "Tab", comment: "The Tab key of a keyboard" })}
          </Kbd>
          {hasDigits ? <Kbd className={KEY_CLASSES}>{digits}</Kbd> : null}
          <Trans comment="What the Tab key and the digits do in the list that switches agent">
            to change tab
          </Trans>
        </span>
      ) : null}
    </div>
  )
}
