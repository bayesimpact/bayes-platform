import { Column, Index, JoinColumn, ManyToOne, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import { EvaluationConversationDataset } from "../evaluation-conversation-dataset.entity"
import { EvaluationConversationDatasetSubset } from "../subsets/evaluation-conversation-dataset-subset.entity"
import type {
  EvaluationConversationDatasetRecordOrigin,
  EvaluationConversationDatasetRecordStatus,
} from "./evaluation-conversation-dataset-record.types"

@ConnectEntity("evaluation_conversation_dataset_record")
export class EvaluationConversationDatasetRecord extends ConnectEntityBase {
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_id", nullable: false })
  evaluationConversationDatasetId!: string
  @ManyToOne(
    () => EvaluationConversationDataset,
    (evaluationConversationDataset) => evaluationConversationDataset.records,
    { onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "evaluation_conversation_dataset_id" })
  evaluationConversationDataset!: Relation<EvaluationConversationDataset>

  /** The subset of the dataset the record belongs to: none for a record of the dataset alone. */
  // Indexed: a run of a subset reads its records, and deleting a subset deletes them.
  @Index()
  @Column({ type: "uuid", name: "evaluation_conversation_dataset_subset_id", nullable: true })
  evaluationConversationDatasetSubsetId!: string | null
  // Deleting a subset deletes its records.
  @ManyToOne(
    () => EvaluationConversationDatasetSubset,
    (evaluationConversationDatasetSubset) => evaluationConversationDatasetSubset.records,
    { onDelete: "CASCADE", nullable: true },
  )
  @JoinColumn({ name: "evaluation_conversation_dataset_subset_id" })
  evaluationConversationDatasetSubset?: Relation<EvaluationConversationDatasetSubset> | null

  @Column({ name: "input", nullable: false, type: "text" })
  input!: string

  @Column({ name: "expected_output", nullable: false, type: "text" })
  expectedOutput!: string

  // Why the expected output is the reference, when the record was saved from an agent answer.
  @Column({ name: "comment", nullable: true, type: "text" })
  comment!: string | null

  /** Where the review of the record stands: a run asks the record whatever its status. */
  @Column({ name: "status", nullable: false, type: "varchar", default: "draft" })
  status!: EvaluationConversationDatasetRecordStatus

  /** Where the record comes from: none for a record older than this column. */
  @Column({ name: "origin", nullable: true, type: "varchar" })
  origin!: EvaluationConversationDatasetRecordOrigin | null
}
