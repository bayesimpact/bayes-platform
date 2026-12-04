import { Trans } from "@lingui/react/macro"
import { FlaskConicalIcon } from "lucide-react"
import { motion } from "motion/react"
import type { ReactNode } from "react"

export type PlaygroundBackdropProps = {
  children: ReactNode
}

/**
 * What the page of the playground wears to say it is the playground and not the Desk, whose
 * frame looks the same: a grey line around the page, with a tag at its top that names the
 * playground. Neither takes the colour of the version the playground runs: the select of the
 * message box names that version.
 * The tag drops from the top bar when the page opens, with `motion`, and stays still for a
 * person who asked for less motion. The sidebar carries no mark of its own: the page's is
 * enough.
 */
export function PlaygroundBackdrop({ children }: PlaygroundBackdropProps) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-1 z-10 rounded-xl border-2 border-border"
      />
      {/*
        The tag hangs under the line, from its lower edge: its sides start where the line ends. It
        sits at the start of the page, where a side panel never covers it.
      */}
      <div className="pointer-events-none absolute inset-x-0 top-1.5 z-10 flex justify-start px-6">
        <motion.div
          // The tag drops from the top bar when the page opens, and settles with a spring.
          initial={{ y: -28, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 20, delay: 0.15 }}
          className="flex items-center gap-2 rounded-b-lg border border-t-0 border-border bg-background px-3 pt-1.5 pb-1 text-muted-foreground text-xs"
        >
          <FlaskConicalIcon aria-hidden className="size-3.5" />
          <span className="font-semibold tracking-wide uppercase">
            <Trans comment="The test area of an agent, in the Studio">Playground</Trans>
          </span>
        </motion.div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
