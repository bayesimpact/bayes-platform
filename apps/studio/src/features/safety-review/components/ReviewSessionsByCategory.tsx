import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bayes-platform/app-ui/components/empty"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import {
  type AgentParamsDto,
  type SessionCategoryOutputDto,
  UNCATEGORIZED_REVIEW_CATEGORY,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon, InboxIcon } from "lucide-react"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { reviewSessionsQueryOptions } from "../api/queries"
import { ReviewSessionsTable } from "./ReviewSessionsTable"

export type ReviewSessionsByCategoryProps = {
  agent: AgentParamsDto
  /** The categories of the agent's project. */
  categories: SessionCategoryOutputDto[]
  /** The category whose sessions are listed, or `undefined` before a choice. */
  categoryId: string | undefined
  /** The page of its sessions, from 1. */
  page: number
  /** The session open in the panel, which the list marks. */
  selectedSessionId: string | undefined
  onCategoryChange: (categoryId: string) => void
  onPageChange: (page: number) => void
  onSelectSession: (agentSessionId: string) => void
}

/**
 * The "by category" tab of the safety review: the person picks a category of the project, pages
 * through the sessions it tagged, and opens one in the panel beside the list.
 */
export function ReviewSessionsByCategory({
  agent,
  categories,
  categoryId,
  page,
  selectedSessionId,
  onCategoryChange,
  onPageChange,
  onSelectSession,
}: ReviewSessionsByCategoryProps) {
  const { t } = useLingui()
  // useQuery: a conditional query, sent once a category is picked, with its own loading and
  // failure in the tab.
  const sessions = useQuery({
    ...reviewSessionsQueryOptions(agent, categoryId ?? "", page),
    enabled: categoryId !== undefined,
  })
  const select = (
    <ChoiceMenu
      label={t({ message: "Category", comment: "The category whose sessions the review lists" })}
      value={categoryId ?? ""}
      placeholder={t`Choose a category`}
      className="w-fit"
      options={[
        ...categories.map((category) => ({ value: category.id, label: category.name })),
        { value: UNCATEGORIZED_REVIEW_CATEGORY, label: t`No category` },
      ]}
      onChange={onCategoryChange}
    />
  )
  if (categoryId === undefined) {
    return (
      <div className="flex flex-col gap-4">
        {select}
        <p className="text-sm text-muted-foreground italic">
          <Trans>Choose a category to list its sessions.</Trans>
        </p>
      </div>
    )
  }
  if (!sessions.data) {
    return (
      <div className="flex flex-col gap-4">
        {select}
        {sessions.isPending ? (
          <div aria-busy="true" className="flex flex-col gap-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            <Trans>Failed to load the session list.</Trans>
          </p>
        )}
      </div>
    )
  }
  const { total, limit } = sessions.data
  const pages = Math.max(1, Math.ceil(total / limit))
  if (sessions.data.sessions.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {select}
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>
              <Trans>No sessions in this category</Trans>
            </EmptyTitle>
            <EmptyDescription>
              <Trans>No session of this agent was tagged with this category.</Trans>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {select}
      <ReviewSessionsTable
        sessions={sessions.data.sessions}
        selectedSessionId={selectedSessionId}
        onSelectSession={onSelectSession}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          <Trans>
            Page {page} of {pages} · {total} sessions
          </Trans>
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeftIcon aria-hidden />
            <Trans comment="Goes to the page before, in a list">Previous</Trans>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => onPageChange(page + 1)}
          >
            <Trans comment="Goes to the next page of a list">Next</Trans>
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  )
}
