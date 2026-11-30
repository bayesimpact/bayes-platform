import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { Controller, type UseFormReturn, useWatch } from "react-hook-form"
import { describeModelOptionFields } from "@/lib/model-options"
import { agentModelsQueryOptions } from "../api/queries"
import {
  hasPriorityTier,
  isChoiceAvailable,
  type ModelOption,
  modelEntryOf,
  modelOptionsOf,
  valueOfChoice,
} from "../model-choices"
import type { AgentSettingsFormValues } from "../schemas"
import { EmbeddingModelField } from "./EmbeddingModelField"
import { ModelOptionsFields } from "./ModelOptionsFields"
import { ModelPicker } from "./ModelPicker"

export type ModelSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  project: ProjectParamsDto
  /** The agent's model when the panel opened: going back to it brings its own options back. */
  openedWith: Pick<AgentSettingsFormValues, "model" | "customModelId" | "providerOptions">
  isDisabled: boolean
  /** Whether the project's agents may call their model on the priority tier. */
  hasPriorityCalls: boolean
  /** Whether the project lets an agent choose its embedding model. */
  hasEmbeddingModels: boolean
}

/**
 * The model the agent runs and its options: the model, among those the project offers, its
 * temperature and thinking level when it has them, and the priority tier where the provider and
 * the project allow it.
 */
export function ModelSettingsFields({
  form,
  project,
  openedWith,
  isDisabled,
  hasPriorityCalls,
  hasEmbeddingModels,
}: ModelSettingsFieldsProps) {
  const id = useId()
  // useQuery: the tab waits for the catalog with its own skeleton, beside a page that goes on.
  const catalog = useQuery(agentModelsQueryOptions(project))
  const model = useWatch({ control: form.control, name: "model" })
  const customModelId = useWatch({ control: form.control, name: "customModelId" })
  if (catalog.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-40" />
      </div>
    )
  }
  if (!catalog.data) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        <Trans>The models of this project could not load.</Trans>
      </p>
    )
  }
  const models = catalog.data
  const choice = { model, customModelId }
  const optionFields = describeModelOptionFields(modelEntryOf(models, model)?.optionsSchema ?? {})
  const canUsePriorityTier = hasPriorityCalls && hasPriorityTier(models, choice)

  const handlePick = (option: ModelOption) => {
    const picked = option.choice
    const isOpenedModel =
      picked.model === openedWith.model && picked.customModelId === openedWith.customModelId
    form.setValue("model", picked.model, { shouldValidate: true })
    form.setValue("customModelId", picked.customModelId)
    // The options of another model may not fit: a model starts on its own defaults.
    if (picked.model !== model) {
      form.setValue(
        "providerOptions",
        isOpenedModel
          ? openedWith.providerOptions
          : (modelEntryOf(models, picked.model)?.defaultOptions ?? {}),
      )
    }
    // A model with no priority tier hides the toggle: it goes off with it.
    if (!hasPriorityTier(models, picked)) form.setValue("priorityCallsEnabled", false)
  }

  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor={`${id}-model`}>
          <Trans>Model</Trans>
        </FieldLabel>
        <ModelPicker
          id={`${id}-model`}
          options={modelOptionsOf(models, {
            model: openedWith.model,
            customModelId: openedWith.customModelId,
          })}
          value={valueOfChoice(choice)}
          isDisabled={isDisabled}
          onChange={handlePick}
        />
        {isChoiceAvailable(models, choice) ? null : (
          <FieldDescription className="text-destructive">
            <Trans>This project no longer offers this model. Pick another one.</Trans>
          </FieldDescription>
        )}
      </Field>
      <Controller
        control={form.control}
        name="providerOptions"
        render={({ field }) => (
          <ModelOptionsFields
            fields={optionFields}
            value={field.value}
            isDisabled={isDisabled}
            onChange={field.onChange}
          />
        )}
      />
      {canUsePriorityTier ? (
        <Controller
          control={form.control}
          name="priorityCallsEnabled"
          render={({ field }) => (
            <Field orientation="horizontal">
              <Checkbox
                id={`${id}-priority`}
                checked={field.value}
                disabled={isDisabled}
                onCheckedChange={(isChecked) => field.onChange(isChecked === true)}
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor={`${id}-priority`} className="font-normal">
                  <Trans>Priority calls</Trans>
                </FieldLabel>
                <FieldDescription>
                  <Trans>Lower and more stable response time, at a higher cost per call.</Trans>
                </FieldDescription>
              </div>
            </Field>
          )}
        />
      ) : null}
      {hasEmbeddingModels ? (
        <EmbeddingModelField control={form.control} project={project} isDisabled={isDisabled} />
      ) : null}
    </FieldGroup>
  )
}
