import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import type { DocumentsRagModeDto, ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { type Control, Controller, useWatch } from "react-hook-form"
import { documentTagsQueryOptions, resourceLibrariesQueryOptions } from "../api/queries"
import type { AgentSettingsFormValues } from "../schemas"
import { CheckboxList } from "./CheckboxList"
import { ChoiceMenu } from "./ChoiceMenu"
import { LiveSettingNotice } from "./LiveSettingNotice"

export type SourcesSettingsFieldsProps = {
  control: Control<AgentSettingsFormValues>
  project: ProjectParamsDto
  isDisabled: boolean
}

/**
 * What the agent answers from: the documents of its project, all of them, none, or those of
 * some tags, and the resource libraries it can point to.
 */
export function SourcesSettingsFields({
  control,
  project,
  isDisabled,
}: SourcesSettingsFieldsProps) {
  const { t } = useLingui()
  // useQuery: optional lists, each shown once known, beside settings that do not wait for them.
  const { data: tags = [] } = useQuery(documentTagsQueryOptions(project))
  const { data: libraries = [] } = useQuery(resourceLibrariesQueryOptions(project))
  const mode = useWatch({ control, name: "documentsRagMode" })
  const modes: { value: DocumentsRagModeDto; label: string }[] = [
    { value: "none", label: t`Answer from model knowledge only` },
    { value: "all", label: t`Search across all documents` },
    // The choice of some tags needs tags; an agent already on it keeps the choice.
    ...(tags.length > 0 || mode === "tags"
      ? [{ value: "tags" as const, label: t`Search by document tags` }]
      : []),
  ]
  return (
    <FieldGroup>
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
              options={modes}
              isDisabled={isDisabled}
              onChange={field.onChange}
            />
          </Field>
        )}
      />
      {mode === "tags" ? (
        <Controller
          control={control}
          name="documentTagIds"
          render={({ field, fieldState }) => (
            <fieldset className="flex flex-col gap-3">
              <legend className="text-sm font-medium">
                <Trans>Document Tags</Trans>
              </legend>
              <LiveSettingNotice />
              <CheckboxList
                items={tags.map((tag) => ({
                  id: tag.id,
                  label: tag.name,
                  description: tag.description,
                }))}
                value={field.value}
                isDisabled={isDisabled}
                onChange={field.onChange}
              />
              {fieldState.invalid ? (
                <FieldError>
                  <Trans>Tick one tag at least, or choose another way to search.</Trans>
                </FieldError>
              ) : null}
            </fieldset>
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="resourceLibraryIds"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-medium">
              <Trans>Resource libraries</Trans>
            </legend>
            <FieldDescription>
              <Trans>
                The assistant can surface resources from the selected libraries when a user's
                request matches a resource's title or description.
              </Trans>
            </FieldDescription>
            <LiveSettingNotice />
            {libraries.length > 0 ? (
              <CheckboxList
                items={libraries.map((library) => ({ id: library.id, label: library.title }))}
                value={field.value}
                isDisabled={isDisabled}
                onChange={field.onChange}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                <Trans>This project has no resource library yet.</Trans>
              </p>
            )}
          </fieldset>
        )}
      />
    </FieldGroup>
  )
}
