import { Button } from "@bayes-platform/app-ui/components/button"
import { FieldDescription } from "@bayes-platform/app-ui/components/field"
import type { AgentParamsDto, SessionCategoryOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { toast } from "sonner"
import { useUpdateDraftSettings } from "../api/mutations"
import { CheckboxList } from "./CheckboxList"
import { LiveSettingsSection } from "./LiveSettingsSection"

export type CategoriesFormProps = {
  agent: AgentParamsDto
  /** The categories of the workspace, at least one. */
  categories: SessionCategoryOutputDto[]
  /** The categories the agent sorts its conversations in, as saved. */
  savedIds: string[]
  /** The categories a conversation of the agent already holds: they cannot be taken away. */
  usedIds: string[]
  /** What the person ticked and did not save yet: `undefined` while nothing differs. */
  draft: string[] | undefined
  /** Keeps a change, or forgets it with `undefined` once the list is back on what was saved. */
  onDraftChange: (draft: string[] | undefined) => void
  isDisabled: boolean
}

const isSameSet = (first: string[], second: string[]) =>
  first.length === second.length && first.every((id) => second.includes(id))

/**
 * The categories of the workspace the agent sorts its conversations in. The API keeps them on
 * the agent itself, so a save applies at once, in production too: nothing saves by itself, and
 * the sheet keeps what is not saved yet (`draft`), and asks before it is lost.
 */
export function CategoriesForm({
  agent,
  categories,
  savedIds,
  usedIds,
  draft,
  onDraftChange,
  isDisabled,
}: CategoriesFormProps) {
  const { t } = useLingui()
  const value = draft ?? savedIds
  const setValue = (next: string[]) => onDraftChange(isSameSet(next, savedIds) ? undefined : next)
  const update = useUpdateDraftSettings(agent)
  const handleSave = () =>
    update.mutate(
      { projectAgentSessionCategoryIds: value },
      {
        onSuccess: () => {
          onDraftChange(undefined)
          toast.success(t`Categories updated successfully`)
        },
        onError: () => toast.error(t`Failed to update categories`),
      },
    )
  return (
    <LiveSettingsSection
      hasChanges={draft !== undefined}
      isSaving={update.isPending}
      isValid
      hasFailed={update.isError}
      isDisabled={isDisabled}
      onSave={handleSave}
      onReset={() => onDraftChange(undefined)}
    >
      <CheckboxList
        items={categories.map((category) => ({
          id: category.id,
          label: category.name,
          isLocked: usedIds.includes(category.id),
        }))}
        value={value}
        isDisabled={isDisabled}
        onChange={setValue}
      />
      {categories.length > 1 && !categories.every((category) => value.includes(category.id)) ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={isDisabled}
          onClick={() => setValue(categories.map((category) => category.id))}
        >
          <Trans>Select all</Trans>
        </Button>
      ) : null}
      <FieldDescription>
        <Trans>Categories already used in this agent's conversations cannot be unchecked.</Trans>
      </FieldDescription>
    </LiveSettingsSection>
  )
}
