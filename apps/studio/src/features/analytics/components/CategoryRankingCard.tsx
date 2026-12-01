import type { AnalyticsCategoryDailyPointOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { useId, useState } from "react"
import { buildCategoryRanking } from "../analytics"
import { RANKING_COLUMNS } from "../ranking-columns"
import { CategoryRankingRow } from "./CategoryRankingRow"

export type CategoryRankingCardProps = {
  /** The conversations each category tagged, by day. */
  points: AnalyticsCategoryDailyPointOutputDto[]
  /** Every day of the period, in order. */
  allDates: string[]
  /** The conversations of the period, which the shares are taken on. */
  conversationTotal: number
}

/**
 * The categories of the agent's conversations over the period, as the Studio of apps/web ranks
 * them: the one that tagged the most first, and what no category tagged last, apart. One row at
 * a time opens on its conversations by day.
 */
export function CategoryRankingCard({
  points,
  allDates,
  conversationTotal,
}: CategoryRankingCardProps) {
  const id = useId()
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const ranking = buildCategoryRanking({ points, allDates, conversationTotal })
  const rows = ranking.uncategorized
    ? [...ranking.categories, ranking.uncategorized]
    : ranking.categories
  const highestShare = Math.max(0, ...rows.map((row) => row.share))
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col rounded-xl border bg-card">
      <header className="flex flex-col gap-1 border-b px-6 py-4">
        <h2 id={id} className="font-semibold">
          <Trans>Conversations by category</Trans>
        </h2>
        <p className="text-sm text-muted-foreground">
          <Trans>
            Categories ranked by conversation volume over the period for this agent. Click a row to
            see its daily volume.
          </Trans>
        </p>
      </header>
      <div className="px-2 py-2 sm:px-4">
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            <Trans>No categorized sessions found in this date range.</Trans>
          </p>
        ) : (
          <>
            <div
              aria-hidden
              className={cn(
                "grid items-center gap-4 px-3 py-2 text-xs text-muted-foreground",
                RANKING_COLUMNS,
              )}
            >
              <span>
                <Trans comment="The header of the column of the categories, in their ranking">
                  Category
                </Trans>
              </span>
              <span className="text-right">
                <Trans comment="The conversations a category tagged, as a column and a chart name them">
                  Conversations
                </Trans>
              </span>
              <span className="text-right">
                <Trans comment="The part of the conversations a category tagged">Share</Trans>
              </span>
              <span className="hidden sm:block">
                <Trans comment="How a category's conversations moved over the period">Trend</Trans>
              </span>
              <span />
            </div>
            <ul className="flex flex-col">
              {rows.map((row) => (
                <CategoryRankingRow
                  key={row.key}
                  row={row}
                  highestShare={highestShare}
                  isExpanded={expandedKey === row.key}
                  onToggle={() =>
                    setExpandedKey((current) => (current === row.key ? null : row.key))
                  }
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
