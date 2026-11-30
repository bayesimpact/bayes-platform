import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { type Control, Controller } from "react-hook-form"
import { readyEmbeddingModelsQueryOptions } from "../api/queries"
import type { AgentSettingsFormValues } from "../schemas"
import { ChoiceMenu } from "./ChoiceMenu"

export type EmbeddingModelFieldProps = {
  control: Control<AgentSettingsFormValues>
  project: ProjectParamsDto
  isDisabled: boolean
}

/**
 * The embedding model the agent searches its project's documents with, among those the project
 * finished embedding with. The agent's own stays listed, ready or not.
 */
export function EmbeddingModelField({ control, project, isDisabled }: EmbeddingModelFieldProps) {
  const { t } = useLingui()
  // useQuery: optional data: until it is known, the list holds the agent's own model alone.
  const { data: readyModels = [] } = useQuery(readyEmbeddingModelsQueryOptions(project))
  return (
    <Controller
      control={control}
      name="embeddingModel"
      render={({ field }) => (
        <Field>
          <FieldLabel>
            <Trans>Embedding model</Trans>
          </FieldLabel>
          <ChoiceMenu
            label={t`Embedding model`}
            value={field.value}
            options={[...new Set([...readyModels, field.value])].map((model) => ({
              value: model,
              label: model,
            }))}
            isDisabled={isDisabled}
            onChange={field.onChange}
          />
          <FieldDescription>
            <Trans>
              The model that finds the passages of the project's documents that match each question.
              A model appears once the project finished embedding its documents with it.
            </Trans>
          </FieldDescription>
        </Field>
      )}
    />
  )
}
