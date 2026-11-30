import { StudioAccountRoutes } from "@bayes-platform/studio-contracts"
import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { claimAutomaticSignIn } from "@/lib/auth/session"
import { buildNoStudioAccessWorld } from "@/test/factories/studio-world.factory"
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
  mockRoute(StudioAccountRoutes.getMe, () => apiError(401, message))

describe("a sign-in the API refuses", () => {
  it("is explained, and sends the person nowhere on its own", async () => {
    server.use(refuseMe("The identity provider does not report the email of this user as verified"))
    renderApp("/studio/")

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
    renderApp("/studio/")

    expect(await screen.findByText("The sign-in keeps failing")).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it("starts a new sign-in once, when none started lately", async () => {
    server.use(refuseMe("Unauthorized"))
    renderApp("/studio/")

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })
})

describe("a session the browser does not keep", () => {
  it("starts a sign-in when none started lately", async () => {
    hasSession.mockResolvedValue(false)
    renderApp("/studio/")

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })

  it("stops after a sign-in a moment ago, and says so, rather than loop", async () => {
    // A sign-in completed a moment ago, but the browser kept no session from it.
    expect(claimAutomaticSignIn()).toBe(true)
    hasSession.mockResolvedValue(false)
    renderApp("/studio/")

    expect(await screen.findByText("The sign-in keeps failing")).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })
})

describe("the access to the app", () => {
  it("opens to the owner of a project", async () => {
    renderApp("/studio/")

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(screen.queryByText("You have no access to the Studio yet")).not.toBeInTheDocument()
  })

  it("stays closed to a person no project opens its Studio to, and says why", async () => {
    server.use(...worldHandlers(buildNoStudioAccessWorld()))
    renderApp("/studio/")

    expect(await screen.findByText("You have no access to the Studio yet")).toBeInTheDocument()
    expect(screen.queryByRole("main")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/onboarding",
    )
  })
})
