import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import {
  type DocumentsRagModeDto,
  type ProjectParamsDto,
  PUBLIC_DOCUMENTS_TAG_NAME,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { ExternalLinkIcon } from "lucide-react"
import { Controller, type UseFormReturn, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { documentTagsQueryOptions } from "@/features/conversation"
import { useCreateDocumentTag } from "../api/mutations"
import { resourceLibrariesQueryOptions } from "../api/queries"
import { leaveDocumentTagFilter } from "../document-tag-filter-form"
import { embeddingModelLabelOf } from "../embedding-models"
import type { AgentSettingsFormValues } from "../schemas"
import { AddItemPicker } from "./AddItemPicker"
import { DocumentTagFilterSettingsFields } from "./DocumentTagFilterSettingsFields"
import { LiveSettingNotice } from "./LiveSettingNotice"
import { RemovableBadge } from "./RemovableBadge"
import { SettingsSection } from "./SettingsSection"
import { SettingsTabLink } from "./SettingsTabLink"

export type SourcesSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  project: ProjectParamsDto
  isDisabled: boolean
  /** Opens the Model tab, in a project that lets an agent choose its embedding model. */
  onOpenModel?: () => void
}

/**
 * What the agent answers from, in the two sections of the Studio of apps/web: the documents of
 * its project, searched with its embedding model (set in the Model tab), all of them, none, or
 * those of some tags, and the resource libraries it can point to.
 */
export function SourcesSettingsFields({
  form,
  project,
  isDisabled,
  onOpenModel,
}: SourcesSettingsFieldsProps) {
  const { t } = useLingui()
  const { control } = form
  // useQuery: optional lists, each shown once known, beside settings that do not wait for them.
  const { data: tags = [] } = useQuery(documentTagsQueryOptions(project))
  const { data: libraries = [] } = useQuery(resourceLibrariesQueryOptions(project))
  const createTag = useCreateDocumentTag(project)
  const mode = useWatch({ control, name: "documentsRagMode" })
  const embeddingModel = useWatch({ control, name: "embeddingModel" })
  const model = embeddingModelLabelOf(embeddingModel)
  const modes: { value: DocumentsRagModeDto; label: string }[] = [
    { value: "none", label: t`Answer from model knowledge only` },
    { value: "all", label: t`Search across all documents` },
    // The choice of some tags needs tags; an agent already on it keeps the choice.
    ...(tags.length > 0 || mode === "tags"
      ? [{ value: "tags" as const, label: t`Search by document tags` }]
      : []),
  ]
  return (
    <div className="flex flex-col gap-4">
      <SettingsSection
        title={<Trans>Documents</Trans>}
        description={<Trans>The workspace's documents the agent searches to answer.</Trans>}
        action={
          mode !== "none" && onOpenModel ? (
            <SettingsTabLink onClick={onOpenModel}>
              <Trans>Embedding model: {model}</Trans>
            </SettingsTabLink>
          ) : null
        }
      >
        <div className="grid gap-4 @2xl:grid-cols-2">
          <Controller
            control={control}
            name="documentsRagMode"
            render={({ field }) => (
              <Field>
                <FieldLabel>
                  <Trans>Answer source</Trans>
                </FieldLabel>
                <ChoiceMenu
                  label={t`Answer source`}
                  value={field.value}
                  placeholder={t`Select document usage`}
                  options={modes}
                  isDisabled={isDisabled}
                  onChange={field.onChange}
                />
              </Field>
            )}
          />
        </div>
        {mode === "tags" && tags.length > 0 ? (
          <>
            <Controller
              control={control}
              name="documentTagIds"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>
                    <Trans>Document Tags</Trans>
                  </FieldLabel>
                  <LiveSettingNotice />
                  <div className="flex flex-wrap items-center gap-2">
                    {field.value.map((tagId) => {
                      const tag = tags.find((candidate) => candidate.id === tagId)
                      return (
                        <RemovableBadge
                          key={tagId}
                          name={tag?.name ?? t`Unknown Tag`}
                          description={
                            tag?.name === PUBLIC_DOCUMENTS_TAG_NAME
                              ? t`When a document with this tag appears as a source in a chat conversation, it can be downloaded by the user.`
                              : tag?.description
                          }
                          isDisabled={isDisabled}
                          onRemove={() => {
                            const remaining = field.value.filter((id) => id !== tagId)
                            field.onChange(remaining)
                            if (remaining.length < 2) {
                              form.setValue("documentTagFilterEnabled", false, {
                                shouldValidate: true,
                              })
                            }
                            // A conversation picks among the agent's tags: this one leaves the filter.
                            leaveDocumentTagFilter(form, tagId)
                          }}
                        />
                      )
                    })}
                    <AddItemPicker
                      label={<Trans>Add tag</Trans>}
                      searchPlaceholder={t`Search tags...`}
                      emptyText={<Trans>No tags found</Trans>}
                      items={tags
                        .filter((tag) => !field.value.includes(tag.id))
                        .map((tag) => ({ id: tag.id, label: tag.name }))}
                      isDisabled={isDisabled || createTag.isPending}
                      onAdd={(tagId) => field.onChange([...field.value, tagId])}
                      // The name of the public documents' tag is the platform's own.
                      canCreate={(name) => name.toLowerCase() !== PUBLIC_DOCUMENTS_TAG_NAME}
                      onCreate={(name) =>
                        createTag.mutate(name, {
                          onSuccess: (tag) => {
                            field.onChange([...field.value, tag.id])
                            toast.success(t`Document tag created successfully`)
                          },
                          onError: () => toast.error(t`Document tag creation failed`),
                        })
                      }
                    />
                  </div>
                  {fieldState.invalid ? (
                    <FieldError>
                      <Trans>Add one tag at least, or choose another answer source.</Trans>
                    </FieldError>
                  ) : null}
                </Field>
              )}
            />
            {/* Each conversation narrows the search to one of the tags just above. */}
            <DocumentTagFilterSettingsFields form={form} tags={tags} isDisabled={isDisabled} />
          </>
        ) : null}
      </SettingsSection>
      <SettingsSection
        title={
          <a
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
            href={`/studio/o/${project.organizationId}/p/${project.projectId}/resource-libraries`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Trans>Resource libraries</Trans>
            <ExternalLinkIcon aria-hidden className="size-3.5" />
          </a>
        }
        description={
          <Trans>
            The assistant can surface resources from the selected libraries when a user's request
            matches a resource's title or description.
          </Trans>
        }
      >
        <Controller
          control={control}
          name="resourceLibraryIds"
          render={({ field }) => (
            <Field>
              <LiveSettingNotice />
              <div className="flex flex-wrap items-center gap-2">
                {field.value.map((libraryId) => (
                  <RemovableBadge
                    key={libraryId}
                    name={
                      libraries.find((library) => library.id === libraryId)?.title ??
                      t`Unknown library`
                    }
                    isDisabled={isDisabled}
                    onRemove={() => field.onChange(field.value.filter((id) => id !== libraryId))}
                  />
                ))}
                <AddItemPicker
                  label={<Trans>Add library</Trans>}
                  searchPlaceholder={t`Search libraries...`}
                  emptyText={<Trans>No libraries found</Trans>}
                  items={libraries
                    .filter((library) => !field.value.includes(library.id))
                    .map((library) => ({ id: library.id, label: library.title }))}
                  isDisabled={isDisabled}
                  onAdd={(libraryId) => field.onChange([...field.value, libraryId])}
                />
              </div>
            </Field>
          )}
        />
      </SettingsSection>
    </div>
  )
}
