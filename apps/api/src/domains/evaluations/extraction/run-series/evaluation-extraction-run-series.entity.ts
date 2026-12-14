import { Column, JoinColumn, ManyToOne, OneToMany, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import type { Agent } from "@/domains/agents/agent.entity"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { User } from "@/domains/users/user.entity"
import { EvaluationExtractionDataset } from "../datasets/evaluation-extraction-dataset.entity"
import {
  EvaluationExtractionRun,
  type EvaluationExtractionRunKeyMapping,
} from "../runs/evaluation-extraction-run.entity"

/** The same run started several times, to measure how stable the agent is. */
@ConnectEntity("evaluation_extraction_run_series")
export class EvaluationExtractionRunSeries extends ConnectEntityBase {
  @Column({ type: "uuid", name: "evaluation_extraction_dataset_id", nullable: false })
  evaluationExtractionDatasetId!: string
  @ManyToOne(() => EvaluationExtractionDataset, { onDelete: "CASCADE" })
  @JoinColumn({ name: "evaluation_extraction_dataset_id" })
  evaluationExtractionDataset!: Relation<EvaluationExtractionDataset>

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

  @Column({ name: "key_mapping", type: "jsonb", nullable: false })
  keyMapping!: EvaluationExtractionRunKeyMapping

  @Column({ type: "int", name: "repetitions", nullable: false })
  repetitions!: number

  /** The first records of the dataset the runs use: none when they use them all. */
  @Column({ type: "int", name: "record_limit", nullable: true })
  recordLimit!: number | null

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
    () => EvaluationExtractionRun,
    (run) => run.series,
  )
  runs!: EvaluationExtractionRun[]
}
