import type { AnalyticsDailyPointOutputDto } from "@bayes-platform/studio-contracts"
import { cn } from "cn"

export type SparklineProps = {
  /** What the line shows, which names it for screen readers. */
  label: string
  /** One point per day of the period, in order. */
  points: AnalyticsDailyPointOutputDto[]
  /** A muted tone, for what belongs to no category. */
  isMuted?: boolean
}

/**
 * The trend of a metric over the period, as a small line with no axis: its shape alone, beside
 * the figures that carry the values. It stretches to its place, and its line keeps its thickness.
 */
export function Sparkline({ label, points, isMuted = false }: SparklineProps) {
  const top = Math.max(1, ...points.map((point) => point.value))
  const last = Math.max(1, points.length - 1)
  const line = points.map((point, index) => `${index},${top - point.value}`).join(" ")
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${last} ${top}`}
      preserveAspectRatio="none"
      className="size-full overflow-visible"
    >
      <polygon
        points={`0,${top} ${line} ${last},${top}`}
        className={isMuted ? "fill-muted-foreground/15" : "fill-primary/15"}
      />
      <polyline
        points={line}
        vectorEffect="non-scaling-stroke"
        className={cn("fill-none stroke-2", isMuted ? "stroke-muted-foreground" : "stroke-primary")}
      />
    </svg>
  )
}
