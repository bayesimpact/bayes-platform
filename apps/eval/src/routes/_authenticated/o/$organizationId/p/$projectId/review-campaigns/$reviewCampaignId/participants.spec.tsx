import {
  barMenuItems,
  closeSidePanel,
  openInSidePanel,
  tabTitles,
} from "@bayes-platform/app-ui/testing/side-panel"
import {
  EvalConversationsRoutes,
  EvalReviewerRoutes,
  TOOL_NAMES,
} from "@bayes-platform/eval-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  campaignOf,
  campaignUrlOf,
  reviewSessionUrlOf,
  routerPathOf,
  testerSessionUrlOf,
} from "@/test/eval-urls"
import { buildToolCall } from "@/test/factories/conversations.factory"
import {
  buildClosedTesterCampaignWorld,
  buildEveryAccessWorld,
  buildParticipantWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { writeMessage } from "@/test/message-box"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute, mockStreamRoute, openMockStream } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { sidebarMenuEntries, sidebarMenuLink } from "@/test/sidebar-menus"

/** The tags an agent's document tag filter offers, in these specs. */
const PRICING_TAG = { id: "1d3c1f0a-6f0e-4a5b-8c2d-0a1b2c3d4e01", name: "Pricing" }
const SUPPORT_TAG = { id: "1d3c1f0a-6f0e-4a5b-8c2d-0a1b2c3d4e02", name: "Support" }
const DOCUMENT_TAGS = [PRICING_TAG, SUPPORT_TAG]

