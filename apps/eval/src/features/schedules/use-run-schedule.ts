import {
  type AgentParamsDto,
  EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
  type EvaluationScheduleInputDto,
} from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import { toast } from "sonner"
import { type EvaluationAgent, hasProjectFeature } from "@/features/agents"
import { useCreateSchedule } from "./api/mutations"

export type WeeklyTime = Pick<EvaluationScheduleInputDto, "weekday" | "time" | "timeZone">

export function useRunSchedule(
  agent: EvaluationAgent,
  params: AgentParamsDto,
  onClose: () => void,
) {
  const { t } = useLingui()
  const create = useCreateSchedule(params)
  const isEnabled = hasProjectFeature(agent.project, EVAL_SCHEDULED_RUNS_FEATURE_FLAG)
  return {
    isEnabled,
    isPending: create.isPending,
    save: (input: EvaluationScheduleInputDto) =>
      create.mutate(input, {
        onSuccess: () => {
          toast.success(t`Evaluation scheduled.`)
          onClose()
        },
        onError: () => toast.error(t`Could not schedule the evaluation.`),
      }),
  }
}
