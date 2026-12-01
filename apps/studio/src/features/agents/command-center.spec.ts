import { describe, expect, it } from "vitest"
import {
  commandSectionsOf,
  matchesEveryWord,
  openedProjectIdOf,
  organizationsOf,
  recentAgentsOf,
  sectionsFromProject,
  tabBeside,
  tabOfDigit,
} from "./command-center"
import { flattenStudioAgents, groupStudioAgents } from "./studio-agents"
import type { StudioProject } from "./studio-projects"

const organization = { id: crypto.randomUUID(), name: "Product", permissions: [] }
const project = (name: string): StudioProject => ({
  id: crypto.randomUUID(),
  name,
  permissions: [],
  featureFlags: [],
  organization,
})
const onboarding = project("Onboarding")
const pricing = project("Pricing")
const support = project("Support")

const agent = (
  name: string,
  agentProject: StudioProject,
  type: "conversation" | "extraction" = "conversation",
) => ({ id: crypto.randomUUID(), name, type, projectId: agentProject.id, permissions: [] })

/** Agents in two projects, and a third project with none. */
const projects = [onboarding, pricing, support]
const groups = groupStudioAgents(projects, [
  [agent("Writing Helper", onboarding)],
  [agent("Document Reader", pricing, "extraction"), agent("Helpful Assistant", pricing)],
  [],
])
const agents = flattenStudioAgents(groups)

describe("matchesEveryWord", () => {
  it("finds the names that hold every word of the search, in any order", () => {
    expect(matchesEveryWord(["Invoice Reader", "Billing"], "billing reader")).toBe(1)
    expect(matchesEveryWord(["Invoice Reader", "Billing"], "billing writer")).toBe(0)
  })
})

describe("the sections of the command center", () => {
  it("are one per project and type, conversation agents first", () => {
    expect(
      commandSectionsOf(groups).map((section) => `${section.project.name} ${section.type}`),
    ).toEqual(["Onboarding conversation", "Pricing conversation", "Pricing extraction"])
  })

  it("start from a project when a search lists them all", () => {
    const sections = commandSectionsOf(groups)

    expect(
      sectionsFromProject(sections, pricing.id).map((section) => section.project.name),
    ).toEqual(["Pricing", "Pricing", "Onboarding"])
    expect(sectionsFromProject(sections, undefined)).toEqual(sections)
  })
})

describe("recentAgentsOf", () => {
  it("lists the agents opened last, the one on screen first, without one that is gone", () => {
    const [writingHelper, documentReader, helpfulAssistant] = agents
    const ids = [helpfulAssistant, { id: crypto.randomUUID() }, writingHelper, documentReader].map(
      (recent) => recent?.id ?? "",
    )

    expect(recentAgentsOf(ids, agents, documentReader?.id).map((recent) => recent.name)).toEqual([
      "Document Reader",
      "Helpful Assistant",
      "Writing Helper",
    ])
    // On the page of a project, no agent is on screen: the order is the device's.
    expect(recentAgentsOf(ids, agents, undefined).map((recent) => recent.name)).toEqual([
      "Helpful Assistant",
      "Writing Helper",
      "Document Reader",
    ])
  })
})

describe("the keys of the tabs", () => {
  const tabs = ["recent", "first", "second"]

  it("go one tab to the right or to the left, around the ends", () => {
    expect(tabBeside(tabs, "recent", 1)).toBe("first")
    expect(tabBeside(tabs, "second", 1)).toBe("recent")
    expect(tabBeside(tabs, "recent", -1)).toBe("second")
    expect(tabBeside(tabs, undefined, 1)).toBe("recent")
    expect(tabBeside(tabs, undefined, -1)).toBe("second")
    expect(tabBeside([], undefined, 1)).toBeUndefined()
  })

  it("open the tab a digit names, and none past the last one", () => {
    expect(tabOfDigit(tabs, "1")).toBe("recent")
    expect(tabOfDigit(tabs, "3")).toBe("second")
    expect(tabOfDigit(tabs, "4")).toBeUndefined()
    expect(tabOfDigit(tabs, "0")).toBeUndefined()
    expect(tabOfDigit(tabs, "a")).toBeUndefined()
  })
})

describe("organizationsOf", () => {
  it("lists each organization of the projects once, in the order of the projects", () => {
    const operations = { id: crypto.randomUUID(), name: "Operations", permissions: [] }
    const billing = { ...project("Billing"), organization: operations }

    expect(organizationsOf([onboarding, billing, pricing])).toEqual([organization, operations])
    expect(organizationsOf([])).toEqual([])
  })
})

describe("openedProjectIdOf", () => {
  it("opens on the project of the agent on screen, else of the page, else the first one", () => {
    const helpfulAssistant = agents.at(-1)

    expect(
      openedProjectIdOf(projects, agents, { agentId: helpfulAssistant?.id, projectId: undefined }),
    ).toBe(pricing.id)
    expect(openedProjectIdOf(projects, agents, { agentId: undefined, projectId: support.id })).toBe(
      support.id,
    )
    expect(openedProjectIdOf(projects, agents, { agentId: undefined, projectId: undefined })).toBe(
      onboarding.id,
    )
  })
})
