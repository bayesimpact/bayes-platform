import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from "typeorm"
import { User } from "@/domains/users/user.entity"
import { ProjectAgentSessionCategory } from "./project-agent-session-category.entity"

/**
 * The name and description a project category had from `createdAt` until its next revision. A
 * category starts at revision 1, and each change of its name or description adds a revision. A
 * classified conversation keeps the number of the revision it was classified with.
 */
@Entity("project_agent_session_category_revision")
@Unique(["projectAgentSessionCategoryId", "revision"])
export class ProjectAgentSessionCategoryRevision {
  @PrimaryGeneratedColumn("uuid")
  id!: string

  @Column({ type: "uuid", name: "project_agent_session_category_id" })
  projectAgentSessionCategoryId!: string

  @Column({ type: "int" })
  revision!: number

  @Column({ type: "varchar" })
  name!: string

  @Column({ type: "text", nullable: true })
  description!: string | null

  /** Who made this revision. Null for a revision made before authors were kept, or by a script. */
  @Column({ type: "uuid", name: "created_by_user_id", nullable: true })
  createdByUserId!: string | null

  @ManyToOne(() => User, { onDelete: "SET NULL" })
  @JoinColumn({ name: "created_by_user_id" })
  createdByUser?: User | null

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date

  @ManyToOne(() => ProjectAgentSessionCategory, { onDelete: "CASCADE" })
  @JoinColumn({ name: "project_agent_session_category_id" })
  projectAgentSessionCategory!: Relation<ProjectAgentSessionCategory>
}
