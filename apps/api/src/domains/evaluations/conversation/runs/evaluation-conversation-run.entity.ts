import type { AgentModel } from "@bayes-platform/api-contracts"
import { Column, Index, JoinColumn, ManyToOne, OneToMany, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import type { Agent } from "@/domains/agents/agent.entity"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { EvaluationConversationDataset } from "../datasets/evaluation-conversation-dataset.entity"
import { EvaluationConversationDatasetSubset } from "../datasets/subsets/evaluation-conversation-dataset-subset.entity"
import { EvaluationJudgeInstruction } from "../judge-instructions/evaluation-judge-instruction.entity"
import type { EvaluationConversationRunSeries } from "../run-series/evaluation-conversation-run-series.entity"
import { EvaluationConversationRunRecord } from "./records/evaluation-conversation-run-record.entity"

export const EVALUATION_CONVERSATION_RUN_STATUSES = [
  "pending",
  "running",
  "completed",
  "failed",
  "cancelled",
] as const
export type EvaluationConversationRunStatus = (typeof EVALUATION_CONVERSATION_RUN_STATUSES)[number]

export type EvaluationConversationRunSummary = {
  averageScore: number | null
  errors: number
  graded: number
  running: number
  total: number
}

@ConnectEntity("evaluation_conversation_run")
export class EvaluationConversationRun extends ConnectEntityBase {
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_id", nullable: false })
  evaluationConversationDatasetId!: string
  @ManyToOne(
    () => EvaluationConversationDataset,
    (evaluationConversationDataset: EvaluationConversationDataset) =>
      evaluationConversationDataset.id,
  )
  @JoinColumn({ name: "evaluation_conversation_dataset_id" })
  evaluationConversationDataset!: Relation<EvaluationConversationDataset>

  /** The subset of the dataset the run asks alone: none when it asks the whole dataset. */
  // Indexed: deleting a subset finds the runs that asked it, then deletes them.
  @Index()
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_subset_id", nullable: true })
  evaluationConversationDatasetSubsetId!: string | null
  // Deleting a subset deletes the runs that asked it: the service removes their pending jobs first.
  @ManyToOne(() => EvaluationConversationDatasetSubset, { onDelete: "CASCADE", nullable: true })
  @JoinColumn({ name: "evaluation_conversation_dataset_subset_id" })
  evaluationConversationDatasetSubset?: Relation<EvaluationConversationDatasetSubset> | null

  @Column({ type: "uuid", name: "agent_id", nullable: false })
  agentId!: string
  @ManyToOne("Agent", (agent: Agent) => agent.id)
  @JoinColumn({ name: "agent_id" })
  agent!: Relation<Agent>

  @Column({ type: "uuid", name: "agent_settings_id", nullable: false })
  agentSettingsId!: string
  @ManyToOne("AgentSettings", (agentSettings: AgentSettings) => agentSettings.id, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "agent_settings_id" })
  agentSettings!: AgentSettings

  /** The series the run belongs to: none for a run started alone. */
  @Index()
  @Column({ type: "uuid", name: "series_id", nullable: true })
  seriesId!: string | null
  @ManyToOne(
    "EvaluationConversationRunSeries",
    (series: EvaluationConversationRunSeries) => series.runs,
    {
      onDelete: "CASCADE",
    },
  )
  @JoinColumn({ name: "series_id" })
  series?: Relation<EvaluationConversationRunSeries> | null

  /** Its place in the series, from 1. */
  @Column({ type: "int", name: "series_position", nullable: true })
  seriesPosition!: number | null

  @Column({ type: "varchar", default: "pending" })
  status!: EvaluationConversationRunStatus

  @Column({ type: "varchar", name: "judge_model", default: "gemini-2.5-flash" })
  judgeModel!: AgentModel

  // Optional extra instructions injected into the judge's grading prompt.
  @Column({ type: "text", name: "judge_instructions", nullable: true })
  judgeInstructions!: string | null

  /** The saved instructions the judge got: none when they were never saved. */
  @Column({ type: "uuid", name: "judge_instruction_id", nullable: true })
  judgeInstructionId!: string | null
  @ManyToOne(() => EvaluationJudgeInstruction, { onDelete: "SET NULL" })
  @JoinColumn({ name: "judge_instruction_id" })
  judgeInstruction?: Relation<EvaluationJudgeInstruction> | null

  /** What a person or an MCP client wrote about the run: why it was made, what it showed. */
  @Column({ type: "text", name: "description", nullable: true })
  description!: string | null

  @Column({ name: "summary", type: "jsonb", nullable: true })
  summary!: EvaluationConversationRunSummary | null

  @OneToMany(
    () => EvaluationConversationRunRecord,
    (record) => record.evaluationConversationRun,
  )
  records!: EvaluationConversationRunRecord[]
}
