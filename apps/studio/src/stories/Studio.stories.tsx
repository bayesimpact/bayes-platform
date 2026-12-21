import {
  StudioAgentSessionsRoutes,
  StudioAgentsRoutes,
  StudioProjectsRoutes,
} from "@bayes-platform/studio-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { delay } from "msw"
import { userEvent, within } from "storybook/test"
import { appUpdate } from "@/lib/app-update"
import {
  buildEmptyProjectWorld,
  buildExtractionSessionsWorld,
  buildFormAgentWorld,
  buildLongConversationWorld,
  buildManyAgentsWorld,
  buildNeverSavedAgentWorld,
  buildNoAgentWorld,
  buildNoSessionWorld,
  buildNoStudioAccessWorld,
  buildOneProjectManyAgentsWorld,
  buildPendingInvitationsWorld,
  buildPromptVariablesWorld,
  buildRetrievalScopeWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
  buildTenProjectsWorld,
  buildTermsToAcceptWorld,
  LONG_CONVERSATION_TITLE,
} from "@/test/factories/studio-world.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { studio } from "@/test/msw/story-api"
import { agentUrlOf, projectUrlOf, sessionUrlOf } from "@/test/studio-urls"
import { studioMeta } from "./studio-meta"

/** The app around its pages: the agents and projects, the access, and its failures. */
const meta = {
  title: "Studio/General",
  ...studioMeta,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/**
 * The owner of a project with one agent: the home opens it, its first page greets them, and the
 * sidebar lists their playground conversations with it, by period.
 */
export const Home: Story = {}

/**
 * The sidebar hidden, then peeking over the page while the pointer rests on the button that shows
 * it, as in Claude Desktop. It hides a moment after the pointer leaves the button and the sidebar.
 */
export const SidebarPeek: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Hide the sidebar" }))
    await userEvent.hover(await canvas.findByRole("button", { name: "Show the sidebar" }))
  },
}

/**
 * The same person, with two invitations to answer: the envelope beside their menu opens them, to
 * accept or decline each one, as in the Desk.
 */
export const PendingInvitations: Story = {
  parameters: studio({ world: buildPendingInvitationsWorld }),
}

/**
 * The owner of several projects in several organizations: the home opens their first agent,
 * with the command center over it, so the person can go elsewhere at once.
 */
export const SeveralProjects: Story = {
  parameters: studio({ world: buildSeveralProjectsWorld }),
}

/**
 * The owner of many projects with several agents each: the command center, which the home
 * opens and ⌘K or Ctrl+K opens again, lists them by project and finds one by its names.
 */
export const ManyAgents: Story = {
  parameters: studio({ world: buildManyAgentsWorld }),
}

/**
 * The owner of ten projects, one with no agent yet: the command center gives each project its
 * tab under the search, with its number of agents, and lists the agents of one project at a
 * time. The tabs go on as many lines as they need, and scroll sideways on a phone.
 */
export const TenProjects: Story = {
  parameters: studio({ world: buildTenProjectsWorld }),
}

/**
 * The owner of many projects who opened several agents before: the command center opens on its
 * first tab, Recent, which lists the agents opened last, the one on screen first, each with its
 * project and its organization.
 */
export const RecentAgents: Story = {
  parameters: studio({
    world: buildManyAgentsWorld,
    url: (world) => `${agentUrlOf(world, "Writing Helper")}?switchAgent=true`,
    recentAgents: ["Quote Reader", "Support Assistant", "Billing Assistant", "Helpful Assistant"],
  }),
}

/**
 * The owner of one project with more agents than the device remembers, who opened several
 * before: the command center has no tab, and heads its list with them, under Recent.
 */
export const RecentAgentsOfOneWorkspace: Story = {
  parameters: studio({
    world: buildOneProjectManyAgentsWorld,
    url: (world) => `${agentUrlOf(world, "Helpful Assistant")}?switchAgent=true`,
    recentAgents: ["Invoice Reader", "Plan Advisor", "Helpful Assistant"],
  }),
}

/**
 * One agent of the owner of several projects: the button at the top of the sidebar opens the
 * command center.
 */
export const AgentAmongSeveral: Story = {
  parameters: studio({
    world: buildSeveralProjectsWorld,
    url: (world) => agentUrlOf(world, "Writing Helper"),
  }),
}

/** A playground conversation, which the sidebar's history opens: its name and its date for now. */
export const Session: Story = {
  parameters: studio({ url: (world) => sessionUrlOf(world, "Refund after a downgrade") }),
}

/**
 * A conversation of several questions: the bar of its message box gets the navigator, which
 * lists the person's messages, with a search, and scrolls to the one they pick.
 */
