import { cn } from "cn"
import { useId, useRef } from "react"
import { useStarAnimation } from "../hooks/use-star-animation"

const C = 12
// The eight outer dots, clockwise from the top.
const RING = [
  [12, 6],
  [18, 6],
  [18, 12],
  [18, 18],
  [12, 18],
  [6, 18],
  [6, 12],
  [6, 6],
] as const
const SLOTS = [[C, C], ...RING] as const
// The logo's proportions: dots half the spacing across, links as wide as a dot, so the whole star
// is the logo itself.
const R = 1.5
const LINK = 3

export type DotGridLoaderProps = {
  className?: string
  /** What a screen reader says for the loader, when no text sits beside it. */
  label?: string
}

/**
 * The Bayes Impact loader, the same as the chat widget's: the eight links of the logo's star come
 * in a random order, each drawn from either end, and stay; each dot lights with a small bounce as
 * a link reaches it; once the star is whole a sheen crosses it, the links withdraw and the nine
 * dots swap places before the next draw. People who ask for reduced motion see the star, still and
 * faint. Without a `label` it says nothing to a screen reader, since the text beside it does; with
 * one it reads as an image of that name.
 */
export function DotGridLoader({ className, label }: DotGridLoaderProps) {
  const ref = useRef<SVGSVGElement>(null)
  const id = useId()
  useStarAnimation(ref, SLOTS)

  return (
    <svg
      ref={ref}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      viewBox="0 0 24 24"
      overflow="visible"
      className={cn("size-4 shrink-0 text-primary", className)}
    >
      <defs>
        {/* The sheen is a white highlight on purpose: it reads on the primary colour of both
            themes. The white of the mask only says where the sheen shows. */}
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="8" y2="8">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          {RING.map(([dotX, dotY]) => (
            <line
              key={`${dotX}-${dotY}`}
              x1={C}
              y1={C}
              x2={dotX}
              y2={dotY}
              stroke="#fff"
              strokeWidth={LINK + 0.2}
              strokeLinecap="round"
            />
          ))}
          {SLOTS.map(([dotX, dotY]) => (
            <circle key={`${dotX}-${dotY}`} cx={dotX} cy={dotY} r={R + 0.3} fill="#fff" />
          ))}
        </mask>
      </defs>
      <g>
        {RING.map(([dotX, dotY]) => (
          <line
            key={`${dotX}-${dotY}`}
            className="opacity-30"
            x1={C}
            y1={C}
            x2={dotX}
            y2={dotY}
            pathLength={1}
            strokeDasharray={1}
            stroke="currentColor"
            strokeWidth={LINK}
            strokeLinecap="round"
          />
        ))}
      </g>
      {SLOTS.map(([dotX, dotY]) => (
        <circle
          key={`${dotX}-${dotY}`}
          className="origin-center transform-fill"
          cx={dotX}
          cy={dotY}
          r={R}
          fill="currentColor"
        />
      ))}
      <g mask={`url(#${id}m)`} pointerEvents="none">
        <rect
          x="-8"
          y="-8"
          width="8"
          height="8"
          fill={`url(#${id}g)`}
          transform="scale(4) translate(-1 -1)"
          opacity="0"
        />
      </g>
    </svg>
  )
}
