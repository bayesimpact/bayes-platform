import { ShineBorder } from "@/components/shared/ShineBorder"

export type ComposerGlowProps = {
  /** Whether a reply is on its way. */
  isBusy: boolean
}

/**
 * What the playground draws on the border of its message box: a light that runs along it while
 * the agent answers, in Magic UI's own colours. At rest, the box is plain.
 */
export function ComposerGlow({ isBusy }: ComposerGlowProps) {
  return isBusy ? <ShineBorder /> : null
}
