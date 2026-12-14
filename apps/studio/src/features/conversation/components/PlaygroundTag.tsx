import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { FlaskConicalIcon } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"

export type PlaygroundTagProps = {
  /**
   * Where the tag sits: on the top edge of the message box (`box`, in its decoration, whose box is
   * its positioned parent), or by itself in a bar (`inline`), as in an extraction agent's
   * playground, which has no message box.
   */
  placement: "box" | "inline"
}

const PLACEMENT_CLASSES = {
  box: "pointer-events-none absolute bottom-full left-6 rounded-t-md border-b-0",
  inline: "rounded-md",
} satisfies Record<PlaygroundTagProps["placement"], string>

/**
 * The tag that says the page is the playground and not the Desk, whose screens look the same: a
 * small label, on the message box or in the top bar. It takes no colour of the version the
 * playground runs, which the select beside it names. It rises in when the page opens, with
 * `motion`, and stays still for a person who asked for less motion.
 */
export function PlaygroundTag({ placement }: PlaygroundTagProps) {
  const isMotionReduced = useReducedMotion()
  return (
    <motion.div
      // The tag rises in when the page opens, and settles with a spring; it shows at once for a
      // person who asked for less motion.
      initial={isMotionReduced ? false : { y: 12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 20, delay: 0.15 }}
      className={cn(
        // In the colours of the text, reversed: black with white text, white in the dark theme.
        "flex shrink-0 items-center gap-1.5 border border-foreground bg-foreground px-2.5 py-1 text-background text-xs",
        PLACEMENT_CLASSES[placement],
      )}
    >
      <FlaskConicalIcon aria-hidden className="size-3.5" />
      <span className="font-semibold tracking-wide uppercase">
        <Trans comment="The test area of an agent, in the Studio">Playground</Trans>
      </span>
    </motion.div>
  )
}
