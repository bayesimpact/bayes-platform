import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@bayes-platform/ui/shad/card"
import { cn } from "@bayes-platform/ui/utils"
import { ChevronDownIcon } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type {
  AnalyticsCategoryChange,
  AnalyticsCategoryDailyPoint,
} from "../../project/analytics.models"
import {
  buildCategoryRanking,
  type CategoryRankingChange,
  type CategoryRankingRow,
  getRevisionByDate,
} from "../category-ranking"

const CATEGORY_COLOR = "var(--color-chart-primary)"
const UNCATEGORIZED_COLOR = "var(--muted-foreground)"
/** The colour of everything that tells of a change of a category: never a colour of the data. */
const CHANGE_COLOR = "var(--chart-2)"
const CHANGE_LABEL_HEIGHT = 14
const CHANGE_DOT_RADIUS = 4
/** Above this number of days the bars are too thin for the number of a version: a dot marks it. */
const MAX_DAYS_WITH_CHANGE_LABELS = 31

type MarkerViewBox = { x?: number; y?: number }

/**
 * The mark above the plot, at the top of the line of a change: the number of the new version, or
 * a dot when no text is given.
 */
function ChangeMark({ viewBox, text }: { viewBox?: MarkerViewBox; text: string | null }) {
  const centerX = viewBox?.x ?? 0
  const plotTop = viewBox?.y ?? 0
  if (text === null) {
    return (
      <circle
        cx={centerX}
        cy={plotTop - CHANGE_DOT_RADIUS - 1}
        r={CHANGE_DOT_RADIUS}
        fill={CHANGE_COLOR}
      />
    )
  }
  const top = plotTop - CHANGE_LABEL_HEIGHT - 1
  const width = text.length * 6 + 8
  return (
    <g>
      <rect
        x={centerX - width / 2}
        y={top}
        width={width}
        height={CHANGE_LABEL_HEIGHT}
        rx={CHANGE_LABEL_HEIGHT / 2}
        fill={CHANGE_COLOR}
      />
      <text
        x={centerX}
        y={top + CHANGE_LABEL_HEIGHT / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={10}
        fontWeight={600}
        fill="var(--background)"
      >
        {text}
      </text>
    </g>
  )
}

/** The dot that says, next to a text, that a category changed. */
function ChangeDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ backgroundColor: CHANGE_COLOR }}
    />
  )
}

/** The translation key that says what a change touched. */
function getChangeKindKey(change: CategoryRankingChange) {
  if (change.nameChanged && change.descriptionChanged) {
    return "categoriesChart.changes.kind.both" as const
  }
  return change.nameChanged
    ? ("categoriesChart.changes.kind.name" as const)
    : ("categoriesChart.changes.kind.description" as const)
}

function getRowColor(row: CategoryRankingRow): string {
  return row.isUncategorized ? UNCATEGORIZED_COLOR : CATEGORY_COLOR
}

function formatDateTick(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleDateString(document.documentElement.lang || undefined, {
    month: "short",
    day: "numeric",
  })
}

function formatTooltipDate(labelValue: React.ReactNode): string {
  return new Date(String(labelValue)).toLocaleDateString(
    document.documentElement.lang || undefined,
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    },
  )
}

function formatShare(share: number): string {
  return share.toLocaleString(undefined, { style: "percent", maximumFractionDigits: 0 })
}

