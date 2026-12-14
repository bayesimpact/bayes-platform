import { describe, expect, it } from "vitest"
import {
  chooseDefaultAgent,
  flattenStudioAgents,
  groupStudioAgents,
  listEmptyStudioProjects,
} from "./studio-agents"
import type { StudioProject } from "./studio-projects"

const organization = { id: crypto.randomUUID(), name: "Product", permissions: [] }
const pricing: StudioProject = {
  id: crypto.randomUUID(),
  name: "Pricing",
  permissions: [],
  featureFlags: [],
  organization,
}
const support: StudioProject = {
  id: crypto.randomUUID(),
  name: "Support",
  permissions: [],
  featureFlags: [],
  organization,
}

const agent = (name: string, project: StudioProject) => ({
  id: crypto.randomUUID(),
  name,
  type: "conversation" as const,
  projectId: project.id,
  permissions: [],
})

describe("groupStudioAgents", () => {
  it("keeps the projects' order and leaves out the projects with no agent", () => {
    const groups = groupStudioAgents(
      [pricing, support],
      [[], [agent("Helpful Assistant", support), agent("Writing Helper", support)]],
    )

    expect(groups.map((group) => group.project.name)).toEqual(["Support"])
    expect(flattenStudioAgents(groups).map((studioAgent) => studioAgent.name)).toEqual([
      "Helpful Assistant",
      "Writing Helper",
    ])
  })
})

describe("listEmptyStudioProjects", () => {
  it("lists the projects with no agent, in the workspace's order", () => {
    const projects = [pricing, support]
    const groups = groupStudioAgents(projects, [[], [agent("Helpful Assistant", support)]])

    expect(listEmptyStudioProjects({ projects, groups })).toEqual([pricing])
    expect(listEmptyStudioProjects({ projects, groups: [] })).toEqual([pricing, support])
  })
})

describe("chooseDefaultAgent", () => {
  const groups = groupStudioAgents(
    [pricing, support],
    [[agent("Pricing Assistant", pricing)], [agent("Helpful Assistant", support)]],
  )
  const agents = flattenStudioAgents(groups)

  it("opens the last agent the person opened", () => {
    expect(chooseDefaultAgent(agents, agents[1]?.id ?? null)?.name).toBe("Helpful Assistant")
  })

  it("opens the first agent when the last one is gone or unknown", () => {
    expect(chooseDefaultAgent(agents, crypto.randomUUID())?.name).toBe("Pricing Assistant")
    expect(chooseDefaultAgent(agents, null)?.name).toBe("Pricing Assistant")
  })

  it("opens nothing when the person has no agent", () => {
    expect(chooseDefaultAgent([], null)).toBeNull()
  })
})
