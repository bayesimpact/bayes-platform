import type { AgentParamsDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import type { MutationLike } from "@/components/shared/mutation-like"

/**
 * What the form that starts an evaluation does with more than one repetition, whatever the type
 * of its agent: it starts a series, says so, and opens the series' page. A series that cannot
 * start says so, and the form stays.
 */
export function useStartRunSeries(agentParams: AgentParamsDto, datasetId: string) {
  const { t } = useLingui()
  const navigate = useNavigate()
  return <TInput>(startSeries: MutationLike<TInput, { id: string }>, input: TInput) =>
    startSeries.mutate(input, {
      onSuccess: (series) => {
        toast.success(t`The series started.`)
        void navigate({
          to: "/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/series/$seriesId",
          params: { ...agentParams, datasetId, seriesId: series.id },
        })
      },
      onError: () => toast.error(t`The series could not start. Try again.`),
    })
}
