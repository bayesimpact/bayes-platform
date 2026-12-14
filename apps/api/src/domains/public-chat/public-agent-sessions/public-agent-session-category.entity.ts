import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
  UpdateDateColumn,
} from "typeorm"
import { AgentSessionCategory } from "@/domains/agents/session-categories/agent-session-category.entity"
import { ProjectAgentSessionCategoryRevision } from "@/domains/agents/session-categories/project-agent-session-category-revision.entity"
import { PublicAgentSession } from "./public-agent-session.entity"

/**
 * Categories attached to a PUBLIC (embed) session by the post-turn
 * classification (see turn-classification.ts).
 * embed sessions can enter the same category analytics.
 */
@Entity("public_agent_session_category")
@Unique(["publicAgentSessionId", "agentSessionCategoryId"])
export class PublicAgentSessionCategory {
  @PrimaryGeneratedColumn("uuid")
  id!: string

  @Column({ type: "uuid", name: "public_agent_session_id" })
  publicAgentSessionId!: string

  @Column({ type: "uuid", name: "agent_session_category_id" })
  agentSessionCategoryId!: string

  /**
   * The revision of the project category the session was classified with: the name and the
   * description the classification read. Null when the category of the agent has no project
   * category.
   */
  @Column({ type: "uuid", name: "project_agent_session_category_revision_id", nullable: true })
  projectAgentSessionCategoryRevisionId!: string | null

  @ManyToOne(() => ProjectAgentSessionCategoryRevision, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "project_agent_session_category_revision_id" })
  projectAgentSessionCategoryRevision?: ProjectAgentSessionCategoryRevision | null

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date

  @ManyToOne(
    () => PublicAgentSession,
    (publicAgentSession) => publicAgentSession.sessionCategories,
    { onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "public_agent_session_id" })
  publicAgentSession!: Relation<PublicAgentSession>

  @ManyToOne(() => AgentSessionCategory, { onDelete: "CASCADE" })
  @JoinColumn({ name: "agent_session_category_id" })
  agentSessionCategory!: Relation<AgentSessionCategory>
}