describe("a person who only takes part in campaigns", () => {
  it("opens on their first campaign, with their campaigns in the sidebar and no agent", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")

    expect(await screen.findByRole("heading", { name: "Pricing questions" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(`${campaignUrlOf(world, "Pricing questions")}/review`),
    )
    // The three campaigns review the same agent: its menus list them by role. The page is a
    // reviewer's, so Tester folds until the person opens it.
    expect(sidebarMenuEntries("Reviewer")).toEqual([
      "Active",
      "Pricing questions",
      "Closed",
      "Spring review",
    ])
    await userEvent.click(screen.getByRole("button", { name: "Tester" }))
    expect(sidebarMenuEntries("Tester")).toEqual(["Active", "Support assistant pilot"])
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
  })

  it("finds no page for the role they do not hold in a campaign", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/review`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("a reviewer's campaign", () => {
  it("lists the sessions, with those left to review", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Pricing questions")}/review`)

    expect(await screen.findByText("3 sessions · 2 to review")).toBeInTheDocument()
    // How long ago the campaign was created, which the full date and time explain on hover.
    expect(
      screen.getByText((_text, element) => /^Created .+ ago$/.test(element?.textContent ?? "")),
    ).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: /^Review session/ })).toHaveLength(2)
    expect(screen.getAllByRole("link", { name: /^View session/ })).toHaveLength(1)
  })

  it("opens a session from the list", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Pricing questions")}/review`)

    const [firstSession] = await screen.findAllByRole("link", { name: /^Review session/ })
    await userEvent.click(firstSession as HTMLElement)

    expect(await screen.findByRole("complementary", { name: "Session review" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(reviewSessionUrlOf(world, "Pricing questions", 0)),
    )
  })

  it("keeps the agent's sidebar for who holds the agent, the campaign in the Reviewer menu", async () => {
    const world = buildEveryAccessWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Spring review")}/review`)

    expect(await screen.findByRole("heading", { name: "Spring review" })).toBeInTheDocument()
    expect(
      screen.getByRole("navigation", { name: "Sections of Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(sidebarMenuLink("Reviewer", "Spring review")).toHaveAttribute("data-active", "true")
  })

  it("folds the other sub-menus of Campaigns, and opens them again on a page that is theirs", async () => {
    const world = buildEveryAccessWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Spring review")}/review`)

    expect(await screen.findByRole("button", { name: "Reviewer" })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    expect(screen.getByRole("button", { name: "Campaigns" })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    expect(screen.getByRole("button", { name: "Tester" })).not.toHaveAttribute(
      "aria-expanded",
      "true",
    )

    await userEvent.click(screen.getByRole("link", { name: "List all" }))

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Reviewer" })).not.toHaveAttribute(
        "aria-expanded",
        "true",
      ),
    )
  })

  it("lists the open campaign's sessions under it in the sidebar, those to review first", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Pricing questions")}/review`)

    const toReview = await screen.findAllByRole("img", { name: "To review" })
    const reviewed = screen.getAllByRole("img", { name: "Reviewed" })
    expect(toReview).toHaveLength(2)
    expect(reviewed).toHaveLength(1)
    // To review first: the last mark of the list is the session reviewed.
    const marks = screen.getAllByRole("img", { name: /^(To review|Reviewed)$/ })
    expect(marks.at(-1)).toHaveAccessibleName("Reviewed")

    const firstLink = toReview[0]?.closest("a")
    await userEvent.click(firstLink as HTMLElement)

    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/\/review\/sessions\/[0-9a-f-]+$/),
    )
    expect(firstLink).toHaveAttribute("data-active", "true")
  })

  it("hides the tester's opinion until the reviewer submits, then shows it with the other reviews", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(reviewSessionUrlOf(world, "Pricing questions", 0))

    // Blind: the factual answer shows, the tester's rating and comment do not.
    expect(await screen.findByRole("heading", { name: "Session facts" })).toBeInTheDocument()
    expect(screen.getByText("Did the agent address your question?")).toBeInTheDocument()
    expect(screen.queryByText("Clear answers, a bit long.")).not.toBeInTheDocument()
    expect(screen.getByText("1 other reviewer reviewed this session.")).toBeInTheDocument()
    expect(screen.getByText(/For a team of five/)).toBeInTheDocument()

    // The form asks for the rating and the required question.
    await userEvent.click(screen.getByRole("button", { name: "Submit review" }))
    expect(await screen.findByText("Give a rating from 1 to 5 stars.")).toBeInTheDocument()
    expect(screen.getByText("Answer this question.")).toBeInTheDocument()

    const rating = screen.getByRole("radiogroup", { name: /Your rating/ })
    await userEvent.click(within(rating).getByRole("radio", { name: "4 stars" }))
    const correct = screen.getByRole("radiogroup", {
      name: /Were the agent's answers factually correct/,
    })
    await userEvent.click(within(correct).getByRole("radio", { name: "5 stars" }))
    await userEvent.type(screen.getByRole("textbox", { name: "Comment" }), "Right on both.")
    await userEvent.click(screen.getByRole("button", { name: "Submit review" }))

    expect(await screen.findByText("Your review was saved.")).toBeInTheDocument()
    expect(await screen.findByRole("heading", { name: "Tester feedback" })).toBeInTheDocument()
    expect(screen.getByText("Clear answers, a bit long.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Other reviewers" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument()
    const session = world.reviewSessions[campaignOf(world, "Pricing questions").id]?.[0]
    expect(session?.myReview).toMatchObject({ overallRating: 4, comment: "Right on both." })
  })

  it("shows the session as the tester's chat did, only to read", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(reviewSessionUrlOf(world, "Pricing questions", 0))

    // The reply keeps its steps, its sources and its resources, as the tester saw them.
    expect(await screen.findByText("Used 1 source")).toBeInTheDocument()
    expect(screen.getByText("Plans compared, in two minutes")).toBeInTheDocument()
    expect(screen.getByText(/^Used (a tool|tools)$/)).toBeInTheDocument()
    // A reviewer reads the reply: no feedback on it.
    expect(screen.queryByRole("button", { name: "Good reply" })).not.toBeInTheDocument()
  })

  it("reads the HTML of a reply's MCP App through the reviewer's own route", async () => {
    const world = buildParticipantWorld()
    const campaign = campaignOf(world, "Pricing questions")
    const reply = world.reviewSessions[campaign.id]?.[0]?.transcript[1]
    reply?.toolCalls.push({
      id: "call-app",
      name: "show_plans",
      arguments: {},
      result: { content: [{ type: "text", text: "Plans" }] },
      mcpApp: { mcpServerId: "server-1", resourceUri: "ui://plans" },
    })
    let htmlReads = 0
    server.use(
      // Before the world's handlers, which answer the same route.
      mockRoute(EvalReviewerRoutes.getSessionMcpAppHtml, () => {
        htmlReads++
        return []
      }),
      ...worldHandlers(world),
    )
    renderApp(reviewSessionUrlOf(world, "Pricing questions", 0))

    expect(await screen.findByText("Used 1 source")).toBeInTheDocument()
    await waitFor(() => expect(htmlReads).toBe(1))
  })

  it("shows the form the agent filled, and what it did not collect", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(reviewSessionUrlOf(world, "Pricing questions", 1))

    expect(await screen.findByRole("heading", { name: "Captured form" })).toBeInTheDocument()
    expect(screen.getByText("Plan for a team of five")).toBeInTheDocument()
    expect(screen.getByText("Not collected")).toBeInTheDocument()
  })

  it("shows a closed campaign's review as it is, with nothing to submit", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(reviewSessionUrlOf(world, "Spring review", 0))

    expect(await screen.findByRole("heading", { name: "Your review" })).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Comment" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument()
  })

  it("reads the campaign's report", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Pricing questions")}/review`)

    await userEvent.click(await screen.findByRole("tab", { name: "Report" }))

    expect(await screen.findByText("Mean reviewer rating")).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Report", selected: true })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(`${campaignUrlOf(world, "Pricing questions")}/review/report`),
    )

    // A reviewer reviews each session blind: the report holds no answer of the others.
    await userEvent.click(screen.getByRole("tab", { name: "Final survey" }))
    expect(
      await screen.findByText("Only the campaign's managers read the free-text answers."),
    ).toBeInTheDocument()
    expect(screen.queryByText("Show the sources of each answer.")).not.toBeInTheDocument()
  })
})

