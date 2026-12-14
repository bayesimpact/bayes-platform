import { Column, Entity, JoinColumn, ManyToOne, OneToMany, type Relation, Unique } from "typeorm"
import { Base4AllEntity } from "@/common/entities/base4all.entity"
import { ConversationAgentSessionCategory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session-category.entity"
import { Project } from "@/domains/projects/project.entity"
import { AgentSessionCategory } from "./agent-session-category.entity"

@Entity("project_agent_session_category")
@Unique(["projectId", "name"])
export class ProjectAgentSessionCategory extends Base4AllEntity {
  @Column({ type: "uuid", name: "project_id" })
  projectId!: string

  @Column({ type: "varchar" })
  name!: string

  /**
   * What the category covers. The classification of a conversation reads it next to the name, and
   * the agents that use the category inherit it.
   */
  @Column({ type: "text", nullable: true })
  description!: string | null

  /** The number of the current revision: 1 at creation, plus one at each change of name or description. */
  @Column({ type: "int", default: 1 })
  revision!: number

  @ManyToOne(
    () => Project,
    (project) => project.projectAgentSessionCategories,
    { onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "project_id" })
  project!: Relation<Project>

  @OneToMany(
    () => AgentSessionCategory,
    (agentSessionCategory) => agentSessionCategory.projectAgentSessionCategory,
  )
  agentSessionCategories!: AgentSessionCategory[]

  @OneToMany(
    () => ConversationAgentSessionCategory,
    (conversationAgentSessionCategory) =>
      conversationAgentSessionCategory.projectAgentSessionCategory,
  )
  conversationSessionCategories!: ConversationAgentSessionCategory[]
}
