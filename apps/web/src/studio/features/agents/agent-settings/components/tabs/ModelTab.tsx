import {
  DOCUMENT_UPDATE_PERMISSION,
  EmbeddingModelCatalog,
  updateAgentSettingsModelSchema,
} from "@bayes-platform/api-contracts"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@bayes-platform/ui/shad/form"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@bayes-platform/ui/shad/select"
import { Switch } from "@bayes-platform/ui/shad/switch"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { z } from "zod"
import { RestrictedFeature } from "@/common/components/RestrictedFeature"
import {
  describeModelOptionFields,
  findAgentModelEntry,
  isPriorityCallsAvailable,
  readModelOption,
} from "@/common/features/agents/agent-model.helpers"
import { updateAgentSettingsModel } from "@/common/features/agents/agent-settings/agent-settings.thunks"
import { selectAvailableModelsData } from "@/common/features/agents/agents.selectors"
import { selectCurrentProjectData } from "@/common/features/projects/projects.selectors"
import { useFeatureFlags } from "@/common/hooks/use-feature-flags"
import { useValue } from "@/common/hooks/use-value"
import { useAppDispatch, useAppSelector } from "@/common/store/hooks"
import { EmbeddingModelManager } from "@/studio/features/project-embedding-models/components/EmbeddingModelManager"
import { selectCompletedProjectEmbeddingModels } from "@/studio/features/project-embedding-models/project-embedding-models.selectors"
import { type AgentTabFormProps, useAutosave } from "../agent-tab-form.shared"
import { AgentModelSelect } from "./AgentModelSelect"
import { AgentTabLink } from "./AgentTabLink"
import { AgentTabSectionHeader } from "./AgentTabSectionHeader"
import {
  buildAgentModelSelectOptions,
  fromAgentModelSelectValue,
  isAgentModelChoiceAvailable,
  toAgentModelSelectValue,
} from "./agent-model-select.helpers"
import { ModelOptionsFields } from "./ModelOptionsFields"
import {
  buildModelTabDefaultValues,
  buildModelTabFields,
  modelOptionsForPickedModel,
} from "./model-tab.helpers"
import { VoiceSection } from "./VoiceSection"

type FormValues = z.infer<typeof updateAgentSettingsModelSchema>

