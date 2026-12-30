import type { EvaluationScheduleInputDto, ProjectParamsDto } from "@bayes-platform/eval-contracts"
export const scheduleKeys = {
  ofProject: (project: ProjectParamsDto, kind: EvaluationScheduleInputDto["kind"]) =>
    ["schedules", kind, project.organizationId, project.projectId] as const,
}
