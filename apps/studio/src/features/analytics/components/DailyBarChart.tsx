import type { AnalyticsDailyPointOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { useState } from "react"
import { useElementWidth } from "@/hooks/use-element-width"
import { dayLabelOf } from "../analytics"
import { layoutChart } from "../chart-layout"

export type DailyBarChartProps = {
  /** What the chart shows, which names it for the keyboard and screen readers. */
  title: string
  /** One point per day of the period, in order. */
  points: AnalyticsDailyPointOutputDto[]
  /** What a value counts, in the readout of a day. */
  metricLabel: string
  /** Whether the metric counts whole things: its axis then takes no decimal. */
  isWhole: boolean
  /** A lower chart, for the detail of a row. */
  isCompact?: boolean
  /** Bars in a muted tone, for what belongs to no category. */
  isMuted?: boolean
}

/** The room the readout of a day is given: its box takes what its text needs, in the middle. */
const READOUT = { width: 220, height: 48 }

/**
 * A metric by day, as bars on one baseline. Drawn in SVG at the real size of its place, since
 * the stack holds no chart library. A day's value shows when the pointer is on its band; the
 * keyboard walks the days with the arrows, through a range field that names each value; and a
 * table carries every value for screen readers.
 */
export function DailyBarChart({
  title,
  points,
  metricLabel,
  isWhole,
  isCompact = false,
  isMuted = false,
}: DailyBarChartProps) {
  const { t, i18n } = useLingui()
  const { ref, width } = useElementWidth<HTMLDivElement>()
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const layout = layoutChart({ points, width, height: isCompact ? 176 : 260, isWhole })
  const numberOf = (value: number) => i18n.number(value, { maximumFractionDigits: 2 })
  const dayOf = (date: string) => dayLabelOf(date, i18n.locale, { hasYear: true })
  const active = activeIndex === null ? undefined : layout.bars[activeIndex]
  const lastIndex = Math.max(0, layout.bars.length - 1)
  return (
    <div ref={ref} className="relative w-full">
      {/* The keyboard's way through the days: a range field, out of sight, whose value is the
          day the readout shows. */}
      <input
        type="range"
        className="peer sr-only"
        aria-label={title}
        min={0}
        max={lastIndex}
        step={1}
        value={activeIndex ?? 0}
        aria-valuetext={
          active ? `${dayOf(active.date)}: ${numberOf(active.value)} (${metricLabel})` : t`No day`
        }
        onChange={(event) => setActiveIndex(Number(event.target.value))}
        onFocus={() => setActiveIndex((current) => current ?? 0)}
        onBlur={() => setActiveIndex(null)}
      />
      <svg
        role="img"
        aria-label={title}
        width={layout.width}
        height={layout.height}
        className="block rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring/50"
      >
        {layout.ticks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={layout.plot.left}
              x2={layout.plot.right}
              y1={tick.y}
              y2={tick.y}
              className="stroke-border"
            />
            <text
              x={layout.plot.left - 8}
              y={tick.y}
              dy="0.32em"
              textAnchor="end"
              className="fill-muted-foreground text-xs tabular-nums"
            >
              {numberOf(tick.value)}
            </text>
          </g>
        ))}
        {layout.bars.map((bar, index) => (
          <g key={bar.date}>
            {bar.path ? (
              <path
                d={bar.path}
                className={cn(
                  "transition-opacity",
                  isMuted ? "fill-muted-foreground" : "fill-primary",
                  activeIndex !== null && activeIndex !== index && "opacity-40",
                )}
              />
            ) : null}
            {bar.hasLabel ? (
              <text
                x={bar.centerX}
                y={layout.plot.bottom + 16}
                textAnchor="middle"
                className="fill-muted-foreground text-xs"
              >
                {dayLabelOf(bar.date, i18n.locale)}
              </text>
            ) : null}
            {/* The whole band of the day picks it: a target wider than the bar. */}
            <rect
              x={bar.bandX}
              y={layout.plot.top}
              width={bar.bandWidth}
              height={layout.plot.bottom - layout.plot.top}
              className="fill-transparent"
              onPointerEnter={() => setActiveIndex(index)}
              onPointerLeave={() => setActiveIndex(null)}
            />
          </g>
        ))}
        {active ? (
          <foreignObject
            x={Math.min(
              Math.max(0, active.centerX - READOUT.width / 2),
              Math.max(0, layout.width - READOUT.width),
            )}
            y={Math.max(0, active.topY - READOUT.height - 4)}
            width={READOUT.width}
            height={READOUT.height}
            className="pointer-events-none"
          >
            <div
              data-testid="chart-readout"
              className="mx-auto w-fit rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
            >
              <p>
                <span className="font-semibold tabular-nums">{numberOf(active.value)}</span>{" "}
                <span className="text-muted-foreground">{metricLabel}</span>
              </p>
              <p className="text-muted-foreground">{dayOf(active.date)}</p>
            </div>
          </foreignObject>
        ) : null}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">
              <Trans comment="The header of the column of the days, in the table of a chart">
                Day
              </Trans>
            </th>
            <th scope="col">{metricLabel}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <th scope="row">{dayOf(point.date)}</th>
              <td>{numberOf(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
