import type { AnalyticsDailyPointOutputDto } from "@bayes-platform/studio-contracts"
import { axisTicksOf } from "./analytics"

/** The width a chart is drawn at before its element is measured, and in the tests. */
const FALLBACK_WIDTH = 640

/** The room around the plot: the value labels on the left, the day labels under it. */
const MARGIN = { top: 12, right: 8, bottom: 24, left: 44 }

/** How thick a bar gets at most: a wide band keeps the rest as air. */
const MAX_BAR_WIDTH = 24

/** The roundness of a bar's top. Its foot stays square, on the baseline. */
const BAR_RADIUS = 4

/** The least room a day label needs, which decides how many days get one. */
const DAY_LABEL_WIDTH = 64

type ChartBar = {
  date: string
  value: number
  /** The band of the day, which the pointer picks: wider than the bar itself. */
  bandX: number
  bandWidth: number
  /** The middle of the band, where the day's label and its readout sit. */
  centerX: number
  /** The top of the bar, from the top of the drawing. */
  topY: number
  /** The outline of the bar, or `null` for a day with no value. */
  path: string | null
  /** Whether the day's label shows under the plot. */
  hasLabel: boolean
}

export type ChartLayout = {
  width: number
  height: number
  plot: { left: number; right: number; top: number; bottom: number }
  /** The marks of the value axis, each with its height from the top of the drawing. */
  ticks: { value: number; y: number }[]
  bars: ChartBar[]
}

/**
 * Where every mark of a daily bar chart goes, in pixels: the bars grow from one baseline, are
 * 24px thick at most with a rounded top, and the value axis ends on a round number.
 */
export function layoutChart({
  points,
  width,
  height,
  isWhole,
}: {
  points: AnalyticsDailyPointOutputDto[]
  /** The measured width of the chart: 0 before the measure. */
  width: number
  height: number
  /** Whether the metric counts whole things, whose axis takes no decimal. */
  isWhole: boolean
}): ChartLayout {
  const drawnWidth = width > 0 ? width : FALLBACK_WIDTH
  const plot = {
    left: MARGIN.left,
    right: drawnWidth - MARGIN.right,
    top: MARGIN.top,
    bottom: height - MARGIN.bottom,
  }
  const plotWidth = Math.max(1, plot.right - plot.left)
  const plotHeight = Math.max(1, plot.bottom - plot.top)
  const tickValues = axisTicksOf(Math.max(0, ...points.map((point) => point.value)), { isWhole })
  const top = tickValues.at(-1) ?? 1
  const yOf = (value: number) => plot.bottom - (value / top) * plotHeight

  const bandWidth = plotWidth / Math.max(1, points.length)
  const barWidth = Math.max(1, Math.min(MAX_BAR_WIDTH, bandWidth - 2))
  const labelEvery = Math.max(1, Math.ceil(DAY_LABEL_WIDTH / bandWidth))
  const bars = points.map((point, index): ChartBar => {
    const bandX = plot.left + index * bandWidth
    const x = bandX + (bandWidth - barWidth) / 2
    const topY = yOf(point.value)
    return {
      date: point.date,
      value: point.value,
      bandX,
      bandWidth,
      centerX: bandX + bandWidth / 2,
      topY,
      path: point.value > 0 ? barPathOf(x, topY, barWidth, plot.bottom) : null,
      hasLabel: index % labelEvery === 0,
    }
  })
  return {
    width: drawnWidth,
    height,
    plot,
    ticks: tickValues.map((value) => ({ value, y: yOf(value) })),
    bars,
  }
}

/** A bar from the baseline up to its value: square at its foot, round at its top. */
function barPathOf(x: number, topY: number, width: number, baseline: number): string {
  const radius = Math.min(BAR_RADIUS, width / 2, baseline - topY)
  const right = x + width
  return [
    `M${x},${baseline}`,
    `V${topY + radius}`,
    `Q${x},${topY} ${x + radius},${topY}`,
    `H${right - radius}`,
    `Q${right},${topY} ${right},${topY + radius}`,
    `V${baseline}`,
    "Z",
  ].join(" ")
}
