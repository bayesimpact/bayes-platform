import type { AgentModel } from "@bayes-platform/api-contracts"
import { Column, Index, JoinColumn, ManyToOne, OneToMany, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import type { Agent } from "@/domains/agents/agent.entity"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { User } from "@/domains/users/user.entity"
import { EvaluationConversationDataset } from "../datasets/evaluation-conversation-dataset.entity"
import { EvaluationConversationDatasetSubset } from "../datasets/subsets/evaluation-conversation-dataset-subset.entity"
import { EvaluationJudgeInstruction } from "../judge-instructions/evaluation-judge-instruction.entity"
import { EvaluationConversationRun } from "../runs/evaluation-conversation-run.entity"

/** The same run started several times, to measure how stable the agent is. */
@ConnectEntity("evaluation_conversation_run_series")
export class EvaluationConversationRunSeries extends ConnectEntityBase {
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_id", nullable: false })
  evaluationConversationDatasetId!: string
  @ManyToOne(() => EvaluationConversationDataset, { onDelete: "CASCADE" })
  @JoinColumn({ name: "evaluation_conversation_dataset_id" })
  evaluationConversationDataset!: Relation<EvaluationConversationDataset>

  /** The subset of the dataset every run asks alone: none when they ask the whole dataset. */
  // Indexed: deleting a subset deletes the series that asked it, with their runs.
  @Index()
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_subset_id", nullable: true })
  evaluationConversationDatasetSubsetId!: string | null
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

  @Column({ type: "int", name: "repetitions", nullable: false })
  repetitions!: number

  /** The first records of the dataset, or of its subset, the runs use: none for all of them. */
  @Column({ type: "int", name: "record_limit", nullable: true })
  recordLimit!: number | null

  @Column({ type: "varchar", name: "judge_model", default: "gemini-2.5-flash" })
  judgeModel!: AgentModel

  @Column({ type: "text", name: "judge_instructions", nullable: true })
  judgeInstructions!: string | null

  /** The saved instructions the judge got: none when they were never saved. */
  @Column({ type: "uuid", name: "judge_instruction_id", nullable: true })
  judgeInstructionId!: string | null
  @ManyToOne(() => EvaluationJudgeInstruction, { onDelete: "SET NULL" })
  @JoinColumn({ name: "judge_instruction_id" })
  judgeInstruction?: Relation<EvaluationJudgeInstruction> | null

  @Column({ type: "text", name: "description", nullable: true })
  description!: string | null

  @Column({ type: "uuid", name: "created_by_id", nullable: true })
  createdById!: string | null
  @ManyToOne(() => User, { onDelete: "SET NULL" })
  @JoinColumn({ name: "created_by_id" })
  createdBy?: Relation<User> | null

  /** The dataset records every run of the series uses, in order, fixed when the series starts. */
  @Column({ type: "jsonb", name: "dataset_record_ids", nullable: false })
  datasetRecordIds!: string[]

  @OneToMany(
    () => EvaluationConversationRun,
    (run) => run.series,
  )
  runs!: EvaluationConversationRun[]
}
