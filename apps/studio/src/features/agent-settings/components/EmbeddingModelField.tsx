import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { type Control, Controller } from "react-hook-form"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { embeddingModelsQueryOptions } from "../api/queries"
import { embeddingModelLabelOf } from "../embedding-models"
import type { AgentSettingsFormValues } from "../schemas"
import { EmbeddingModelManager } from "./EmbeddingModelManager"
import { SettingsSection } from "./SettingsSection"
import { SettingsTabLink } from "./SettingsTabLink"

export type EmbeddingModelFieldProps = {
  control: Control<AgentSettingsFormValues>
  project: ProjectParamsDto
  isDisabled: boolean
  /** Whether the person may enable an embedding model, which embeds the project's documents again. */
  canManageModels: boolean
  /** Opens the tab of the documents searched, for an agent that searches documents. */
  onOpenSources?: () => void
}

/**
 * The embedding model the agent searches its project's documents with, among those the project
 * finished embedding with. The agent's own stays listed, ready or not.
 */
export function EmbeddingModelField({
  control,
  project,
  isDisabled,
  canManageModels,
  onOpenSources,
}: EmbeddingModelFieldProps) {
  const { t } = useLingui()
  // useQuery: optional data: until it is known, the list holds the agent's own model alone.
  const { data: models = [] } = useQuery(embeddingModelsQueryOptions(project))
  const readyModels = models
    .filter((model) => model.status === "completed")
    .map((model) => model.modelName)
  return (
    <SettingsSection
      title={<Trans>Document search</Trans>}
      description={
        <Trans>
          The model that finds the passages of the workspace's documents that match each question.
        </Trans>
      }
      action={canManageModels ? <EmbeddingModelManager project={project} /> : null}
    >
      <Controller
        control={control}
        name="embeddingModel"
        render={({ field }) => (
          <Field>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <FieldLabel>
                <Trans>Embedding model</Trans>
              </FieldLabel>
              {onOpenSources ? (
                <SettingsTabLink onClick={onOpenSources}>
                  <Trans>Choose the documents searched</Trans>
                </SettingsTabLink>
              ) : null}
            </div>
            <ChoiceMenu
              label={t`Embedding model`}
              value={field.value}
              placeholder={t`Select embedding model`}
              className="@2xl:w-1/2"
              options={[...new Set([...readyModels, field.value])].map((model) => ({
                value: model,
                label: embeddingModelLabelOf(model),
              }))}
              isDisabled={isDisabled}
              onChange={field.onChange}
            />
            <FieldDescription>
              <Trans>
                A model appears once the workspace finished embedding its documents with it.
              </Trans>
            </FieldDescription>
          </Field>
        )}
      />
    </SettingsSection>
  )
}
