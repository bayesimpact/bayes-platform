import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { appUpdate } from "@/lib/app-update"
import { buildSeveralProjectsWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

/** The warning of the banner once a new release is out. */
const BANNER_TEXT = "Reloading the page clears what you have not sent or saved."

/** Opens an agent's page, with the page's reload watched. */
async function openAgentPage() {
  const reload = vi.spyOn(window.location, "reload").mockImplementation(() => undefined)
  onTestFinished(() => {
    reload.mockRestore()
  })
  const world = buildSeveralProjectsWorld()
  server.use(...worldHandlers(world))
  const { router } = renderApp(agentUrlOf(world, "Writing Helper"))
  await screen.findByRole("heading", { name: "Try Writing Helper in the playground" })
  const goToAnotherAgent = () =>
    act(() => router.navigate({ href: routerPathOf(agentUrlOf(world, "Helpful Assistant")) }))
  return { reload, router, goToAnotherAgent }
}

describe("a new release of the app", () => {
  it("shows a banner whose button reloads the page, and nothing reloads on its own", async () => {
    const { reload } = await openAgentPage()
    expect(screen.queryByText(BANNER_TEXT)).not.toBeInTheDocument()

    act(() => appUpdate.reportStaleBuild())

    expect(await screen.findByText(BANNER_TEXT)).toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Reload" }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it("loads in full on the next move to another page", async () => {
    const { reload, goToAnotherAgent } = await openAgentPage()
    act(() => appUpdate.reportStaleBuild())

    await goToAnotherAgent()

    expect(reload).toHaveBeenCalledOnce()
  })

  it("keeps a change of the page's search a client one", async () => {
    const { reload, router } = await openAgentPage()
    act(() => appUpdate.reportStaleBuild())

    await act(() => router.navigate({ href: `${router.state.location.pathname}?probe=1` }))

    expect(reload).not.toHaveBeenCalled()
  })

  it("counts a file of this release gone from the server, as Vite tells", async () => {
    await openAgentPage()

    act(() => {
      window.dispatchEvent(new Event("vite:preloadError"))
    })

    expect(await screen.findByText(BANNER_TEXT)).toBeInTheDocument()
  })
})
