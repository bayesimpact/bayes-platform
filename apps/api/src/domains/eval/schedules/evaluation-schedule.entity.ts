import type { EvaluationScheduleInputDto, ScheduleStatusDto } from "@bayes-platform/eval-contracts"
import { Column, Index, JoinColumn, ManyToOne, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import type { Agent } from "@/domains/agents/agent.entity"
import type { EvaluationConversationDataset } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.entity"
import type { EvaluationConversationDatasetSubset } from "@/domains/evaluations/conversation/datasets/subsets/evaluation-conversation-dataset-subset.entity"
import type { EvaluationExtractionDataset } from "@/domains/evaluations/extraction/datasets/evaluation-extraction-dataset.entity"
import type { User } from "@/domains/users/user.entity"

/** Written in the same transaction as the runs. Replays always use the same BullMQ job IDs. */
export type PendingDispatch = {
  settingsId: string
  revision: number
  runIds: string[]
  datasetRecordIds: string[]
  sent: number
  scheduledAt: number
}

@ConnectEntity("evaluation_schedule", "agentId")
export class EvaluationSchedule extends ConnectEntityBase {
  @Column({ type: "uuid", name: "agent_id" })
  agentId!: string
  @ManyToOne("Agent", { onDelete: "CASCADE" })
  @JoinColumn({ name: "agent_id" })
  agent!: Relation<Agent>

  @Column({ type: "uuid", name: "created_by_id" })
  createdById!: string
  @ManyToOne("User", { onDelete: "CASCADE" })
  @JoinColumn({ name: "created_by_id" })
  createdBy!: Relation<User>

  @Index()
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_id", nullable: true })
  conversationDatasetId!: string | null
  @ManyToOne("EvaluationConversationDataset", { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "evaluation_conversation_dataset_id" })
  conversationDataset?: Relation<EvaluationConversationDataset> | null

  @Index()
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_subset_id", nullable: true })
  subsetId!: string | null
  @ManyToOne("EvaluationConversationDatasetSubset", { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "evaluation_conversation_dataset_subset_id" })
  subset?: Relation<EvaluationConversationDatasetSubset> | null

  @Index()
  @Column({ type: "uuid", name: "evaluation_extraction_dataset_id", nullable: true })
  extractionDatasetId!: string | null
  @ManyToOne("EvaluationExtractionDataset", { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "evaluation_extraction_dataset_id" })
  extractionDataset?: Relation<EvaluationExtractionDataset> | null

  @Column({ type: "jsonb" })
  configuration!: EvaluationScheduleInputDto

  @Index()
  @Column({ type: "timestamptz", name: "next_run_at" })
  nextRunAt!: Date

  @Column({ type: "uuid", name: "last_agent_settings_id", nullable: true })
  lastAgentSettingsId!: string | null

  @Column({ type: "timestamptz", name: "last_run_at", nullable: true })
  lastRunAt!: Date | null

  @Column({ type: "jsonb", name: "pending_dispatch", nullable: true })
  pendingDispatch!: PendingDispatch | null

  @Column({ type: "int", name: "last_revision", nullable: true })
  lastRevision!: number | null

  @Column({ type: "varchar", default: "waiting" })
  status!: ScheduleStatusDto
}
