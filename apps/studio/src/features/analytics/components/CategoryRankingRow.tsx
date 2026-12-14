import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"
import type { CategoryRankingRow as RankingRow } from "../analytics"
import { RANKING_COLUMNS } from "../ranking-columns"
import { DailyBarChart } from "./DailyBarChart"
import { Sparkline } from "./Sparkline"

export type CategoryRankingRowProps = {
  row: RankingRow
  /** The highest share of the ranking, which the longest bar stands for. */
  highestShare: number
  isExpanded: boolean
  onToggle: () => void
}

/**
 * A category of the ranking: its name over a bar of its share, the conversations it tagged,
 * their share and their trend over the period. A click opens its conversations by day.
 */
export function CategoryRankingRow({
  row,
  highestShare,
  isExpanded,
  onToggle,
}: CategoryRankingRowProps) {
  const { t, i18n } = useLingui()
  const isUncategorized = row.name === null
  const name = row.name ?? t`Uncategorized`
  const shareLabel = i18n.number(row.share, { style: "percent", maximumFractionDigits: 0 })
  const barLength = highestShare === 0 ? 0 : (row.share / highestShare) * 100
  return (
    <li className="border-b border-border/50 last:border-0">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggle}
        className={cn(
          "grid w-full items-center gap-4 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50",
          RANKING_COLUMNS,
          isExpanded && "bg-muted/50",
        )}
      >
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className={cn("truncate", isUncategorized && "text-muted-foreground")} title={name}>
            {name}
          </span>
          {/* The share as a length: drawn, since a width from data is no class. */}
          <svg
            role="img"
            aria-label={shareLabel}
            viewBox="0 0 100 1"
            preserveAspectRatio="none"
            className="h-1 w-full rounded-full bg-muted"
          >
            <rect
              width={barLength}
              height={1}
              className={isUncategorized ? "fill-muted-foreground" : "fill-primary"}
            />
          </svg>
        </span>
        <span className="text-right font-medium tabular-nums">{i18n.number(row.total)}</span>
        <span className="text-right text-muted-foreground tabular-nums">{shareLabel}</span>
        <span className="hidden h-7 sm:block">
          <Sparkline
            label={t({
              message: "Trend",
              comment: "How a category's conversations moved over the period",
            })}
            points={row.dailySeries}
            isMuted={isUncategorized}
          />
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 text-muted-foreground transition-transform",
            isExpanded && "rotate-180",
          )}
        />
      </button>
      {isExpanded ? (
        <div className="px-1 pt-2 pb-3">
          <DailyBarChart
            title={t`Conversations per day: ${name}`}
            points={row.dailySeries}
            metricLabel={t({
              message: "Conversations",
              comment: "The conversations a category tagged, as a column and a chart name them",
            })}
            isWhole
            isCompact
            isMuted={isUncategorized}
          />
        </div>
      ) : null}
    </li>
  )
}
