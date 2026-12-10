import { Kbd, KbdGroup } from "@bayes-platform/app-ui/components/kbd"
import { isApplePlatform } from "@bayes-platform/frontend-lib"
import { useLingui } from "@lingui/react/macro"

export type ShortcutKeysProps = {
  /** The key pressed with the system's command key, such as `J`. */
  letter: string
}

/** The keys of a shortcut, beside what it does: ⌘ on an Apple system, Ctrl elsewhere. */
export function ShortcutKeys({ letter }: ShortcutKeysProps) {
  const { t } = useLingui()
  const modifier = isApplePlatform()
    ? "⌘"
    : t({ message: "Ctrl", comment: "The Control key of a keyboard" })
  return (
    <KbdGroup>
      <Kbd>{modifier}</Kbd>
      <Kbd>{letter.toUpperCase()}</Kbd>
    </KbdGroup>
  )
}

/** The keys as `aria-keyshortcuts` names them: Meta on an Apple system, Control elsewhere. */
export function ariaKeyShortcutsOf(letter: string): string {
  return `${isApplePlatform() ? "Meta" : "Control"}+${letter.toUpperCase()}`
}
