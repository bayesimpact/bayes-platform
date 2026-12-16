import { Column, ManyToMany, OneToMany } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import type { Agent } from "@/domains/agents/agent.entity"
import { ResourceLibraryResource } from "./resource-library-resource.entity"

@ConnectEntity("resource_library")
export class ResourceLibrary extends ConnectEntityBase {
  @Column({ type: "varchar" })
  title!: string

  /**
   * Loaded with the library on every `find`, so the agent turn and the routes read the same list.
   * A query builder does not load it. The database gives no order: sort with `byPosition`.
   */
  @OneToMany(
    () => ResourceLibraryResource,
    (resource) => resource.resourceLibrary,
    { eager: true },
  )
  resources!: ResourceLibraryResource[]

  @ManyToMany("Agent", (agent: Agent) => agent.resourceLibraries)
  agents!: Agent[]
}
