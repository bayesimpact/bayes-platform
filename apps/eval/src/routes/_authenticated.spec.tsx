import { EvalAccountRoutes, EvalMyInvitationsRoutes } from "@bayes-platform/eval-contracts"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { claimAutomaticSignIn } from "@/lib/auth/session"
import {
  buildInvitedParticipantWorld,
  buildNoEvaluationAccessWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"

const signIn = vi.hoisted(() => vi.fn())
const hasSession = vi.hoisted(() => vi.fn(async () => true))

// The sign-in is watched here: this mock wins over the one of setup.ts.
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  hasSession,
  getAccessToken: async () => "test-token",
  endSession: async () => undefined,
  signIn,
}))

beforeEach(() => {
  signIn.mockClear()
  hasSession.mockResolvedValue(true)
})

const refuseMe = (message: string) =>
  mockRoute(EvalAccountRoutes.getMe, () => apiError(401, message))

describe("a sign-in the API refuses", () => {
  it("is explained, and sends the person nowhere on its own", async () => {
    server.use(refuseMe("The identity provider does not report the email of this user as verified"))
    renderApp("/eval/")

    expect(await screen.findByText("Verify your email")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })
})

describe("a session that ends again right after a new sign-in", () => {
  it("stops the sign-ins and says so, rather than loop", async () => {
    // A new sign-in started a moment ago, and the API still refuses the token it brought.
    expect(claimAutomaticSignIn()).toBe(true)
    server.use(refuseMe("Unauthorized"))
    renderApp("/eval/")

    expect(await screen.findByText("The sign-in keeps failing")).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it("starts a new sign-in once, when none started lately", async () => {
    server.use(refuseMe("Unauthorized"))
    renderApp("/eval/")

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })
})

describe("a session the browser does not keep", () => {
  it("starts a sign-in when none started lately", async () => {
    hasSession.mockResolvedValue(false)
    renderApp("/eval/")

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })

  it("stops after a sign-in a moment ago, and says so, rather than loop", async () => {
    // A sign-in completed a moment ago, but the browser kept no session from it.
    expect(claimAutomaticSignIn()).toBe(true)
    hasSession.mockResolvedValue(false)
    renderApp("/eval/")

    expect(await screen.findByText("The sign-in keeps failing")).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })
})

describe("the access to the app", () => {
  it("opens to the evaluator of a project", async () => {
    renderApp("/eval/")

    expect(await screen.findByRole("heading", { name: "Helpful Assistant" })).toBeInTheDocument()
    expect(screen.queryByText("You have no access to Evaluation yet")).not.toBeInTheDocument()
  })

  it("stays closed to a person who evaluates no project, and says why", async () => {
    server.use(...worldHandlers(buildNoEvaluationAccessWorld()))
    renderApp("/eval/")

    expect(await screen.findByText("You have no access to Evaluation yet")).toBeInTheDocument()
    expect(screen.queryByRole("main")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/onboarding",
    )
  })
})

describe("a person without access who holds invitations", () => {
  const NO_ACCESS = "You have no access to Evaluation yet"
  const acceptButton = (campaignName: string) =>
    screen.findByRole("button", { name: `Accept the invitation to ${campaignName}` })
  const declineButton = (campaignName: string) =>
    screen.findByRole("button", { name: `Decline the invitation to ${campaignName}` })

  it("reads them in place of the request for access", async () => {
    server.use(...worldHandlers(buildInvitedParticipantWorld()))
    renderApp("/eval/")

    expect(await screen.findByText("2 pending invitations")).toBeInTheDocument()
    expect(screen.getByText("Accept an invitation to get access.")).toBeInTheDocument()
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
    expect(screen.queryByText(NO_ACCESS)).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to home" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument()
  })

  it("opens the campaign once they accept, and never says they have no access", async () => {
    const world = buildInvitedParticipantWorld()
    // The last invitation: once it is answered, the list is empty.
    world.myInvitations = world.myInvitations.slice(0, 1)
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")
    const shownTexts: string[] = []
    const observer = new MutationObserver(() => shownTexts.push(document.body.textContent))
    const accept = await acceptButton("Support assistant pilot")
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    await userEvent.click(accept)

    expect(await screen.findByText("You joined Support assistant pilot.")).toBeInTheDocument()
    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(
        new RegExp(`/review-campaigns/${world.campaigns[0]?.id}/test$`),
      ),
    )
    expect(await screen.findByRole("button", { name: "Tester" })).toBeInTheDocument()
    observer.disconnect()
    expect(shownTexts.filter((text) => text.includes(NO_ACCESS))).toEqual([])
    expect(shownTexts.filter((text) => text.includes("have no agent yet"))).toEqual([])
  })

  it("asks for access again once they declined every one", async () => {
    server.use(...worldHandlers(buildInvitedParticipantWorld()))
    renderApp("/eval/")

    await userEvent.click(await declineButton("Support assistant pilot"))
    expect(await screen.findByText("1 pending invitation")).toBeInTheDocument()
    await userEvent.click(await declineButton("Pricing questions"))

    expect(await screen.findByText(NO_ACCESS)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /the invitation to/ })).not.toBeInTheDocument()
  })

  it("can try again when the invitations do not load", async () => {
    server.use(...worldHandlers(buildInvitedParticipantWorld()))
    server.use(mockRoute(EvalMyInvitationsRoutes.getMine, () => apiError(500), { once: true }))
    renderApp("/eval/")

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }))

    expect(await screen.findByText("2 pending invitations")).toBeInTheDocument()
  })
})
