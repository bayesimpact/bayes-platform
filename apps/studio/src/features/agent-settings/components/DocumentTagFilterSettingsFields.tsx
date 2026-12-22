import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import {
  DOCUMENT_TAG_FILTER_VARIABLE,
  type DocumentTagOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { Controller, type UseFormReturn, useWatch } from "react-hook-form"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { leaveDocumentTagFilter } from "../document-tag-filter-form"
import type { AgentSettingsFormValues } from "../schemas"
import { AddItemPicker } from "./AddItemPicker"
import { RemovableBadge } from "./RemovableBadge"
import { SwitchSetting } from "./SwitchSetting"

export type DocumentTagFilterSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  tags: DocumentTagOutputDto[]
  isDisabled: boolean
}

/** The value of the default menu that stands for no default. */
const NO_DEFAULT = ""

/** The variable an embed or an API call sends the picked tag in, as the instructions show it. */
const VARIABLE_PLACEHOLDER = `{{${DOCUMENT_TAG_FILTER_VARIABLE}}}`

/**
 * The document tag filter, in the `tags` mode: each conversation picks one of the agent's tags listed
 * here, and the agent then searches only the documents with that tag. The playground, the Desk
 * and Evaluation ask for the pick when a conversation starts; an embed and the API send it in the
 * session variable `DOCUMENT_TAG_FILTER_VARIABLE`. The scope belongs to the version, as the mode does.
 */
export function DocumentTagFilterSettingsFields({
  form,
  tags,
  isDisabled,
}: DocumentTagFilterSettingsFieldsProps) {
  const { t } = useLingui()
  const defaultLabel = t({
    message: "Default",
    context: "document tag filter",
    comment: "The tag a conversation takes when it picks none",
  })
  const { control } = form
  const isOn = useWatch({ control, name: "documentTagFilterEnabled" })
  const corpusTagIds = useWatch({ control, name: "documentTagIds" })
  const scopeTagIds = useWatch({ control, name: "documentTagFilterTagIds" })
  if (corpusTagIds.length < 2) return null
  const nameOf = (tagId: string) => tags.find((tag) => tag.id === tagId)?.name
  // A conversation picks among the agent's own tags.
  const pickedTagIds = scopeTagIds.filter((tagId) => corpusTagIds.includes(tagId))
  const defaultOptions = [
    { value: NO_DEFAULT, label: t`No default: each conversation picks` },
    ...pickedTagIds.flatMap((tagId) => {
      const name = nameOf(tagId)
      return name ? [{ value: tagId, label: name }] : []
    }),
  ]
  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <Controller
        control={control}
        name="documentTagFilterEnabled"
        render={({ field }) => (
          <SwitchSetting
            title={<Trans>Conversation scope</Trans>}
            description={
              <Trans>
                Each conversation picks one of the agent's document tags, and the agent searches
                only the documents that carry it. One agent can then serve several regions, programs
                or teams.
              </Trans>
            }
            isChecked={field.value}
            isDisabled={isDisabled}
            onChange={field.onChange}
          />
        )}
      />
      {isOn ? (
        <div className="flex flex-col gap-4">
          <Controller
            control={control}
            name="documentTagFilterTagIds"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel>
                  <Trans>Tags a conversation can pick</Trans>
                </FieldLabel>
                <div className="flex flex-wrap items-center gap-2">
                  {pickedTagIds.map((tagId) => (
                    <RemovableBadge
                      key={tagId}
                      name={nameOf(tagId) ?? t`Unknown Tag`}
                      isDisabled={isDisabled}
                      onRemove={() => leaveDocumentTagFilter(form, tagId)}
                    />
                  ))}
                  <AddItemPicker
                    label={<Trans>Add tag</Trans>}
                    searchPlaceholder={t`Search tags...`}
                    emptyText={<Trans>No tags found</Trans>}
                    items={corpusTagIds
                      .filter((tagId) => !pickedTagIds.includes(tagId))
                      .map((tagId) => ({ id: tagId, label: nameOf(tagId) ?? t`Unknown Tag` }))}
                    isDisabled={isDisabled}
                    onAdd={(tagId) => field.onChange([...pickedTagIds, tagId])}
                  />
                </div>
                <FieldDescription>
                  <Trans>
                    Among the agent's document tags. An embed or an API call sends the picked tag's
                    id in the variable <code>{DOCUMENT_TAG_FILTER_VARIABLE}</code>. The instructions
                    can show the tag's name as <code>{VARIABLE_PLACEHOLDER}</code>.
                  </Trans>
                </FieldDescription>
                {pickedTagIds.length > 0 ? (
                  // An integrator copies the id from here: a tag's name can change, its id cannot.
                  <ul
                    aria-label={t`Ids of the tags a conversation can pick`}
                    className="flex flex-col gap-1 text-xs text-muted-foreground"
                  >
                    {pickedTagIds.map((tagId) => (
                      <li key={tagId}>
                        {nameOf(tagId) ?? t`Unknown Tag`}:{" "}
                        <code className="select-all">{tagId}</code>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>Add one tag at least.</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          <Controller
            control={control}
            name="documentTagFilterDefault"
            render={({ field }) => (
              <Field>
                <FieldLabel>{defaultLabel}</FieldLabel>
                <ChoiceMenu
                  label={defaultLabel}
                  className="max-w-xs"
                  value={
                    defaultOptions.some((option) => option.value === field.value)
                      ? field.value
                      : NO_DEFAULT
                  }
                  options={defaultOptions}
                  isDisabled={isDisabled}
                  onChange={field.onChange}
                />
                <FieldDescription>
                  <Trans>
                    The tag of a conversation that picks none: an embed or an API call without the
                    variable, an evaluation run. Without a default, a new conversation is refused,
                    and an evaluation run finds no document.
                  </Trans>
                </FieldDescription>
              </Field>
            )}
          />
        </div>
      ) : null}
    </div>
  )
}