describe("a tester's campaign", () => {
  it("lists their sessions, and takes their feedback on one, once", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(await screen.findByText("2 sessions")).toBeInTheDocument()
    expect(screen.getAllByText("Feedback given")).toHaveLength(1)
    await userEvent.click(screen.getByRole("button", { name: /^Give feedback on the session/ }))

    const dialog = await screen.findByRole("dialog", { name: "How was this session?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit feedback" }))
    expect(await within(dialog).findByText("Give a rating from 1 to 5 stars.")).toBeInTheDocument()

    const overall = within(dialog).getByRole("radiogroup", { name: /Overall rating/ })
    await userEvent.click(within(overall).getByRole("radio", { name: "5 stars" }))
    const clarity = within(dialog).getByRole("radiogroup", { name: /Was the agent's answer clear/ })
    await userEvent.click(within(clarity).getByRole("radio", { name: "4 stars" }))
    await userEvent.click(within(dialog).getByRole("radio", { name: "Partially" }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit feedback" }))

    expect(await screen.findByText("Your feedback was saved.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText("Feedback given")).toHaveLength(2))
    expect(screen.queryByRole("button", { name: /^Give feedback on/ })).not.toBeInTheDocument()
  })

  it("deletes a session with no feedback, after a confirmation", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("button", { name: /^Delete the session of/ }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this session?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    expect(await screen.findByText("1 session")).toBeInTheDocument()
  })

  it("starts a session with the agent, and opens it", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("button", { name: "Start a session" }))

    const campaign = campaignOf(world, "Support assistant pilot")
    await waitFor(() => expect(world.testerSessions[campaign.id]).toHaveLength(3))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(
          `${campaignUrlOf(world, "Support assistant pilot")}/test/sessions/${world.testerSessions[campaign.id]?.[0]?.id}`,
        ),
      ),
    )
  })

  it("asks which documents a session searches, for an agent with a document tag filter", async () => {
    const world = buildParticipantWorld()
    const campaign = campaignOf(world, "Support assistant pilot")
    world.documentTagFilters[campaign.agentId] = { options: DOCUMENT_TAGS, defaultTagId: null }
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("button", { name: "Start a session" }))
    const dialog = await screen.findByRole("dialog", { name: "Start a session" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Start" }))

    expect(
      within(dialog).getByText(
        "Pick the part of the knowledge base to search: this agent has no default.",
      ),
    ).toBeInTheDocument()
    expect(world.testerSessions[campaign.id]).toHaveLength(2)

    await userEvent.click(await within(dialog).findByRole("button", { name: /^Knowledge base/ }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Support" }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Start" }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/sessions\/[0-9a-f-]+$/))
    // The session starts with the id of the tag: its name can change.
    expect(Object.values(world.startedDocumentTagFilters)).toEqual([SUPPORT_TAG.id])
  })

  it("starts a session on the agent's default when the tester picks no document tag", async () => {
    const world = buildParticipantWorld()
    const campaign = campaignOf(world, "Support assistant pilot")
    world.documentTagFilters[campaign.agentId] = {
      options: DOCUMENT_TAGS,
      defaultTagId: PRICING_TAG.id,
    }
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("button", { name: "Start a session" }))
    const dialog = await screen.findByRole("dialog", { name: "Start a session" })
    expect(
      within(dialog).getByRole("button", { name: "Knowledge base Pricing Default" }),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Start" }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/sessions\/[0-9a-f-]+$/))
    expect(Object.values(world.startedDocumentTagFilters)).toEqual([undefined])
  })

  it("starts a session with no dialog for an agent with no document tag filter", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("button", { name: "Start a session" }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/sessions\/[0-9a-f-]+$/))
    expect(screen.queryByRole("dialog", { name: "Start a session" })).not.toBeInTheDocument()
    expect(Object.values(world.startedDocumentTagFilters)).toEqual([undefined])
  })

  it("forgets the missing pick once the dialog closes", async () => {
    const world = buildParticipantWorld()
    const campaign = campaignOf(world, "Support assistant pilot")
    world.documentTagFilters[campaign.agentId] = { options: [PRICING_TAG], defaultTagId: null }
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    const missing = "Pick the part of the knowledge base to search: this agent has no default."
    await userEvent.click(await screen.findByRole("button", { name: "Start a session" }))
    let dialog = await screen.findByRole("dialog", { name: "Start a session" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Start" }))
    expect(within(dialog).getByText(missing)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))

    await userEvent.click(await screen.findByRole("button", { name: "Start a session" }))
    dialog = await screen.findByRole("dialog", { name: "Start a session" })
    expect(within(dialog).queryByText(missing)).not.toBeInTheDocument()
  })

  it("lists the tester's sessions under the open campaign in the sidebar", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(await screen.findByRole("img", { name: "Feedback to give" })).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Feedback given" })).toBeInTheDocument()
  })

  it("opens the final survey in its tab", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("tab", { name: "Final survey" }))

    expect(
      await screen.findByRole("tab", { name: "Final survey", selected: true }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(`${campaignUrlOf(world, "Support assistant pilot")}/test/survey`),
    )
  })

  it("opens the final survey only once a session has the tester's feedback", async () => {
    const world = buildParticipantWorld()
    const campaign = campaignOf(world, "Support assistant pilot")
    for (const session of world.testerSessions[campaign.id] ?? []) {
      session.feedbackStatus = "pending"
    }
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(await screen.findByRole("button", { name: "Start a session" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Fill the final survey" })).not.toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Final survey" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  it("fills the final survey once, then offers to edit it", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    await userEvent.click(await screen.findByRole("link", { name: "Fill the final survey" }))
    const overall = await screen.findByRole("radiogroup", { name: /Overall rating/ })
    await userEvent.click(within(overall).getByRole("radio", { name: "3 stars" }))
    const satisfaction = screen.getByRole("radiogroup", { name: /How satisfied are you/ })
    await userEvent.click(within(satisfaction).getByRole("radio", { name: "4 stars" }))
    await userEvent.type(
      screen.getByRole("textbox", { name: "What should we improve first?" }),
      "Shorter answers.",
    )
    await userEvent.click(screen.getByRole("button", { name: "Submit survey" }))

    expect(await screen.findByText("Your survey was saved.")).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: "Edit my survey" })).toBeInTheDocument()
    const campaign = campaignOf(world, "Support assistant pilot")
    expect(world.testerSurveys[campaign.id]).toMatchObject({
      overallRating: 3,
      answers: [
        { questionId: "satisfaction", value: 4 },
        { questionId: "improve", value: "Shorter answers." },
      ],
    })
  })
})

