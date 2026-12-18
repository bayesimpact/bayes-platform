import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { Controller, type UseFormReturn, useWatch } from "react-hook-form"
import { describeModelOptionFields, optionsForPickedModel } from "@/lib/model-options"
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
import { SettingsSection } from "./SettingsSection"
import { SwitchSetting } from "./SwitchSetting"
import { TabLoadState } from "./TabLoadState"
import { VoiceSettingsFields } from "./VoiceSettingsFields"

export type ModelSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  project: ProjectParamsDto
  /**
   * The agent's models when the panel opened: going back to its model brings its own options
   * back, and a model the workspace no longer offers stays listed.
   */
  openedWith: Pick<
    AgentSettingsFormValues,
    | "model"
    | "customModelId"
    | "providerOptions"
    | "dictationModel"
    | "dictationCustomModelId"
    | "readAloudModel"
    | "readAloudCustomModelId"
  >
  isDisabled: boolean
  /** Whether the agent has a voice: a conversation agent does, an extraction agent has no chat. */
  hasVoice: boolean
  /** Whether the project's agents may call their model on the priority tier. */
  hasPriorityCalls: boolean
  /** Whether the project lets an agent choose its embedding model. */
  hasEmbeddingModels: boolean
  /** Whether the person may enable an embedding model on the project. */
  canManageEmbeddingModels: boolean
  /** Opens the tab of the documents searched, for an agent that searches documents. */
  onOpenSources?: () => void
}

/**
 * The models of the agent, in the two sections of the Studio of apps/web. Answer generation: the
 * model, among those the project offers, its temperature and thinking level when it has them,
 * and the priority tier where the provider and the project allow it. Document search: the
 * embedding model, in a project that lets an agent choose it. Between them, the voice of a
 * conversation agent.
 */
export function ModelSettingsFields({
  form,
  project,
  openedWith,
  isDisabled,
  hasVoice,
  hasPriorityCalls,
  hasEmbeddingModels,
  canManageEmbeddingModels,
  onOpenSources,
}: ModelSettingsFieldsProps) {
  const id = useId()
  // useQuery: the tab waits for the catalog with its own skeleton, beside a page that goes on.
  const catalog = useQuery(agentModelsQueryOptions(project))
  const model = useWatch({ control: form.control, name: "model" })
  const customModelId = useWatch({ control: form.control, name: "customModelId" })
  const isPriorityOn = useWatch({ control: form.control, name: "priorityCallsEnabled" })
  if (!catalog.data) {
    return (
      <TabLoadState
        isPending={catalog.isPending || catalog.isFetching}
        failure={<Trans>The models of this workspace could not load.</Trans>}
        onRetry={() => void catalog.refetch()}
      />
    )
  }
  const models = catalog.data
  const choice = { model, customModelId }
  const modelEntry = modelEntryOf(models, model)
  const optionFields = describeModelOptionFields(
    modelEntry?.optionsSchema ?? {},
    modelEntry?.locations ?? null,
  )
  // The priority tier follows the model picked in the form: another provider hides it.
  const canUsePriorityTier = hasPriorityCalls && hasPriorityTier(models, choice)

  const handlePick = (option: ModelOption) => {
    const picked = option.choice
    const isOpenedModel =
      picked.model === openedWith.model && picked.customModelId === openedWith.customModelId
    form.setValue("model", picked.model, { shouldValidate: true })
    form.setValue("customModelId", picked.customModelId)
    // The options of another model may not fit: a model starts on its own defaults, with the
    // thinking level the form holds when it accepts it.
    if (picked.model !== model) {
      form.setValue(
        "providerOptions",
        isOpenedModel
          ? openedWith.providerOptions
          : optionsForPickedModel(
              {
                defaultOptions: modelEntryOf(models, picked.model)?.defaultOptions ?? {},
                optionsSchema: modelEntryOf(models, picked.model)?.optionsSchema ?? {},
              },
              form.getValues("providerOptions"),
            ),
        { shouldValidate: true },
      )
    }
    // A model with no priority tier hides the switch: it goes off with it.
    if (!hasPriorityTier(models, picked)) form.setValue("priorityCallsEnabled", false)
  }

  return (
    <div className="flex flex-col gap-4">
      <SettingsSection
        title={<Trans>Answer generation</Trans>}
        description={<Trans>The model that writes the agent's answers.</Trans>}
      >
        <div className="grid gap-4 @2xl:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${id}-model`}>
              <Trans>Model</Trans>
            </FieldLabel>
            <ModelPicker
              id={`${id}-model`}
              options={modelOptionsOf(
                models,
                { model: openedWith.model, customModelId: openedWith.customModelId },
                {
                  priorityModel:
                    canUsePriorityTier && !customModelId && isPriorityOn ? model : null,
                },
              )}
              value={valueOfChoice(choice)}
              selfHostedBy={models.selfHostedBy}
              isDisabled={isDisabled}
              onChange={handlePick}
            />
            {isChoiceAvailable(models, choice) ? null : (
              <FieldDescription className="text-destructive">
                <Trans>This model is no longer available. Select a new model from the list.</Trans>
              </FieldDescription>
            )}
          </Field>
          <Controller
            control={form.control}
            name="providerOptions"
            render={({ field, fieldState }) => (
              <>
                <ModelOptionsFields
                  fields={optionFields}
                  value={field.value}
                  isDisabled={isDisabled}
                  isTemperatureInvalid={fieldState.invalid}
                  onChange={field.onChange}
                />
                {fieldState.invalid ? (
                  <FieldError className="@2xl:col-span-2">
                    <Trans>Temperature must be between 0.0 and 2.0</Trans>
                  </FieldError>
                ) : null}
              </>
            )}
          />
        </div>
        {canUsePriorityTier ? (
          <Controller
            control={form.control}
            name="priorityCallsEnabled"
            render={({ field }) => (
              <SwitchSetting
                className="border-t pt-4"
                title={<Trans>Priority calls</Trans>}
                description={
                  <Trans>Lower and more stable response time, at a higher cost per call.</Trans>
                }
                isChecked={field.value}
                isDisabled={isDisabled}
                onChange={field.onChange}
              />
            )}
          />
        ) : null}
      </SettingsSection>
      {hasVoice ? (
        <VoiceSettingsFields
          form={form}
          catalog={models}
          openedWith={openedWith}
          isDisabled={isDisabled}
        />
      ) : null}
      {/* The whole section is a flagged beta: without it, agents keep their embedding model. */}
      {hasEmbeddingModels ? (
        <EmbeddingModelField
          control={form.control}
          project={project}
          isDisabled={isDisabled}
          canManageModels={canManageEmbeddingModels}
          onOpenSources={onOpenSources}
        />
      ) : null}
    </div>
  )
}
