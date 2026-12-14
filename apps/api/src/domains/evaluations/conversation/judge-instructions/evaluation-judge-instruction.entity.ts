import { Column, JoinColumn, ManyToOne, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import { User } from "@/domains/users/user.entity"

/**
 * Instructions for the judge of conversation runs, which an evaluator of the project saved so
 * that other runs can take them. They never change: changed instructions are saved anew.
 */
@ConnectEntity("evaluation_judge_instruction")
export class EvaluationJudgeInstruction extends ConnectEntityBase {
  @Column({ type: "text", name: "content" })
  content!: string

  /** Who saved them: none once that person is gone. */
  @Column({ type: "uuid", name: "created_by_user_id", nullable: true })
  createdByUserId!: string | null

  @ManyToOne(() => User, { onDelete: "SET NULL" })
  @JoinColumn({ name: "created_by_user_id" })
  createdByUser?: Relation<User> | null
}