describe("a tester's closed campaign", () => {
  it("says the campaign is closed, lists the tester's sessions, and offers nothing to do", async () => {
    const world = buildClosedTesterCampaignWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(
      await screen.findByText(
        "The campaign is closed: you can no longer start sessions or give feedback.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByText("2 sessions")).toBeInTheDocument()
    expect(screen.getByText("Feedback given")).toBeInTheDocument()
    expect(screen.getByText("No feedback")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Start a session" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Give feedback on/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Delete the session of/ })).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: /^(Chat in|View) the session of/ }),
    ).not.toBeInTheDocument()
    // The survey stays as the tester left it, with no way to change it.
    expect(
      screen.getByText("You filled the survey. Thank you for your feedback."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Edit my survey" })).not.toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Final survey" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  it("shows no final survey the tester never filled, and no way to start one", async () => {
    const world = buildClosedTesterCampaignWorld()
    world.testerSurveys[campaignOf(world, "Support assistant pilot").id] = null
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(await screen.findByText("2 sessions")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Final survey" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Fill the final survey" })).not.toBeInTheDocument()
  })

  it("says the tester started no session in a closed campaign where they had none", async () => {
    const world = buildClosedTesterCampaignWorld()
    world.testerSessions[campaignOf(world, "Support assistant pilot").id] = []
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(await screen.findByText("You started no session in this campaign.")).toBeInTheDocument()
    expect(screen.queryByText(/You have not started a session yet/)).not.toBeInTheDocument()
  })

  it("lists the campaign under Closed in the Tester menu, without its sessions", async () => {
    const world = buildClosedTesterCampaignWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Support assistant pilot")}/test`)

    expect(await screen.findByText("2 sessions")).toBeInTheDocument()
    expect(sidebarMenuEntries("Tester")).toEqual(["Closed", "Support assistant pilot"])
    expect(screen.queryByRole("img", { name: "Feedback to give" })).not.toBeInTheDocument()
  })

  it.each([
    [
      "the final survey",
      (world: EvalWorld) => `${campaignUrlOf(world, "Support assistant pilot")}/test/survey`,
    ],
    ["a session", (world: EvalWorld) => testerSessionUrlOf(world, "Support assistant pilot", 0)],
  ])("sends the tester from %s back to the campaign's sessions", async (_page, urlOf) => {
    const world = buildClosedTesterCampaignWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(urlOf(world))

    expect(
      await screen.findByText(
        "The campaign is closed: you can no longer start sessions or give feedback.",
      ),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(`${campaignUrlOf(world, "Support assistant pilot")}/test`),
    )
  })
})

describe("a tester's session with the agent", () => {
  it("shows the conversation, and streams the agent's reply to a new message", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    expect(await screen.findByText(/For a team of five/)).toBeInTheDocument()
    // The tester knows the reviewers read the session.
    expect(
      screen.getByText(
        "The reviewers of this campaign can read everything exchanged in this session.",
      ),
    ).toBeInTheDocument()
    // The documents the reply relied on show under it, as in the Desk.
    expect(screen.getByText("Used 1 source")).toBeInTheDocument()
    // With two questions, the message box offers the way to jump to one.
    expect(screen.getByRole("button", { name: "Jump to a message" })).toBeInTheDocument()
    // The way back leads to the campaign's sessions.
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      `${campaignUrlOf(world, "Support assistant pilot")}/test`,
    )
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Can we pay monthly?",
      { send: true },
    )

    expect(
      await screen.findByText(/Here is what I found about "Can we pay monthly\?"/),
    ).toBeInTheDocument()
    expect(screen.getByText("Can we pay monthly?")).toBeInTheDocument()
  })

  it("shows a form the agent fills in during the reply without a reload", async () => {
    const world = buildParticipantWorld()
    const campaignId = campaignOf(world, "Support assistant pilot").id
    const session = required(world.testerSessions[campaignId]?.[0], "the open session")
    server.use(
      mockStreamRoute(EvalConversationsRoutes.streamReply, () => {
        // The agent's tool saves the form on the server, then the stream says so.
        world.testerSessions[campaignId] = [
          {
            ...session,
            forms: [
              {
                agentId: session.agentId,
                status: "in_progress",
                state: { plan: "Pro" },
                updatedAt: Date.now(),
              },
            ],
          },
        ]
        const replyId = crypto.randomUUID()
        return [
          { event: { type: "start", messageId: replyId } },
          { event: { type: "notify_client", toolName: TOOL_NAMES.fillForm } },
          { event: { type: "chunk", messageId: replyId, content: "Noted." } },
          { event: { type: "end", messageId: replyId, fullContent: "Noted." } },
        ]
      }),
      ...worldHandlers(world),
    )
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    expect(await screen.findByText(/For a team of five/)).toBeInTheDocument()
    // No form yet: the page offers nothing to open in the side panel.
    expect(screen.queryByRole("button", { name: "Show the side panel" })).not.toBeInTheDocument()
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "We pick Pro",
      { send: true },
    )

    // The form is the page's one thing to open: the bar's button shows once it arrives.
    expect(await barMenuItems()).toContain("Form in progress")
  })

  it("says when a session expired, and leads to the campaign to start another", async () => {
    const world = buildParticipantWorld()
    server.use(
      mockStreamRoute(EvalConversationsRoutes.streamReply, () => apiError(410, "Session expired")),
      ...worldHandlers(world),
    )
    const { router } = renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    await writeMessage(
      await screen.findByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Hello",
      { send: true },
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This conversation has expired and its messages were erased.",
    )
    await userEvent.click(screen.getByRole("link", { name: "Start a session" }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(`${campaignUrlOf(world, "Support assistant pilot")}/test`),
      ),
    )
  })

  it("shows a form the agent fills in while the reply is still being written", async () => {
    const world = buildParticipantWorld()
    const campaignId = campaignOf(world, "Support assistant pilot").id
    const session = required(world.testerSessions[campaignId]?.[0], "the open session")
    const replyId = crypto.randomUUID()
    const stream = openMockStream(EvalConversationsRoutes.streamReply)
    server.use(
      mockStreamRoute(EvalConversationsRoutes.streamReply, () => {
        // The agent's tool saves the form, the stream says so, and the reply goes on.
        world.testerSessions[campaignId] = [
          {
            ...session,
            forms: [
              {
                agentId: session.agentId,
                status: "in_progress",
                state: { plan: "Pro" },
                updatedAt: Date.now(),
              },
            ],
          },
        ]
        stream.send({ type: "start", messageId: replyId })
        stream.send({ type: "notify_client", toolName: TOOL_NAMES.fillForm })
        return stream.response
      }),
      ...worldHandlers(world),
    )
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    expect(await screen.findByText(/For a team of five/)).toBeInTheDocument()
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "We pick Pro",
      { send: true },
    )

    try {
      // The stream is still open: the reply has not ended.
      // The form is the page's one thing to open: the bar's button shows once it arrives.
      expect(await barMenuItems()).toContain("Form in progress")
    } finally {
      // Whatever happened above, the stream ends here: it never stays open for the next spec.
      stream.send({ type: "end", messageId: replyId, fullContent: "Noted." })
      stream.close()
    }

    // The reply is over once the person can write again.
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Message to Helpful Assistant" })).toBeEnabled(),
    )
  })

  it("shows a form the agent filled in the last tool call once the reply ends", async () => {
    const world = buildParticipantWorld()
    const campaignId = campaignOf(world, "Support assistant pilot").id
    const session = required(world.testerSessions[campaignId]?.[0], "the open session")
    server.use(
      mockStreamRoute(EvalConversationsRoutes.streamReply, () => {
        // The form changes on the server, and the stream carries no tool event to say so.
        world.testerSessions[campaignId] = [
          {
            ...session,
            forms: [
              {
                agentId: session.agentId,
                status: "in_progress",
                state: { plan: "Pro" },
                updatedAt: Date.now(),
              },
            ],
          },
        ]
        const replyId = crypto.randomUUID()
        return [
          { event: { type: "start", messageId: replyId } },
          { event: { type: "chunk", messageId: replyId, content: "Noted." } },
          { event: { type: "end", messageId: replyId, fullContent: "Noted." } },
        ]
      }),
      ...worldHandlers(world),
    )
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    expect(await screen.findByText(/For a team of five/)).toBeInTheDocument()
    // No form yet: the page offers nothing to open in the side panel.
    expect(screen.queryByRole("button", { name: "Show the side panel" })).not.toBeInTheDocument()
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "We pick Pro",
      { send: true },
    )

    // The form is the page's one thing to open: the bar's button shows once it arrives.
    expect(await barMenuItems()).toContain("Form in progress")
  })

  it("ends with the tester's feedback, then goes back to the campaign", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    await userEvent.click(
      await screen.findByRole("button", { name: "End the session and give feedback" }),
    )
    // The feedback opens beside the conversation, which stays in view.
    const panel = await screen.findByRole("complementary", { name: "How was this session?" })
    expect(screen.getByText("Which plan should a team of five pick?")).toBeInTheDocument()
    const overall = within(panel).getByRole("radiogroup", { name: /Overall rating/ })
    await userEvent.click(within(overall).getByRole("radio", { name: "4 stars" }))
    const clarity = within(panel).getByRole("radiogroup", { name: /Was the agent's answer clear/ })
    await userEvent.click(within(clarity).getByRole("radio", { name: "4 stars" }))
    await userEvent.click(within(panel).getByRole("radio", { name: "Yes" }))
    await userEvent.click(within(panel).getByRole("button", { name: "Submit feedback" }))

    expect(await screen.findByRole("heading", { name: "Your sessions" })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText("Feedback given")).toHaveLength(2))
  })

  it("opens the forms of the session beside the feedback, as tabs", async () => {
    const world = buildParticipantWorld()
    const campaignId = campaignOf(world, "Support assistant pilot").id
    const session = required(world.testerSessions[campaignId]?.[0], "the open session")
    world.testerSessions[campaignId] = [
      {
        ...session,
        forms: [
          {
            agentId: session.agentId,
            status: "in_progress",
            state: { plan: "Pro" },
            updatedAt: Date.now(),
          },
        ],
      },
    ]
    // A reply of the session points to a resource.
    const reply = required(
      world.testerMessages[session.id]?.find((message) => (message.toolCalls?.length ?? 0) > 0),
      "a reply with tools",
    )
    reply.toolCalls?.push(
      buildToolCall({
        name: TOOL_NAMES.surfaceResources,
        arguments: {
          resources: [
            {
              id: crypto.randomUUID(),
              title: "Plan comparison",
              description: "Every plan, side by side.",
              link: "https://example.org/plans",
            },
          ],
        },
      }),
    )
    server.use(...worldHandlers(world))
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    // The session's button opens the feedback, as a tab of the side panel.
    await userEvent.click(
      await screen.findByRole("button", { name: "End the session and give feedback" }),
    )
    await screen.findByRole("complementary", { name: "How was this session?" })

    // The panel's « + » menu opens the forms beside it, in front: the feedback stays open.
    await openInSidePanel("Form in progress")
    expect(await screen.findByRole("complementary", { name: "Form in progress" })).toBeVisible()
    expect(tabTitles()).toEqual(["How was this session?", "Form in progress"])

    // A resource of a reply opens in a tab of its own, beside them.
    await userEvent.click(screen.getByRole("link", { name: /Plan comparison/ }))
    expect(await screen.findByRole("complementary", { name: "Plan comparison" })).toBeVisible()
    expect(tabTitles()).toEqual(["How was this session?", "Form in progress", "Plan comparison"])

    // Closing the feedback's tab leaves the others open.
    await userEvent.click(
      screen.getByRole("button", { name: "Close the tab How was this session?" }),
    )
    await waitFor(() => expect(tabTitles()).toEqual(["Form in progress", "Plan comparison"]))

    // The session's button opens the feedback again, at the end of the row.
    await userEvent.click(screen.getByRole("button", { name: "End the session and give feedback" }))
    expect(
      await screen.findByRole("complementary", { name: "How was this session?" }),
    ).toBeVisible()
    expect(tabTitles()).toEqual(["Form in progress", "Plan comparison", "How was this session?"])
  })

  it("brings the feedback in front from behind the forms, with what the tester wrote", async () => {
    const world = buildParticipantWorld()
    const campaignId = campaignOf(world, "Support assistant pilot").id
    const session = required(world.testerSessions[campaignId]?.[0], "the open session")
    world.testerSessions[campaignId] = [
      {
        ...session,
        forms: [
          {
            agentId: session.agentId,
            status: "in_progress",
            state: { plan: "Pro" },
            updatedAt: Date.now(),
          },
        ],
      },
    ]
    server.use(...worldHandlers(world))
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    const button = await screen.findByRole("button", { name: "End the session and give feedback" })
    await userEvent.click(button)
    const feedback = await screen.findByRole("complementary", { name: "How was this session?" })
    await userEvent.type(
      within(feedback).getByRole("textbox", { name: "Comment" }),
      "Clear answers",
    )
    expect(button).toHaveAttribute("aria-pressed", "true")

    // The forms come in front: the feedback waits behind them.
    await openInSidePanel("Form in progress")
    expect(await screen.findByRole("complementary", { name: "Form in progress" })).toBeVisible()
    expect(button).toHaveAttribute("aria-pressed", "false")

    // The session's button brings the feedback back in front, as the tester left it.
    await userEvent.click(button)
    const back = await screen.findByRole("complementary", { name: "How was this session?" })
    expect(within(back).getByRole("textbox", { name: "Comment" })).toHaveValue("Clear answers")
    expect(tabTitles()).toEqual(["How was this session?", "Form in progress"])
    expect(button).toHaveAttribute("aria-pressed", "true")

    // From the front, the button closes it, as before.
    await userEvent.click(button)
    await waitFor(() => expect(tabTitles()).toEqual(["Form in progress"]))
  })

  it("keeps what the tester wrote when the panel closes, and shows it as the feedback opens again", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 0))

    const button = await screen.findByRole("button", { name: "End the session and give feedback" })
    await userEvent.click(button)
    const feedback = await screen.findByRole("complementary", { name: "How was this session?" })
    const overall = within(feedback).getByRole("radiogroup", { name: /Overall rating/ })
    await userEvent.click(within(overall).getByRole("radio", { name: "4 stars" }))
    await userEvent.type(
      within(feedback).getByRole("textbox", { name: "Comment" }),
      "Clear answers",
    )

    // The panel's options close every tab, the feedback's with them.
    await closeSidePanel()
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "How was this session?" }),
      ).not.toBeInTheDocument(),
    )

    // The session's button opens the feedback again, as the tester left it.
    await userEvent.click(button)
    const back = await screen.findByRole("complementary", { name: "How was this session?" })
    expect(within(back).getByRole("textbox", { name: "Comment" })).toHaveValue("Clear answers")
    const rating = within(back).getByRole("radiogroup", { name: /Overall rating/ })
    expect(within(rating).getByRole("radio", { name: "4 stars" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
  })

  it("keeps a session whose feedback is given readable, with no way to end it again", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(testerSessionUrlOf(world, "Support assistant pilot", 1))

    expect(await screen.findByText(/You can change plan at any time/)).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "End the session and give feedback" }),
    ).not.toBeInTheDocument()
  })

  it("is not found for a session that is not the tester's", async () => {
    const world = buildParticipantWorld()
    server.use(...worldHandlers(world))
    renderApp(
      `${campaignUrlOf(world, "Support assistant pilot")}/test/sessions/${crypto.randomUUID()}`,
    )

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})
