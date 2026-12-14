import { openInSidePanel, tabTitles } from "@bayes-platform/app-ui/testing/side-panel"
import { fileSizeOf } from "@bayes-platform/frontend-lib"
import { EXTRACTION_MAX_BYTES } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import { buildExtractionAgentWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { hiddenFileInput } from "@/test/file-input"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { extractionUrlsOf } from "@/test/studio-urls"

/** A world with an extraction agent, served by the mocked API, which the test reads back. */
function serveExtractionWorld(): StudioWorld {
  const world = buildExtractionAgentWorld()
  server.use(...worldHandlers(world))
  return world
}

describe("a new extraction", () => {
  it("marks the page as the playground, which has no message box to wear the tag", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    await screen.findByRole("heading", { name: "What should Document Reader read?" })
    // At the start of the top bar, just after the sidebar's button.
    const barStart = screen.getByRole("banner").querySelector("[data-slot=header-start]")
    expect(barStart).toHaveTextContent("Playground")
  })

  it("uploads a document, then opens its extraction while the agent reads it", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(extractionUrlsOf(world).newExtractionUrl)

    await screen.findByRole("heading", { name: "What should Document Reader read?" })
    await userEvent.upload(
      hiddenFileInput(),
      new File(["%PDF-1.7"], "project-brief.pdf", { type: "application/pdf" }),
    )

    expect(await screen.findByRole("heading", { name: "project-brief.pdf" })).toBeInTheDocument()
    expect(screen.getByText("The agent is reading the document…")).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/extraction\/runs\//)
    expect(
      await screen.findByRole("link", { name: "project-brief.pdf In progress" }),
    ).toBeInTheDocument()
  })

  it("uploads a CSV file with no header line, then says that it has no columns", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(extractionUrlsOf(world).newExtractionUrl)

    await screen.findByRole("heading", { name: "What should Document Reader read?" })
    await userEvent.upload(hiddenFileInput(), new File(["\n"], "empty.csv", { type: "text/csv" }))

    expect(await screen.findByText("This file has no columns")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "empty.csv" })).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/extraction\/csv\//)
  })

  it("refuses a file it cannot read, and says why", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    await screen.findByRole("heading", { name: "What should Document Reader read?" })
    await userEvent.upload(hiddenFileInput(), new File(["slides"], "slides.pptx", { type: "" }), {
      applyAccept: false,
    })

    expect(
      await screen.findByText(
        "slides.pptx cannot be read. Give a PDF, a PNG or JPEG image, a text or a CSV file.",
      ),
    ).toBeInTheDocument()
  })

  it("extracts again a document uploaded before, and sets up a CSV file before it runs", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(extractionUrlsOf(world).newExtractionUrl)

    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(
      within(documents).getByRole("button", { name: "Set up the extraction of articles.csv" }),
    )
    expect(await screen.findByRole("heading", { name: "articles.csv" })).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/extraction\/csv\//)

    router.history.back()
    const again = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(within(again).getByRole("button", { name: "Extract contract.pdf" }))
    expect(await screen.findByRole("heading", { name: "contract.pdf" })).toBeInTheDocument()
  })

  it("shows a document's details beside the page, and extracts it from there", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(
      within(documents).getByRole("button", { name: "Details of meeting-notes.md" }),
    )
    const panel = await screen.findByRole("complementary", { name: "meeting-notes.md" })

    expect(within(panel).getByText("text/markdown")).toBeInTheDocument()
    expect(within(panel).getByText("French")).toBeInTheDocument()
    expect(within(panel).getByRole("heading", { name: "Réunion d'équipe" })).toBeInTheDocument()
    expect(
      within(documents).getByRole("button", { name: "Details of meeting-notes.md" }),
    ).toHaveAttribute("aria-expanded", "true")

    await userEvent.click(within(panel).getByRole("button", { name: "Extract" }))
    expect(await screen.findByRole("heading", { name: "meeting-notes.md" })).toBeInTheDocument()
  })

  it("says when the agent has read no text of a document yet", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(
      within(documents).getByRole("button", { name: "Details of contract.pdf" }),
    )
    const panel = await screen.findByRole("complementary", { name: "contract.pdf" })

    expect(
      within(panel).getByText("The agent reads the document's text in its first extraction."),
    ).toBeInTheDocument()
    await openInSidePanel(/^Settings/)
    await userEvent.click(screen.getByRole("button", { name: "Close the tab contract.pdf" }))
    expect(screen.queryByRole("tab", { name: "contract.pdf" })).not.toBeInTheDocument()
    expect(tabTitles()).toEqual(["Settings"])
  })

  it("shows the details of another document in the same tab", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)
    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(
      within(documents).getByRole("button", { name: "Details of contract.pdf" }),
    )
    await screen.findByRole("complementary", { name: "contract.pdf" })

    await userEvent.click(
      within(documents).getByRole("button", { name: "Details of meeting-notes.md" }),
    )

    const panel = await screen.findByRole("complementary", { name: "meeting-notes.md" })
    expect(within(panel).getByText("text/markdown")).toBeInTheDocument()
    expect(tabTitles()).toEqual(["meeting-notes.md"])
  })

  it("brings each document the person picks in front of the settings, with the focus", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)
    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(
      within(documents).getByRole("button", { name: "Details of contract.pdf" }),
    )
    await openInSidePanel(/^Settings/)
    expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute("aria-selected", "true")

    await userEvent.click(
      within(documents).getByRole("button", { name: "Details of meeting-notes.md" }),
    )

    const tab = await screen.findByRole("tab", { name: "meeting-notes.md" })
    expect(tab).toHaveAttribute("aria-selected", "true")
    expect(tabTitles()).toEqual(["meeting-notes.md", "Settings"])
    await waitFor(() => expect(tab).toHaveFocus())
  })

  it("deletes a document uploaded before, after a confirmation", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(within(documents).getByRole("button", { name: "Delete contract.pdf" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this document?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    expect(await screen.findByText("contract.pdf was deleted.")).toBeInTheDocument()
    expect(
      within(documents).queryByRole("button", { name: "Extract contract.pdf" }),
    ).not.toBeInTheDocument()
  })

  it("forgets a deleted CSV file, whose setup a step forward no longer shows", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(extractionUrlsOf(world).newExtractionUrl)

    const documents = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(
      within(documents).getByRole("button", { name: "Set up the extraction of articles.csv" }),
    )
    await screen.findByRole("heading", { name: "articles.csv" })
    router.history.back()
    const again = await screen.findByRole("region", { name: "Your documents" })
    await userEvent.click(within(again).getByRole("button", { name: "Delete articles.csv" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this document?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))
    await screen.findByText("articles.csv was deleted.")

    router.history.forward()
    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("a file too large for an extraction", () => {
  it("is refused, with the limit the contracts set", async () => {
    const world = buildExtractionAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(extractionUrlsOf(world).newExtractionUrl)
    const file = new File(["%PDF-1.7"], "archive.pdf", { type: "application/pdf" })
    Object.defineProperty(file, "size", { value: EXTRACTION_MAX_BYTES + 1 })

    await userEvent.upload(await screen.findByLabelText("File to extract"), file)

    const limit = fileSizeOf(EXTRACTION_MAX_BYTES, "en")
    // The contracts set the limit in binary units, which reads as a round number.
    expect(limit).toBe("25 MB")
    expect(await screen.findByText(`archive.pdf is larger than ${limit}.`)).toBeInTheDocument()
    expect(
      screen.getByText(`PDF, image, text or CSV file, up to ${limit}.`, { exact: false }),
    ).toBeInTheDocument()
  })

  it("starts an extraction on the version of the settings the person picked", async () => {
    const world = buildExtractionAgentWorld()
    const reader = required(world.agents[0], "the extraction agent")
    world.agentVersions[reader.id] = [
      buildAgentVersion({ revision: 2, isDraft: true }),
      buildAgentVersion({ revision: 1, isProduction: true }),
    ]
    server.use(...worldHandlers(world))
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    // The draft by default: the playground asks no revision, and the API runs the draft first.
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Settings version new extractions run with: v2 · Draft",
      }),
    )
    await userEvent.click(await screen.findByRole("menuitemradio", { name: /v1 · in production/ }))
    await userEvent.upload(
      hiddenFileInput(),
      new File(["%PDF-1.7"], "project-brief.pdf", { type: "application/pdf" }),
    )

    expect(await screen.findByRole("heading", { name: "project-brief.pdf" })).toBeInTheDocument()
    expect(world.extractionRevisions).toEqual([1])
    // The run names the version it ran with.
    expect(screen.getByTitle("Settings version the extraction ran with")).toHaveTextContent("v1")
  })

  it("asks no revision while the person picked none", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    await screen.findByRole("heading", { name: "What should Document Reader read?" })
    // An agent with one version offers no choice.
    expect(
      screen.queryByRole("button", { name: /^Settings version new extractions run with/ }),
    ).not.toBeInTheDocument()
    await userEvent.upload(
      hiddenFileInput(),
      new File(["%PDF-1.7"], "project-brief.pdf", { type: "application/pdf" }),
    )

    expect(await screen.findByRole("heading", { name: "project-brief.pdf" })).toBeInTheDocument()
    expect(world.extractionRevisions).toEqual([undefined])
  })
})
