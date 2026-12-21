import { Button } from "@bayes-platform/app-ui/components/button"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { DocumentTagFilterPicker } from "@bayes-platform/chat"
import { Trans } from "@lingui/react/macro"
import type { useDocumentTagFilter } from "../hooks/use-document-tag-filter"

export type DocumentTagFilterFieldProps = {
  tagFilter: ReturnType<typeof useDocumentTagFilter>
  isDisabled: boolean
}

/**
 * The part of the knowledge base a new playground conversation searches: the picker once the
 * names of the tags are known, a skeleton while they load, and a retry when they failed to.
 */
export function DocumentTagFilterField({ tagFilter, isDisabled }: DocumentTagFilterFieldProps) {
  if (tagFilter.isLoading) {
    return (
      <div aria-busy="true" className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-full" />
      </div>
    )
  }
  if (tagFilter.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted-foreground">
          <Trans>The tags of this knowledge base could not load.</Trans>
        </p>
        <Button type="button" variant="outline" size="sm" onClick={tagFilter.retry}>
          <Trans>Try again</Trans>
        </Button>
      </div>
    )
  }
  return (
    <DocumentTagFilterPicker
      options={tagFilter.options}
      value={tagFilter.picked}
      defaultValue={tagFilter.defaultValue}
      isMissing={tagFilter.isMissing}
      isDisabled={isDisabled}
      onChange={tagFilter.setPicked}
    />
  )
}
