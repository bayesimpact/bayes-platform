import { useLingui } from "@lingui/react"
import { composeStories, composeStory, setProjectAnnotations } from "@storybook/react-vite"
import { useQueryClient } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import { userEvent } from "storybook/test"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as generalStories from "./Studio.stories"

setProjectAnnotations(previewAnnotations)

/** A component that needs what Storybook gives a story of one component: a locale and a cache. */
function LocaleAndCache() {
  const { i18n } = useLingui()
  const isRetrying = useQueryClient().getDefaultOptions().queries?.retry !== false
  return <p>{`Locale ${i18n.locale}, ${isRetrying ? "retrying" : "not retrying"}`}</p>
}

const {
  PageNotFound,
  ProjectsFailToLoad,
  Loading,
  SidebarPeek,
  NewReleaseOut,
  PageFailsAfterNewRelease,
  ProductionVersion,
  VersionHistoryFailure,
  ...pageStories
} = composeStories(generalStories)

/** Each story of a page, and what it shows once that page loaded: every story is listed. */
const PAGES = {
  Home: {
    Story: pageStories.Home,
    loaded: () => screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
  },
  PendingInvitations: {
    Story: pageStories.PendingInvitations,
    loaded: () => screen.findByRole("button", { name: "2 pending invitations" }),
  },
  SeveralProjects: {
    Story: pageStories.SeveralProjects,
    loaded: () => screen.findByRole("dialog", { name: "Switch agent" }),
  },
  ManyAgents: {
    Story: pageStories.ManyAgents,
    loaded: () => screen.findByRole("dialog", { name: "Switch agent" }),
  },
  RecentAgents: {
    Story: pageStories.RecentAgents,
    loaded: async () => {
      const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
      // The list opens on the agents opened last, the one on screen first.
      await within(dialog).findByRole("tab", { name: "Recent", selected: true })
      return within(dialog).findByRole("option", { name: /Writing Helper.*Current/ })
    },
  },
  RecentAgentsOfOneWorkspace: {
    Story: pageStories.RecentAgentsOfOneWorkspace,
    loaded: async () => {
      const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
      // No tab: the agents opened last head the list, under their heading.
      const recent = await within(dialog).findByRole("group", { name: "Recent" })
      expect(within(dialog).queryByRole("tab")).toBeNull()
      return within(recent).findByRole("option", { name: /Helpful Assistant.*Current/ })
    },
  },
  TenProjects: {
    Story: pageStories.TenProjects,
    loaded: async () =>
      within(await screen.findByRole("dialog", { name: "Switch agent" })).findByRole("tab", {
        name: "Research 0 agents",
      }),
  },
  AgentAmongSeveral: {
    Story: pageStories.AgentAmongSeveral,
    loaded: () =>
      screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
  },
  Session: {
    Story: pageStories.Session,
    loaded: () => screen.findByText(/It depends on your plan/),
  },
  LongConversation: {
    Story: pageStories.LongConversation,
    loaded: () => screen.findByText(/takes two months off/),
  },
  SessionWithForm: {
    Story: pageStories.SessionWithForm,
    loaded: () => screen.findByRole("button", { name: "Show the side panel" }),
  },
  VersionHistory: {
    Story: pageStories.VersionHistory,
    loaded: () => screen.findByText(/It depends on your plan/),
  },
  PromptVariables: {
    Story: pageStories.PromptVariables,
    loaded: () => screen.findByRole("textbox", { name: "customer_name" }),
  },
  DocumentTagFilter: {
    Story: pageStories.DocumentTagFilter,
    loaded: () => screen.findByRole("button", { name: "Knowledge base Pick a tag" }),
  },
  DocumentTagFilterWithDefault: {
    Story: pageStories.DocumentTagFilterWithDefault,
    loaded: () => screen.findByRole("button", { name: "Knowledge base Pricing Default" }),
  },
  NotInProduction: {
    Story: pageStories.NotInProduction,
    loaded: () => screen.findByRole("button", { name: "Not in production" }),
  },
  NoSession: {
    Story: pageStories.NoSession,
    loaded: () => screen.findByText("No playground conversations yet"),
  },
  ExtractionSessions: {
    Story: pageStories.ExtractionSessions,
    loaded: () => screen.findByRole("link", { name: /contract\.pdf/ }),
  },
  HistoryFailsToLoad: {
    Story: pageStories.HistoryFailsToLoad,
    loaded: () => screen.findByText("The history could not load."),
  },
  NoAgent: {
    Story: pageStories.NoAgent,
    loaded: () => screen.findByText("Your workspaces have no agent yet"),
  },
  EmptyProject: {
    Story: pageStories.EmptyProject,
    loaded: () => screen.findByText("Onboarding has no agent yet"),
  },
  TermsToAccept: {
    Story: pageStories.TermsToAccept,
    loaded: () => screen.findByRole("heading", { name: "Before you start" }),
  },
  NoStudioAccess: {
    Story: pageStories.NoStudioAccess,
    loaded: () => screen.findByText("You have no access to the Studio yet"),
  },
} satisfies Record<keyof typeof pageStories, unknown>

