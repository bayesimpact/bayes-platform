import {
  AGENT_SESSION_CREATE_PERMISSIONS,
  type AgentTypeDto,
  type ProjectAgentOutputDto,
} from "@bayes-platform/desk-contracts"
import { describe, expect, it } from "vitest"
import {
  commandSectionsOf,
  keywordsOf,
  matchScoreOf,
  openedProjectIdOf,
  organizationsOf,
  recentAgentsOf,
  sectionsFromProject,
  tabBeside,
  tabOfDigit,
} from "./command-center"
import { flattenDeskAgents, groupDeskAgents } from "./desk-agents"
import type { DeskProject } from "./desk-projects"

const organization = { id: crypto.randomUUID(), name: "Product" }
const project = (name: string): DeskProject => ({
  id: crypto.randomUUID(),
  name,
  featureFlags: [],
  organization,
})
const onboarding = project("Onboarding")
const pricing = project("Pricing")

const agent = (
  name: string,
  agentProject: DeskProject,
  type: AgentTypeDto = "conversation",
): ProjectAgentOutputDto => ({
  id: crypto.randomUUID(),
  name,
  type,
  projectId: agentProject.id,
  currentRevision: {},
  documentTagFilter: null,
  permissions: [AGENT_SESSION_CREATE_PERMISSIONS[type]],
})

/** Agents in two projects, the second one with both types. */
const groups = groupDeskAgents(
  [onboarding, pricing],
  [
    [agent("Writing Helper", onboarding)],
    [agent("Document Reader", pricing, "extraction"), agent("Helpful Assistant", pricing)],
  ],
)
const agents = flattenDeskAgents(groups)

describe("matchScoreOf", () => {
  it("finds the names that hold every word of the search, in any order", () => {
    expect(matchScoreOf(["Invoice Reader", "Billing"], "billing reader")).toBe(1)
    expect(matchScoreOf(["Invoice Reader", "Billing"], "billing writer")).toBe(0)
  })
})

describe("keywordsOf", () => {
  it("names an agent, its project and its organization", () => {
    const [writingHelper] = agents

    expect(writingHelper && keywordsOf(writingHelper)).toEqual([
      "Writing Helper",
      "Onboarding",
      "Product",
    ])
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

    expect(
      recentAgentsOf(ids, agents, documentReader?.id ?? "").map((recent) => recent.name),
    ).toEqual(["Document Reader", "Helpful Assistant", "Writing Helper"])
    // The agent on screen is the newest, even on a device that never opened it.
    expect(
      recentAgentsOf([], agents, writingHelper?.id ?? "").map((recent) => recent.name),
    ).toEqual(["Writing Helper"])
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
    const operations = { id: crypto.randomUUID(), name: "Operations" }
    const billing = { ...project("Billing"), organization: operations }

    expect(organizationsOf([onboarding, billing, pricing])).toEqual([organization, operations])
    expect(organizationsOf([])).toEqual([])
  })
})

describe("openedProjectIdOf", () => {
  it("opens on the project of the agent on screen, else on the first one", () => {
    const helpfulAssistant = agents.at(-1)

    expect(openedProjectIdOf(groups, helpfulAssistant?.id ?? "")).toBe(pricing.id)
    expect(openedProjectIdOf(groups, crypto.randomUUID())).toBe(onboarding.id)
    expect(openedProjectIdOf([], crypto.randomUUID())).toBeUndefined()
  })
})
