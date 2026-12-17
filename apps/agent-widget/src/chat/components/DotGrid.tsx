import { DotGridLoader as ChatDotGridLoader } from "@bayes-platform/chat/components/DotGridLoader"
import { useTranslation } from "react-i18next"
import { cn } from "../lib/cn"

const C = 12
// The nine dots: the centre, then the ring, clockwise from the top.
const SLOTS = [
  [C, C],
  [12, 6],
  [18, 6],
  [18, 12],
  [18, 18],
  [12, 18],
  [6, 18],
  [6, 12],
  [6, 6],
] as const

/**
 * The 3×3 dot grid the launcher button shows: the agent's mark in the header when it has no logo,
 * so the window and the button read as one thing.
 */
export function DotGridMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-[18px]", className)} aria-hidden="true">
      {SLOTS.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.9} fill="currentColor" />
      ))}
    </svg>
  )
}

/**
 * What the chat shows while the agent thinks or calls a tool, and while a card loads: the Bayes
 * Impact loader of `@bayes-platform/chat`, the one of the Desk, in the agent's accent colour. It
 * tells a screen reader that something loads, since it sometimes shows with no text beside it.
 */
export function DotGridLoader({ className }: { className?: string }) {
  const { t } = useTranslation("chat")
  return (
    <ChatDotGridLoader
      label={t("message.loading")}
      className={cn("size-5 text-[var(--embed-accent,#6b7280)]", className)}
    />
  )
}