export const LongConversation: Story = {
  parameters: studio({
    world: buildLongConversationWorld,
    url: (world) => sessionUrlOf(world, LONG_CONVERSATION_TITLE),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Jump to a message" }))
  },
}

/**
 * A conversation of an agent that fills a form in: its form is there before the agent wrote in
 * it, empty, with the fields of the version the playground runs. Choosing the version in
 * production shows the one field that version asks.
 */
export const SessionWithForm: Story = {
  parameters: studio({
    world: buildFormAgentWorld,
    url: (world) => sessionUrlOf(world, "Refund after a downgrade"),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // The bar's button shows the panel on the settings, and its « + » menu opens the form.
    await userEvent.click(await canvas.findByRole("button", { name: "Show the side panel" }))
    await userEvent.click(await canvas.findByRole("button", { name: "Open in the panel" }))
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(await body.findByRole("menuitem", { name: /^Form in progress/ }))
  },
}

/**
 * The history of the agent's versions, which the mark under a reply opens on the version that
 * wrote it: every version, what each one changed, and what the person does with them.
 */
export const VersionHistory: Story = {
  parameters: studio({ url: (world) => sessionUrlOf(world, "Refund after a downgrade") }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const [mark] = await canvas.findAllByRole("button", {
      name: "Answered with version 2",
    })
    if (mark) await userEvent.click(mark)
  },
}

/**
 * The dialog the version in production opens from its line of the sidebar: its number, its name,
 * its whole description however long, and what being in production means.
 */
export const ProductionVersion: Story = {
  parameters: studio({
    world: () => {
      const world = buildStudioWorld()
      const production = world.agentVersions[world.agents[0]?.id ?? ""]?.find(
        (version) => version.isProduction,
      )
      if (production) production.description = "Shorter answers about the plans. ".repeat(12)
      return world
    },
  }),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole("button", { name: /^In production/ }),
    )
  },
}

/**
 * The history of the versions when they could not load, opened from the dialog of the version
 * in production: it says so, with a retry.
 */
export const VersionHistoryFailure: Story = {
  parameters: studio({
    handlers: () => [mockRoute(StudioAgentsRoutes.getVersions, () => apiError(503))],
  }),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole("button", { name: /^In production/ }),
    )
    // The dialog opens outside the story's canvas, over the page.
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", {
      name: /^In production/,
    })
    await userEvent.click(within(dialog).getByRole("button", { name: "Version history" }))
  },
}

/**
 * A project whose playground asks the variables of an agent: the draft declares two, one with a
 * default shown in its field. The saved version declares none: choosing it hides the fields.
 */
export const PromptVariables: Story = {
  parameters: studio({ world: buildPromptVariablesWorld }),
}

/**
 * An agent that narrows its document search for each conversation: `{{retrieval_scope}}` is a
 * choice among the workspace's scope tags, with what it does, beside the text field of another
 * variable.
 */
export const RetrievalScope: Story = {
  parameters: studio({ world: buildRetrievalScopeWorld }),
}

/** The same agent in a workspace with no scope tag: the field says how to add one. */
export const NoRetrievalScope: Story = {
  parameters: studio({
    world: () => {
      const world = buildRetrievalScopeWorld()
      world.documentTags = world.documentTags.filter((tag) => !tag.name.startsWith("scope:"))
      return world
    },
  }),
}

/**
 * An agent never saved: its line in the sidebar says that it is not in production, and its
 * dialog how to get there, where the other stories name the version in production.
 */
export const NotInProduction: Story = {
  parameters: studio({ world: buildNeverSavedAgentWorld }),
}

/** The same person before their first playground session with the agent. */
export const NoSession: Story = {
  parameters: studio({ world: buildNoSessionWorld }),
}

/**
 * An extraction agent: the history lists the person's playground extractions, with a mark on the
 * one under way and on the one that failed.
 */
export const ExtractionSessions: Story = {
  parameters: studio({ world: buildExtractionSessionsWorld }),
}

/** The history fails to load: the failure stays in the sidebar, with a retry, and the page shows. */
export const HistoryFailsToLoad: Story = {
  parameters: studio({
    handlers: () => [mockRoute(StudioAgentSessionsRoutes.getConversations, () => apiError(503))],
  }),
}

/** The owner of a project that has no agent yet. */
export const NoAgent: Story = {
  parameters: studio({ world: buildNoAgentWorld }),
}

/**
 * A project with no agent yet, of a person who has an agent in another one: its page names it
 * and creates its first agent, and the command center, which lists it last, leads elsewhere.
 */
export const EmptyProject: Story = {
  parameters: studio({
    world: buildEmptyProjectWorld,
    url: (world) => projectUrlOf(world, "Onboarding"),
  }),
}

/** A person who has not accepted the current terms yet: they come before any page. */
export const TermsToAccept: Story = {
  parameters: studio({ world: buildTermsToAcceptWorld }),
}

/** A person no project opens its Studio to. */
export const NoStudioAccess: Story = {
  parameters: studio({ world: buildNoStudioAccessWorld }),
}

/** An agent that is not in the world, nor the person's. */
export const PageNotFound: Story = {
  parameters: studio({
    url: (world) =>
      `/playground/o/${world.organizations[0]?.id}/p/${world.projects[0]?.id}/a/${crypto.randomUUID()}`,
  }),
}

export const ProjectsFailToLoad: Story = {
  parameters: studio({
    handlers: () => [mockRoute(StudioProjectsRoutes.getAllMine, () => apiError(503))],
  }),
}

/**
 * A new release of the app is out: a banner above the page offers to reload. The story reports it
 * as a file of this release gone from the server would, which counts at once.
 */
export const NewReleaseOut: Story = {
  play: () => {
    appUpdate.reportStaleBuild()
  },
}

/** A page fails once a new release is out: only a reload brings it back, so no retry is offered. */
export const PageFailsAfterNewRelease: Story = {
  parameters: studio({
    handlers: () => [mockRoute(StudioProjectsRoutes.getAllMine, () => apiError(503))],
  }),
  play: () => {
    appUpdate.reportStaleBuild()
  },
}

export const Loading: Story = {
  parameters: studio({
    handlers: () => [
      mockRoute(StudioProjectsRoutes.getAllMine, async () => {
        await delay("infinite")
        return []
      }),
    ],
  }),
}
