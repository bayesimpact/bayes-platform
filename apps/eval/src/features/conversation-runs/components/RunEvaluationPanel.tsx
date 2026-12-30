import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { NativeSelect, NativeSelectOption } from "@bayes-platform/app-ui/components/native-select"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import type {
  AgentParamsDto,
  ConversationDatasetOutputDto,
  ConversationRunSeriesInputDto,
} from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { PlayIcon } from "lucide-react"
import { useId } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { AgentVersionPicker } from "@/components/shared/AgentVersionPicker"
import type { MutationLike } from "@/components/shared/mutation-like"
import { RepetitionsField } from "@/components/shared/RepetitionsField"
import type { EvaluationAgent } from "@/features/agents"
import { agentVersionsQueryOptions } from "@/features/agents"
import { ScheduleField, useRunSchedule } from "@/features/schedules"
import { useStartRunSeries } from "@/hooks/use-start-run-series"
import { isSubsetDeleted, subsetOf } from "@/lib/dataset-subsets"
import { useStartConversationRun } from "../api/mutations"
import { judgeInstructionsQueryOptions, judgeModelsQueryOptions } from "../api/queries"
import { conversationRunFormSchema } from "../schemas"
import { JudgeInstructionsField } from "./JudgeInstructionsField"
import { RunDescriptionField } from "./RunDescriptionField"
import { RunRecordsFields } from "./RunRecordsFields"

export type RunEvaluationPanelProps = {
  /** The id of its tab in the side panel. */
  id: string
  agent: EvaluationAgent
  agentParams: AgentParamsDto
  dataset: ConversationDatasetOutputDto
  /** The subset of the dataset the form starts with, as the records the page shows: none for all. */
  defaultSubsetId: string | null
  /**
   * Starts a series of runs, for a project that may repeat an evaluation: none hides the
   * repetitions. The page passes it, since the series' feature uses this one.
   */
  startSeries: MutationLike<ConversationRunSeriesInputDto, { id: string }> | null
  onClose: () => void
}

/**
 * The side panel of a dataset's page that starts an evaluation of the agent over it, or over one of
 * its subsets: a saved version of the agent answers the records, and a judge model grades each
 * answer. Once started, the run's page opens.
 */
