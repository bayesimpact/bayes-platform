import { StudioAccountRoutes } from "@bayes-platform/studio-contracts"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { claimAutomaticSignIn } from "@/lib/auth/session"
import { buildMe } from "@/test/factories/account.factory"
import {
  buildNoStudioAccessWorld,
  buildTermsToAcceptWorld,
} from "@/test/factories/studio-world.factory"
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
    renderApp("/playground/")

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
    renderApp("/playground/")

    expect(await screen.findByText("The sign-in keeps failing")).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it("starts a new sign-in once, when none started lately", async () => {
    server.use(refuseMe("Unauthorized"))
    renderApp("/playground/")

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })
})

describe("a session the browser does not keep", () => {
  it("starts a sign-in when none started lately", async () => {
    hasSession.mockResolvedValue(false)
    renderApp("/playground/")

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })

  it("stops after a sign-in a moment ago, and says so, rather than loop", async () => {
    // A sign-in completed a moment ago, but the browser kept no session from it.
    expect(claimAutomaticSignIn()).toBe(true)
    hasSession.mockResolvedValue(false)
    renderApp("/playground/")

    expect(await screen.findByText("The sign-in keeps failing")).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })
})

describe("the access to the app", () => {
  it("opens to the owner of a project", async () => {
    renderApp("/playground/")

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(screen.queryByText("You have no access to the Studio yet")).not.toBeInTheDocument()
  })

  it("stays closed to a person no project opens its Studio to, and says why", async () => {
    server.use(...worldHandlers(buildNoStudioAccessWorld()))
    renderApp("/playground/")

    expect(await screen.findByText("You have no access to the Studio yet")).toBeInTheDocument()
    expect(screen.queryByRole("main")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/onboarding",
    )
  })
})

describe("the terms", () => {
  it("come before the Studio, which opens once the required ones are accepted", async () => {
    const world = buildTermsToAcceptWorld()
    server.use(...worldHandlers(world))
    renderApp("/playground/")

    expect(await screen.findByRole("heading", { name: "Before you start" })).toBeInTheDocument()
    expect(
      screen.getByText("Read and accept the terms of the Studio to continue."),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).not.toBeInTheDocument()

    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "I accept the general conditions of service (required)",
      }),
    )
    await userEvent.click(
      screen.getByRole("checkbox", { name: "I accept the privacy policy (required)" }),
    )
    expect(screen.getByRole("link", { name: /^Read it.*the privacy policy/ })).toHaveAttribute(
      "href",
      "https://example.org/terms/privacy-policy",
    )
    await userEvent.click(screen.getByRole("button", { name: "Accept and continue" }))

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    // The AI usage policy is the person's choice: left unchecked, it is sent as refused.
    expect(world.termsAcceptances).toEqual([{ aiUsagePolicyAccepted: false }])
  })

  it("send the AI usage policy as accepted when the person ticks it", async () => {
    const world = buildTermsToAcceptWorld()
    server.use(...worldHandlers(world))
    renderApp("/playground/")

    for (const name of [
      "I accept the general conditions of service (required)",
      "I accept the privacy policy (required)",
      "I accept the AI systems usage policy (optional)",
    ]) {
      await userEvent.click(await screen.findByRole("checkbox", { name }))
    }
    await userEvent.click(screen.getByRole("button", { name: "Accept and continue" }))

    await vi.waitFor(() =>
      expect(world.termsAcceptances).toEqual([{ aiUsagePolicyAccepted: true }]),
    )
  })

  it("say which ones are required when the person sends the form with them unchecked", async () => {
    const world = buildTermsToAcceptWorld()
    server.use(...worldHandlers(world))
    renderApp("/playground/")

    await userEvent.click(await screen.findByRole("button", { name: "Accept and continue" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Accept the general conditions and the privacy policy to continue.",
    )
    expect(
      screen.getByRole("checkbox", { name: "I accept the privacy policy (required)" }),
    ).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("heading", { name: "Before you start" })).toBeInTheDocument()
    expect(world.termsAcceptances).toEqual([])
  })

  it("say so in a toast when the answer is not saved, and stay", async () => {
    server.use(
      mockRoute(StudioAccountRoutes.acceptTerms, () => apiError(500)),
      ...worldHandlers(buildTermsToAcceptWorld()),
    )
    renderApp("/playground/")

    await userEvent.click(
      await screen.findByRole("checkbox", {
        name: "I accept the general conditions of service (required)",
      }),
    )
    await userEvent.click(
      screen.getByRole("checkbox", { name: "I accept the privacy policy (required)" }),
    )
    await userEvent.click(screen.getByRole("button", { name: "Accept and continue" }))

    expect(
      await screen.findByText("Your answer could not be saved. Try again."),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Before you start" })).toBeInTheDocument()
  })

  it("come before the page that says a person has no access to the Studio", async () => {
    server.use(...worldHandlers(buildNoStudioAccessWorld(), buildMe({ termsAccepted: false })))
    renderApp("/playground/")

    expect(await screen.findByRole("heading", { name: "Before you start" })).toBeInTheDocument()
    expect(screen.queryByText("You have no access to the Studio yet")).not.toBeInTheDocument()
  })
})
