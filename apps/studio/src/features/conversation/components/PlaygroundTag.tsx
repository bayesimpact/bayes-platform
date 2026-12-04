import { Trans } from "@lingui/react/macro"
import { FlaskConicalIcon } from "lucide-react"
import { motion } from "motion/react"

/**
 * The tag that says the page is the playground and not the Desk, whose message box looks the
 * same: a small label on the top edge of the box, at its start. It takes no colour of the version
 * the playground runs, which the select of the box names. It rises from the box when the page
 * opens, with `motion`, and stays still for a person who asked for less motion. Drawn in the box's
 * decoration, whose box is its positioned parent: it catches no click.
 */
export function PlaygroundTag() {
  return (
    <motion.div
      // The tag rises from the box when the page opens, and settles with a spring.
      initial={{ y: 12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 20, delay: 0.15 }}
      className="pointer-events-none absolute bottom-full left-6 flex items-center gap-1.5 rounded-t-md border border-b-0 border-border bg-muted px-2.5 py-1 text-foreground/80 text-xs"
    >
      <FlaskConicalIcon aria-hidden className="size-3.5" />
      <span className="font-semibold tracking-wide uppercase">
        <Trans comment="The test area of an agent, in the Studio">Playground</Trans>
      </span>
    </motion.div>
  )
}