export function RunEvaluationPanel({
  id,
  agent,
  agentParams,
  dataset,
  defaultSubsetId,
  startSeries,
  onClose,
}: RunEvaluationPanelProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const startSeriesOf = useStartRunSeries(agentParams, dataset.id)
  const formId = useId()
  const judgeModelId = useId()
  const { data: versions } = useSuspenseQuery(agentVersionsQueryOptions(agentParams))
  const { data: judge } = useSuspenseQuery(judgeModelsQueryOptions(agentParams))
  const { data: judgeInstructions } = useSuspenseQuery(judgeInstructionsQueryOptions(agentParams))
  const startRun = useStartConversationRun(agentParams)
  // The version in production first: it is the one the agent's users talk to.
  const defaultVersion = versions.find((version) => version.isProduction) ?? versions[0]
  const form = useForm({
    resolver: zodResolver(conversationRunFormSchema),
    defaultValues: {
      weekly: null,
      versionId: defaultVersion?.id ?? "",
      judgeModel: judge.models.some((model) => model.model === judge.defaultModel)
        ? judge.defaultModel
        : (judge.models[0]?.model ?? ""),
      judgeInstructions: "",
      judgeInstructionId: null,
      description: "",
      // A subset deleted since the page named it leaves the whole dataset.
      subsetId: dataset.subsets.some((subset) => subset.id === defaultSubsetId)
        ? defaultSubsetId
        : null,
      scope: "all" as const,
      limitedCount: 1,
      repetitions: 1,
    },
  })
  const weekly = useWatch({ control: form.control, name: "weekly" })
  const schedule = useRunSchedule(agent, agentParams, onClose)
  const selectedId = useWatch({ control: form.control, name: "versionId" })
  const isProduction = versions.some((version) => version.id === selectedId && version.isProduction)
  const agentName = agent.name
  const datasetName = dataset.name
  const subsetId = useWatch({ control: form.control, name: "subsetId" })
  const subset = subsetOf(dataset.subsets, subsetId)
  // A subset deleted since it was chosen asks nothing: the run waits for another choice, rather
  // than ask the whole dataset, which may be far larger.
  const hasDeletedSubset = isSubsetDeleted(dataset.subsets, subsetId)
  // A subset with no record has nothing to ask.
  const isSubsetEmpty = subset?.recordCount === 0
  const hasJudgeModel = judge.models.length > 0
  const canStart = hasJudgeModel && !isSubsetEmpty && !hasDeletedSubset
  const isStarting = startRun.isPending || (startSeries?.isPending ?? false)
  const handleSubmit = form.handleSubmit((values) => {
    const version = versions.find((candidate) => candidate.id === values.versionId)
    if (!version) return
    const runInput = {
      agentId: agentParams.agentId,
      agentSettingsRevision: version.revision,
      datasetId: dataset.id,
      subsetId: values.subsetId,
      judgeModel: values.judgeModel,
      judgeInstructions: values.judgeInstructions.trim() || null,
      judgeInstructionId: values.judgeInstructionId,
      description: values.description || null,
    }
    const recordLimit = values.scope === "limited" ? values.limitedCount : null
    if (values.weekly) {
      if (isProduction && schedule.isEnabled)
        schedule.save({
          ...runInput,
          ...values.weekly,
          kind: "conversation",
          agentSettingsRevision: null,
          repetitions: values.repetitions,
          recordLimit,
        })
      return
    }
    if (startSeries && values.repetitions > 1) {
      startSeriesOf(startSeries, { ...runInput, repetitions: values.repetitions, recordLimit })
      return
    }
    startRun.mutate(
      { ...runInput, recordLimit },
      {
        onSuccess: (run) => {
          toast.success(t`The evaluation started.`)
          void navigate({
            to: "/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/runs/$runId",
            params: { ...agentParams, datasetId: dataset.id, runId: run.id },
          })
        },
        onError: () => toast.error(t`The evaluation could not start. Try again.`),
      },
    )
  })
  return (
    // A tab of the side panel, which the dataset page's Run evaluation opens.
    <SidePanel
      id={id}
      title={<Trans>Run an evaluation</Trans>}
      description={
        <Trans>
          {agentName} answers the records of {datasetName}, and a judge model grades each answer
          against the expected output.
        </Trans>
      }
      onClose={onClose}
      takesFocus
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={schedule.isPending || (!!weekly && !isProduction) || !canStart || isStarting}
          >
            <PlayIcon data-icon="inline-start" aria-hidden />
            {weekly ? <Trans comment="Verb">Schedule</Trans> : <Trans comment="Verb">Run</Trans>}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => void handleSubmit(event)}
        className="flex flex-col gap-6"
        noValidate
      >
        <Controller
          control={form.control}
          name="versionId"
          render={({ field, fieldState }) => (
            <AgentVersionPicker
              isLocked={!!weekly}
              versions={versions}
              agentName={agentName}
              selectedId={field.value}
              onSelect={field.onChange}
              description={<Trans>A run evaluates a saved version, never the draft.</Trans>}
              selectedNote={<Trans>The evaluation uses this version</Trans>}
              error={
                fieldState.invalid ? (
                  <Trans>Choose the version the evaluation uses.</Trans>
                ) : undefined
              }
            />
          )}
        />
        <Controller
          control={form.control}
          name="judgeModel"
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={judgeModelId}>
                <Trans comment="The model that grades the answers of an evaluation">
                  Judge model
                </Trans>
              </FieldLabel>
              <NativeSelect id={judgeModelId} {...field}>
                {judge.models.map((model) => {
                  const name = model.model
                  return (
                    <NativeSelectOption key={name} value={name}>
                      {model.deprecation && model.servedOutsideEu
                        ? t`${name} (deprecated, non-EU)`
                        : model.deprecation
                          ? t`${name} (deprecated)`
                          : model.servedOutsideEu
                            ? t`${name} (non-EU)`
                            : name}
                    </NativeSelectOption>
                  )
                })}
              </NativeSelect>
              {hasJudgeModel ? (
                <FieldDescription>
                  <Trans>The model that compares each answer with the expected output.</Trans>
                </FieldDescription>
              ) : (
                <FieldError>
                  <Trans>
                    No model of this workspace can judge an evaluation. Ask an admin of the
                    workspace to make one available.
                  </Trans>
                </FieldError>
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="judgeInstructionId"
          render={({ field: pickedField }) => (
            <Controller
              control={form.control}
              name="judgeInstructions"
              render={({ field: textField, fieldState }) => (
                <JudgeInstructionsField
                  instructions={judgeInstructions}
                  selectedId={pickedField.value}
                  onSelect={(instruction) => {
                    pickedField.onChange(instruction?.id ?? null)
                    textField.onChange(instruction?.content ?? "")
                  }}
                  value={textField.value}
                  onChange={textField.onChange}
                  onBlur={textField.onBlur}
                  isInvalid={fieldState.invalid}
                />
              )}
            />
          )}
        />
        <Controller
          control={form.control}
          name="description"
          render={({ field, fieldState }) => (
            <RunDescriptionField
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              isInvalid={fieldState.invalid}
            />
          )}
        />
        <RunRecordsFields
          control={form.control}
          dataset={dataset}
          subset={subset}
          isSubsetDeleted={hasDeletedSubset}
        />
        {startSeries ? (
          <Controller
            control={form.control}
            name="repetitions"
            render={({ field, fieldState }) => (
              <RepetitionsField
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                isInvalid={fieldState.invalid}
              />
            )}
          />
        ) : null}
        {schedule.isEnabled ? (
          <Controller
            control={form.control}
            name="weekly"
            render={({ field, fieldState }) => (
              <ScheduleField
                isProduction={isProduction}
                value={field.value}
                onChange={field.onChange}
                isInvalid={fieldState.invalid}
              />
            )}
          />
        ) : null}
      </form>
    </SidePanel>
  )
}
