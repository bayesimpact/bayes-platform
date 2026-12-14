import { Column, JoinColumn, ManyToOne, OneToMany, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import { EvaluationConversationDataset } from "../evaluation-conversation-dataset.entity"
import { EvaluationConversationDatasetRecord } from "../records/evaluation-conversation-dataset-record.entity"

/**
 * A named part of a conversation dataset: some of its records, which a run can ask alone. A record
 * belongs to one subset at most, and the dataset holds the records of all its subsets.
 */
@ConnectEntity("evaluation_conversation_dataset_subset", "evaluationConversationDatasetId")
export class EvaluationConversationDatasetSubset extends ConnectEntityBase {
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_id", nullable: false })
  evaluationConversationDatasetId!: string
  @ManyToOne(
    () => EvaluationConversationDataset,
    (evaluationConversationDataset) => evaluationConversationDataset.subsets,
    { onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "evaluation_conversation_dataset_id" })
  evaluationConversationDataset!: Relation<EvaluationConversationDataset>

  @Column({ name: "name", nullable: false })
  name!: string

  @OneToMany(
    () => EvaluationConversationDatasetRecord,
    (record) => record.evaluationConversationDatasetSubset,
  )
  records!: EvaluationConversationDatasetRecord[]
}
