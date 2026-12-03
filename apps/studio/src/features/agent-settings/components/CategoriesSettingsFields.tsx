import { Button } from "@bayes-platform/app-ui/components/button"
import { FieldDescription } from "@bayes-platform/app-ui/components/field"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { type Control, Controller } from "react-hook-form"
import { sessionCategoriesQueryOptions } from "../api/queries"
import type { AgentSettingsFormValues } from "../schemas"
import { CheckboxList } from "./CheckboxList"
import { LiveSettingNotice } from "./LiveSettingNotice"
import { TabLoadState } from "./TabLoadState"

export type CategoriesSettingsFieldsProps = {
  control: Control<AgentSettingsFormValues>
  project: ProjectParamsDto
  /** The categories a conversation of the agent already holds: they cannot be taken away. */
  usedCategoryIds: string[]
  isDisabled: boolean
}

/** The categories of the project the agent sorts its conversations in. */
export function CategoriesSettingsFields({
  control,
  project,
  usedCategoryIds,
  isDisabled,
}: CategoriesSettingsFieldsProps) {
  // useQuery: the tab waits for its list with its own skeleton, beside a page that goes on.
  const categories = useQuery(sessionCategoriesQueryOptions(project))
  if (!categories.data) {
    return (
      <TabLoadState
        isPending={categories.isPending || categories.isFetching}
        failure={<Trans>The categories of this workspace could not load.</Trans>}
        onRetry={() => void categories.refetch()}
      />
    )
  }
  const all = categories.data
  if (all.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        <Trans>This workspace has no session category yet.</Trans>
      </p>
    )
  }
  return (
    <Controller
      control={control}
      name="projectAgentSessionCategoryIds"
      render={({ field }) => (
        <div className="flex flex-col gap-3">
          <LiveSettingNotice />
          <CheckboxList
            items={all.map((category) => ({
              id: category.id,
              label: category.name,
              isLocked: usedCategoryIds.includes(category.id),
            }))}
            value={field.value}
            isDisabled={isDisabled}
            onChange={field.onChange}
          />
          {all.length > 1 && !all.every((category) => field.value.includes(category.id)) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              disabled={isDisabled}
              onClick={() => field.onChange(all.map((category) => category.id))}
            >
              <Trans>Select all</Trans>
            </Button>
          ) : null}
          <FieldDescription>
            <Trans>
              Categories already used in this agent's conversations cannot be unchecked.
            </Trans>
          </FieldDescription>
        </div>
      )}
    />
  )
}