export function ModelTab({
  agentSettings,
  saveControl,
  onOpenSourcesTab,
  hasVoice = false,
}: AgentTabFormProps & {
  /** Set for conversation agents: people can talk to them and listen to their replies. */
  hasVoice?: boolean
  /** Set for agents that search documents: links the embedding model to the documents searched. */
  onOpenSourcesTab?: () => void
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const project = useValue(selectCurrentProjectData)
  const { hasFeature } = useFeatureFlags(project)
  const catalog = useValue(selectAvailableModelsData)
  const completedEmbeddingModels = useAppSelector(selectCompletedProjectEmbeddingModels)
  // Enabling a model re-embeds every document of the project.
  const canManageEmbeddingModels = project.permissions.includes(DOCUMENT_UPDATE_PERMISSION)
  // A model is offered once the project finished embedding with it. Keep the agent's current
  // value listed even if it is no longer ready.
  const embeddingModelOptions = [
    ...new Set([
      ...completedEmbeddingModels.map((model) => model.modelName),
      agentSettings.embeddingModel,
    ]),
  ]

  // The contract schema, plus the temperature range of the selected model (from its schema).
  const formSchema = useMemo(
    () =>
      updateAgentSettingsModelSchema.superRefine((values, context) => {
        const range = describeModelOptionFields(
          findAgentModelEntry(catalog, values.model),
        ).temperature
        const temperature = readModelOption(values.providerOptions, ["temperature"])
        if (!range) return
        if (
          typeof temperature !== "number" ||
          Number.isNaN(temperature) ||
          (range.minimum !== undefined && temperature < range.minimum) ||
          (range.maximum !== undefined && temperature > range.maximum)
        )
          context.addIssue({
            code: "custom",
            path: ["providerOptions"],
            message: t("agentSettings:props.validation.temperatureInvalid"),
          })
      }),
    [catalog, t],
  )
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    shouldFocusError: false,
    defaultValues: buildModelTabDefaultValues(agentSettings),
  })

  // The priority tier only exists for Gemini 3.x and OpenAI models and needs the project flag.
  // It follows the model currently picked in the form, so switching to another provider hides it.
  const selectedModel = form.watch("model")
  const optionFields = describeModelOptionFields(findAgentModelEntry(catalog, selectedModel))
  const priorityCallsAvailable = isPriorityCallsAvailable({ hasFeature, model: selectedModel })

  const { onSubmit } = useAutosave({
    form,
    saveControl,
    save: async ({ values, changed }) => {
      const fields = buildModelTabFields({ values, changed, priorityCallsAvailable })
      await dispatch(updateAgentSettingsModel({ agentId: agentSettings.agentId, fields })).unwrap()
      // The form follows what was saved: without it, the hidden toggle would come back on when
      // the user returns to a model that offers the tier, while the draft has it off.
      if (fields.priorityCallsEnabled === false && values.priorityCallsEnabled)
        form.setValue("priorityCallsEnabled", false)
    },
  })

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4">
        <section className="space-y-4 rounded-lg border p-4">
          <AgentTabSectionHeader
            title={t("agentSettings:model.generation.title")}
            description={t("agentSettings:model.generation.description")}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="model"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("agentSettings:props.model")}</FormLabel>
                  <FormControl>
                    <AgentModelSelect
                      value={toAgentModelSelectValue({
                        model: field.value,
                        customModelId: form.watch("customModelId") ?? null,
                      })}
                      onChange={(value) => {
                        const choice = fromAgentModelSelectValue(catalog, value)
                        if (!choice) return
                        const modelChanges = choice.model !== field.value
                        field.onChange(choice.model)
                        form.setValue("customModelId", choice.customModelId, { shouldDirty: true })
                        if (modelChanges)
                          form.setValue(
                            "providerOptions",
                            modelOptionsForPickedModel({
                              catalog,
                              agentSettings,
                              model: choice.model,
                              currentOptions: form.getValues("providerOptions"),
                            }),
                            { shouldDirty: true },
                          )
                      }}
                      options={buildAgentModelSelectOptions({
                        catalog,
                        current: {
                          model: agentSettings.model,
                          customModelId: agentSettings.customModelId,
                        },
                        priorityCallsModel:
                          priorityCallsAvailable &&
                          !form.watch("customModelId") &&
                          form.watch("priorityCallsEnabled")
                            ? selectedModel
                            : null,
                        addedModelsGroup: t("agent:model.addedModelsGroup"),
                        formatDate: (isoDate) =>
                          new Date(isoDate).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          }),
                      })}
                      labels={{
                        placeholder: t("agentSettings:props.placeholders.model"),
                        searchPlaceholder: t("agent:model.searchPlaceholder"),
                        noResults: t("agent:model.noResults"),
                        tags: {
                          recommended: t("agent:model.tags.recommended"),
                          outsideEu: t("agent:model.tags.outsideEu"),
                          selfHosted: catalog.selfHostedBy
                            ? t("agent:model.tags.selfHostedBy", { operator: catalog.selfHostedBy })
                            : t("agent:model.tags.selfHosted"),
                          priority: t("agent:model.tags.priority"),
                          reasoning: t("agent:model.tags.reasoning"),
                        },
                        retires: (date, past) =>
                          t(past ? "agent:model.tags.retiredOn" : "agent:model.tags.retiresOn", {
                            date,
                          }),
                      }}
                    />
                  </FormControl>
                  {!isAgentModelChoiceAvailable(catalog, {
                    model: field.value,
                    customModelId: form.watch("customModelId") ?? null,
                  }) && (
                    <FormDescription className="text-destructive">
                      {t("agent:model.unavailable")}
                    </FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="providerOptions"
              render={({ field }) => (
                <FormItem className="contents">
                  <ModelOptionsFields
                    fields={optionFields}
                    value={field.value}
                    onChange={field.onChange}
                  />
                  <FormMessage className="md:col-span-2" />
                </FormItem>
              )}
            />
          </div>

          {priorityCallsAvailable && (
            <FormField
              control={form.control}
              name="priorityCallsEnabled"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4 border-t pt-4">
                  <div className="space-y-1">
                    <FormLabel>{t("agentSettings:model.priorityCalls.title")}</FormLabel>
                    <FormDescription>
                      {t("agentSettings:model.priorityCalls.description")}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
          )}
        </section>

        {hasVoice && <VoiceSection form={form} catalog={catalog} />}

        {/* The whole embedding section is a flagged beta: without it, agents keep their model. */}
        <RestrictedFeature feature="embedding-models">
          <section className="space-y-4 rounded-lg border p-4">
            <AgentTabSectionHeader
              title={t("agentSettings:model.embeddingModel.title")}
              description={t("agentSettings:model.embeddingModel.description")}
              action={canManageEmbeddingModels && <EmbeddingModelManager />}
            />
            <FormField
              control={form.control}
              name="embeddingModel"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between gap-4">
                    <FormLabel>{t("agentSettings:props.embeddingModel")}</FormLabel>
                    {onOpenSourcesTab && (
                      <AgentTabLink onClick={onOpenSourcesTab}>
                        {t("agentSettings:model.embeddingModel.chooseDocuments")}
                      </AgentTabLink>
                    )}
                  </div>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="md:w-1/2">
                        <SelectValue
                          placeholder={t("agentSettings:props.placeholders.embeddingModel")}
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {embeddingModelOptions.map((embeddingModel) => (
                        <SelectItem key={embeddingModel} value={embeddingModel}>
                          {EmbeddingModelCatalog[embeddingModel]?.label ?? embeddingModel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>{t("agentSettings:model.embeddingModel.help")}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </section>
        </RestrictedFeature>
      </form>
    </Form>
  )
}