/** The pages the app shows when something went wrong. */
const ERROR_PAGES = [
  "This page could not load",
  "Page not found",
  "A new version of the app is available",
]

const expectNoErrorPage = () => {
  for (const title of ERROR_PAGES) expect(screen.queryByText(title)).not.toBeInTheDocument()
}

describe("the stories of the app", () => {
  it.each(Object.entries(PAGES))("%s opens its page", async (_name, { Story, loaded }) => {
    await Story.load()
    render(<Story />)

    expect(await loaded()).toBeInTheDocument()
    expectNoErrorPage()
  })

  it("PageNotFound says so", async () => {
    await PageNotFound.load()
    render(<PageNotFound />)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("ProjectsFailToLoad shows its error at once, with a retry", async () => {
    await ProjectsFailToLoad.load()
    render(<ProjectsFailToLoad />)

    expect(await screen.findByText("This page could not load")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("NewReleaseOut shows a banner whose button reloads the page", async () => {
    await NewReleaseOut.load()
    const { container } = render(<NewReleaseOut />)
    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    await act(() => NewReleaseOut.play?.({ canvasElement: container }))

    const banner = screen.getByRole("status")
    expect(within(banner).getByText("A new version of the Studio is available")).toBeInTheDocument()
    expect(
      within(banner).getByText("Reloading the page clears what you have not sent or saved."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
  })

  it("PageFailsAfterNewRelease offers a reload, not a retry", async () => {
    await PageFailsAfterNewRelease.load()
    const { container } = render(<PageFailsAfterNewRelease />)
    expect(await screen.findByText("This page could not load")).toBeInTheDocument()
    await act(() => PageFailsAfterNewRelease.play?.({ canvasElement: container }))

    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
  })

  it("ProductionVersion opens the dialog of the version in production", async () => {
    await ProductionVersion.load()
    const { container } = render(<ProductionVersion />)
    await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" })
    await act(() => ProductionVersion.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "In production v2" })
    expect(within(dialog).getByText("Spring release")).toBeInTheDocument()
    expect(within(dialog).getByText(/^Shorter answers about the plans/)).toBeInTheDocument()
  })

  it("VersionHistoryFailure says the history could not load, with a retry", async () => {
    await VersionHistoryFailure.load()
    const { container } = render(<VersionHistoryFailure />)
    await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" })
    await act(() => VersionHistoryFailure.play?.({ canvasElement: container }))

    expect(await screen.findByText("Failed to load version history")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("SidebarPeek shows the hidden sidebar while the pointer rests on its button", async () => {
    await SidebarPeek.load()
    const { container } = render(<SidebarPeek />)
    await act(() => SidebarPeek.play?.({ canvasElement: container }))

    const sidebar = () => container.querySelector('[data-slot="sidebar-container"]')
    await waitFor(() => expect(sidebar()).toHaveAttribute("data-peek"))
    expect(sidebar()?.closest('[data-slot="sidebar"]')).toHaveAttribute("data-state", "collapsed")

    // It hides a moment after the pointer leaves the button. The stories' own pointer leaves it,
    // so the next story does not start over that button.
    await userEvent.unhover(screen.getByRole("button", { name: "Show the sidebar" }))
    await waitFor(() => expect(sidebar()).not.toHaveAttribute("data-peek"))
  })

  it("Home hides the open sidebar on ⌘B, even while the pointer rests on it", async () => {
    const Home = pageStories.Home
    await Home.load()
    const { container } = render(<Home />)
    await screen.findByRole("button", { name: "Hide the sidebar" })
    const sidebar = () => container.querySelector('[data-slot="sidebar-container"]')
    const openSidebar = sidebar()
    expect(openSidebar).not.toBeNull()
    if (!openSidebar) return

    await userEvent.hover(openSidebar)
    await waitFor(() => expect(sidebar()).toHaveAttribute("data-peek"))
    await userEvent.keyboard("{Control>}b{/Control}")

    // Hidden for good: no peek card is left under the pointer.
    expect(await screen.findByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(sidebar()).not.toHaveAttribute("data-peek")
    await userEvent.unhover(openSidebar)
  })

  it("Loading shows the frame of the app, and no page yet", async () => {
    await Loading.load()
    render(<Loading />)

    expect(await screen.findByRole("main")).toBeInTheDocument()
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
    expectNoErrorPage()
  })
})

describe("a story of one component", () => {
  it("gets the language of the toolbar and a cache whose queries do not retry", async () => {
    const Story = composeStory({ render: () => <LocaleAndCache /> }, { title: "Component" })
    await Story.load()
    render(<Story />)

    expect(screen.getByText("Locale en, not retrying")).toBeInTheDocument()
  })
})