export function CategoryRankingCard({
  points,
  allDates,
  categoryChanges,
  versionsHref,
  conversationTotal,
}: {
  points: AnalyticsCategoryDailyPoint[]
  allDates: string[]
  /** The changes of name or description of the categories during the period. */
  categoryChanges?: AnalyticsCategoryChange[]
  /** Where the versions of the categories are, for a reader allowed to see them. */
  versionsHref?: string
  /** Conversations of the period, the base of the share column. */
  conversationTotal?: number
}) {
  const { t } = useTranslation("agentAnalytics")
  const [expandedKey, setExpandedKey] = useState<string | null>(null)

  const ranking = buildCategoryRanking({
    points,
    allDates,
    conversationTotal,
    uncategorizedLabel: t("categoriesChart.uncategorizedLabel"),
    categoryChanges,
  })
  const maxShare = Math.max(
    ...ranking.categories.map((row) => row.share),
    ranking.uncategorized?.share ?? 0,
  )

  const toggleRow = (key: string) =>
    setExpandedKey((currentKey) => (currentKey === key ? null : key))

  const renderRow = (row: CategoryRankingRow) => (
    <CategoryRow
      key={row.key}
      row={row}
      maxShare={maxShare}
      isExpanded={expandedKey === row.key}
      onToggle={() => toggleRow(row.key)}
    />
  )

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b px-6 py-4">
        <CardTitle>{t("categoriesChart.title")}</CardTitle>
        <CardDescription>{t("categoriesChart.description")}</CardDescription>
        {ranking.changedCategoryCount > 0 && (
          <p className="flex items-start gap-2 pt-1 text-sm text-muted-foreground">
            <ChangeDot className="mt-1.5" />
            <span>
              {t("categoriesChart.changes.summary", { count: ranking.changedCategoryCount })}{" "}
              {versionsHref && (
                <Link to={versionsHref} className="text-foreground underline underline-offset-2">
                  {t("categoriesChart.changes.versionsLink")}
                </Link>
              )}
            </span>
          </p>
        )}
      </CardHeader>
      <CardContent className="px-2 py-2 sm:px-4">
        {ranking.categories.length === 0 && !ranking.uncategorized ? (
          <div className="px-4 py-6 text-sm text-muted-foreground">
            {t("categoriesChart.noDataState")}
          </div>
        ) : (
          <div className="flex flex-col">
            <div
              className={cn(
                "grid items-center gap-4 px-3 py-2 text-xs text-muted-foreground",
                GRID_COLUMNS,
              )}
            >
              <span>{t("categoriesChart.columns.category")}</span>
              <span className="text-right">{t("categoriesChart.columns.conversations")}</span>
              <span className="text-right">{t("categoriesChart.columns.share")}</span>
              <span className="hidden sm:block">{t("categoriesChart.columns.trend")}</span>
              <span />
            </div>
            {ranking.categories.map(renderRow)}
            {ranking.uncategorized && (
              <div className="mt-1 border-t pt-1">{renderRow(ranking.uncategorized)}</div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const GRID_COLUMNS =
  "grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_1rem] sm:grid-cols-[minmax(0,1fr)_6rem_4rem_8rem_1rem]"

function CategoryRow({
  row,
  maxShare,
  isExpanded,
  onToggle,
}: {
  row: CategoryRankingRow
  maxShare: number
  isExpanded: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation("agentAnalytics")
  const color = getRowColor(row)
  const barWidth = maxShare === 0 ? 0 : (row.share / maxShare) * 100
  const changeHint =
    row.changes.length > 0
      ? t("categoriesChart.changes.rowHint", {
          dates: row.changes.map((change) => formatDateTick(change.date)).join(", "),
        })
      : null

  return (
    <div className="border-b border-border/50 last:border-0">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggle}
        className={cn(
          "grid w-full items-center gap-4 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50",
          GRID_COLUMNS,
          isExpanded && "bg-muted/50",
        )}
      >
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn("truncate", row.isUncategorized && "text-muted-foreground")}
              title={row.label}
            >
              {row.label}
            </span>
            {changeHint && (
              <span className="shrink-0 text-muted-foreground" title={changeHint}>
                <ChangeDot />
                <span className="sr-only">{changeHint}</span>
              </span>
            )}
          </span>
          <span className="h-1 w-full rounded-full bg-muted">
            <span
              className="block h-1 rounded-full"
              style={{ width: `${barWidth}%`, backgroundColor: color }}
            />
          </span>
        </span>
        <span className="text-right font-medium tabular-nums">{row.total.toLocaleString()}</span>
        <span className="text-right tabular-nums text-muted-foreground">
          {formatShare(row.share)}
        </span>
        <span className="hidden h-7 sm:block" aria-hidden>
          <Sparkline row={row} color={color} />
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 text-muted-foreground transition-transform",
            isExpanded && "rotate-180",
          )}
        />
      </button>
      {isExpanded && <CategoryDailyChart row={row} color={color} />}
    </div>
  )
}

function Sparkline({ row, color }: { row: CategoryRankingRow; color: string }) {
  const gradientId = `sparkline-${row.key.replace(/[^a-zA-Z0-9_-]/g, "")}`
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={row.dailySeries} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="date" hide />
        <YAxis hide domain={[0, "dataMax"]} />
        <Area
          type="linear"
          dataKey="value"
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
        />
        {row.changes.map((change) => (
          <ReferenceLine
            key={change.date}
            x={change.date}
            stroke={CHANGE_COLOR}
            strokeWidth={1.5}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  )
}

function CategoryDailyChart({ row, color }: { row: CategoryRankingRow; color: string }) {
  const { t } = useTranslation("agentAnalytics")
  const showsChangeLabels = row.dailySeries.length <= MAX_DAYS_WITH_CHANGE_LABELS
  const changesByDate = new Map(row.changes.map((change) => [change.date, change]))
  const revisionByDate = getRevisionByDate(row)
  const formatTooltipLabel = (labelValue: React.ReactNode) => {
    const change = changesByDate.get(String(labelValue))
    const revision = revisionByDate.get(String(labelValue))
    return (
      <>
        {formatTooltipDate(labelValue)}
        {revision !== undefined && (
          <span className="block text-xs text-muted-foreground">
            {t("categoriesChart.changes.version", { revision })}
            {change && ` · ${t(getChangeKindKey(change))}`}
          </span>
        )}
      </>
    )
  }
  return (
    <div className="px-1 pt-2 pb-3">
      {/* The marker of a change is not a control: it takes no click and no focus ring. */}
      <div className="h-44 [&_.recharts-reference-line]:pointer-events-none [&_.recharts-reference-line_*]:outline-none">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={row.dailySeries} margin={{ left: 4, right: 8, top: 20 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={24}
              tickFormatter={formatDateTick}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              width={40}
              allowDecimals={false}
              domain={[0, "auto"]}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              formatter={(value) => [
                Number(value).toLocaleString(),
                t("categoriesChart.columns.conversations"),
              ]}
              labelFormatter={formatTooltipLabel}
            />
            <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={40} />
            {row.changes.map((change) => (
              <ReferenceLine
                key={change.date}
                x={change.date}
                stroke={CHANGE_COLOR}
                strokeWidth={1}
                label={
                  <ChangeMark
                    text={
                      showsChangeLabels
                        ? t("categoriesChart.changes.versionShort", { revision: change.revision })
                        : null
                    }
                  />
                }
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {row.changes.length > 0 && (
        <p className="flex items-center gap-2 px-3 pt-2 text-xs text-muted-foreground">
          {showsChangeLabels ? (
            <span
              aria-hidden
              className="rounded-full px-1.5 text-[10px] leading-[14px] font-semibold text-background"
              style={{ backgroundColor: CHANGE_COLOR }}
            >
              {t("categoriesChart.changes.versionShort", { revision: "…" })}
            </span>
          ) : (
            <ChangeDot />
          )}
          {t("categoriesChart.changes.legend")}
        </p>
      )}
    </div>
  )
}
