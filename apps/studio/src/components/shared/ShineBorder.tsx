import { cn } from "cn"
import { borderMaskOf } from "./border-mask"
import { MAGIC_ORANGE, MAGIC_PINK, MAGIC_VIOLET } from "./magic-colours"

export type ShineBorderProps = {
  /** More classes for the light. */
  className?: string
}

/**
 * A light that runs along the border of its positioned parent, whose rounded corners it takes:
 * the sign that something is under way inside. Adapted from Magic UI's Shine Border
 * (magicui.design), in its own colours, violet, pink and orange: it stays still for a person
 * who asked for less motion.
 */
export function ShineBorder({ className }: ShineBorderProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 size-full rounded-[inherit] motion-safe:animate-shine",
        className,
      )}
      // The ring and the gradient that slides along it: no Tailwind class says either.
      style={{
        ...borderMaskOf(2),
        backgroundImage: `radial-gradient(transparent, transparent, ${MAGIC_VIOLET}, ${MAGIC_PINK}, ${MAGIC_ORANGE}, transparent, transparent)`,
        backgroundSize: "300% 300%",
      }}
    />
  )
}
