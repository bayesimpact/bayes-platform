import { composeStories, setProjectAnnotations } from "@storybook/react-vite"
import { act, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as extractionStories from "./Extraction.stories"

setProjectAnnotations(previewAnnotations)

const { DocumentDetails, CsvRunStopConfirmation, ...pageStories } =
  composeStories(extractionStories)

/** Each story of a page and what it shows once loaded: every story is listed. */
const PAGES = {
  NewExtraction: () => screen.findByRole("heading", { name: "What should Document Reader read?" }),
  ExtractionPending: () => screen.findByText("The agent is reading the document…"),
  ExtractionResult: () => screen.findByRole("heading", { name: "quarterly-report.pdf" }),
  ExtractionFailure: () =>
    screen.findByText(/The document has more pages than the agent can read at once/),
  CsvSetup: () => screen.findByRole("heading", { name: "articles.csv" }),
  CsvSetupOfHeaderOnlyFile: () => screen.findByText("This file has no rows"),
  CsvSetupOfFileWithoutColumns: () => screen.findByText("This file has no columns"),
  CsvRun: () => screen.findByText("24 of 24 rows"),
} satisfies Record<keyof typeof pageStories, unknown>

describe("the stories of an extraction agent's playground", () => {
  it.each(Object.entries(PAGES))("%s opens its page", async (name, shows) => {
    // The key is one of the stories: the map above lists them all.
    const Story = pageStories[name as keyof typeof pageStories]
    await Story.load()
    render(<Story />)
    expect(await shows()).toBeInTheDocument()
  })

  it("DocumentDetails opens a document beside the page", async () => {
    await DocumentDetails.load()
    const { container } = render(<DocumentDetails />)
    await screen.findByRole("heading", { name: "What should Document Reader read?" })
    await act(() => DocumentDetails.play?.({ canvasElement: container }))
    expect(await screen.findByRole("complementary")).toBeInTheDocument()
  })

  it("CsvRunStopConfirmation asks before the run stops", async () => {
    await CsvRunStopConfirmation.load()
    const { container } = render(<CsvRunStopConfirmation />)
    await act(() => CsvRunStopConfirmation.play?.({ canvasElement: container }))
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
  })
})
