import { describe, expect, it } from "vitest"
import type { CampaignAgent } from "./campaign-agents"
import {
  CAMPAIGNS_TAB,
  commandSectionsOf,
  hasCommandTabs,
  matchScoreOf,
  openedProjectOf,
  openedTabOf,
  organizationsOf,
  RECENT_TAB,
  recentAgentsOf,
  sectionsFromProject,
  tabBeside,
  tabOfDigit,
} from "./command-center"
import { flattenEvaluationAgents, groupEvaluationAgents } from "./evaluation-agents"
import type { EvaluationProject } from "./evaluation-projects"

const organization = { id: crypto.randomUUID(), name: "Product" }
const project = (name: string): EvaluationProject => ({
  id: crypto.randomUUID(),
  name,
  permissions: [],
  organization,
})
const onboarding = project("Onboarding")
const pricing = project("Pricing")

const agent = (
  name: string,
  agentProject: EvaluationProject,
  type: "conversation" | "extraction" = "conversation",
) => ({ id: crypto.randomUUID(), name, type, projectId: agentProject.id })

/** Agents in two projects. */
const groups = groupEvaluationAgents(
  [onboarding, pricing],
  [
    [agent("Writing Helper", onboarding)],
    [agent("Document Reader", pricing, "extraction"), agent("Helpful Assistant", pricing)],
  ],
)
const agents = flattenEvaluationAgents(groups)

/** An agent the person tests in a campaign, of a project that is not theirs. */
const campaignAgent: CampaignAgent = {
  id: crypto.randomUUID(),
  name: "Survey Reader",
  type: "conversation",
  campaign: {
    id: crypto.randomUUID(),
    name: "Spring pilot",
    description: null,
    status: "active",
    organizationId: organization.id,
    projectId: crypto.randomUUID(),
    agentId: crypto.randomUUID(),
    createdAt: Date.now(),
    agent: { name: "Survey Reader", type: "conversation" },
    roles: ["tester"],
  },
}

describe("matchScoreOf", () => {
  it("scores 1 the names that hold every word of the search, in any order, and 0 the others", () => {
    expect(matchScoreOf(["Invoice Reader", "Billing"], "billing reader")).toBe(1)
    expect(matchScoreOf(["Invoice Reader", "Billing"], "billing writer")).toBe(0)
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
    // The tabs that are no project keep the order of the projects.
    expect(sectionsFromProject(sections, CAMPAIGNS_TAB)).toEqual(sections)
  })
})

describe("recentAgentsOf", () => {
  const [writingHelper, documentReader, helpfulAssistant] = agents
  const ids = [helpfulAssistant, { id: crypto.randomUUID() }, writingHelper, documentReader].map(
    (recent) => recent?.id ?? "",
  )

  it("lists the agents opened last, the one on screen first, without one that is gone", () => {
    expect(recentAgentsOf(ids, agents, documentReader?.id).map((recent) => recent.name)).toEqual([
      "Document Reader",
      "Helpful Assistant",
      "Writing Helper",
    ])
  })

  it("keeps the device's order while the agent on screen is a campaign's, which is never recent", () => {
    expect(recentAgentsOf(ids, agents, campaignAgent.id).map((recent) => recent.name)).toEqual([
      "Helpful Assistant",
      "Writing Helper",
      "Document Reader",
    ])
    expect(recentAgentsOf(ids, agents, undefined)).toHaveLength(3)
  })
})

describe("hasCommandTabs", () => {
  it("asks for two tabs or more: the projects, and the campaigns' agents together", () => {
    const [firstGroup] = groups

    expect(hasCommandTabs(groups, [])).toBe(true)
    expect(hasCommandTabs(firstGroup ? [firstGroup] : [], [campaignAgent])).toBe(true)
    expect(hasCommandTabs(firstGroup ? [firstGroup] : [], [])).toBe(false)
    // A person who only takes part in campaigns has one list, with no tab.
    expect(hasCommandTabs([], [campaignAgent, campaignAgent])).toBe(false)
  })
})

describe("the keys of the tabs", () => {
  const tabs = [RECENT_TAB, "first", "second", CAMPAIGNS_TAB]

  it("go one tab to the right or to the left, around the ends", () => {
    expect(tabBeside(tabs, RECENT_TAB, 1)).toBe("first")
    expect(tabBeside(tabs, CAMPAIGNS_TAB, 1)).toBe(RECENT_TAB)
    expect(tabBeside(tabs, RECENT_TAB, -1)).toBe(CAMPAIGNS_TAB)
    expect(tabBeside(tabs, undefined, 1)).toBe(RECENT_TAB)
    expect(tabBeside(tabs, undefined, -1)).toBe(CAMPAIGNS_TAB)
    expect(tabBeside([], undefined, 1)).toBeUndefined()
  })

  it("open the tab a digit names, and none past the last one", () => {
    expect(tabOfDigit(tabs, "1")).toBe(RECENT_TAB)
    expect(tabOfDigit(tabs, "4")).toBe(CAMPAIGNS_TAB)
    expect(tabOfDigit(tabs, "5")).toBeUndefined()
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

describe("openedProjectOf", () => {
  it("is the project of the agent on screen, else the first one", () => {
    expect(openedProjectOf(groups, agents.at(-1)?.id)).toBe(pricing)
    expect(openedProjectOf(groups, undefined)).toBe(onboarding)
    // An agent on screen through a campaign alone is in no project of the person.
    expect(openedProjectOf(groups, campaignAgent.id)).toBe(onboarding)
    expect(openedProjectOf([], undefined)).toBeUndefined()
  })
})

describe("openedTabOf", () => {
  const helpfulAssistant = agents.at(-1)

  it("opens on the agents opened last once their tab shows", () => {
    expect(
      openedTabOf(groups, [campaignAgent], { agentId: helpfulAssistant?.id, hasRecentTab: true }),
    ).toBe(RECENT_TAB)
  })

  it("opens on the project of the agent on screen, else the first one, with no recent tab", () => {
    expect(
      openedTabOf(groups, [campaignAgent], { agentId: helpfulAssistant?.id, hasRecentTab: false }),
    ).toBe(pricing.id)
    expect(openedTabOf(groups, [], { agentId: undefined, hasRecentTab: false })).toBe(onboarding.id)
  })

  it("opens on the campaigns when the agent on screen is one of theirs, recent agents or not", () => {
    expect(
      openedTabOf(groups, [campaignAgent], { agentId: campaignAgent.id, hasRecentTab: true }),
    ).toBe(CAMPAIGNS_TAB)
    expect(
      openedTabOf(groups, [campaignAgent], { agentId: campaignAgent.id, hasRecentTab: false }),
    ).toBe(CAMPAIGNS_TAB)
  })
})
