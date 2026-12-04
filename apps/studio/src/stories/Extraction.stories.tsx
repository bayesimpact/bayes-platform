import {
  StudioAgentSessionsRoutes,
  StudioCsvExtractionsRoutes,
} from "@bayes-platform/studio-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import {
  buildCsvFilesWithoutRowsWorld,
  buildCsvRunInProgressWorld,
  buildExtractionAgentWorld,
  type StudioWorld,
} from "@/test/factories/studio-world.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { studio } from "@/test/msw/story-api"
import { extractionUrlsOf } from "@/test/studio-urls"
import { studioMeta } from "./studio-meta"

/** The extractions of an extraction agent: of a document, and of a CSV file. */
const meta = {
  title: "Studio/Extraction playground",
  ...studioMeta,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/**
 * Answers the CSV runs of a world as they are: the mocked API does a few more rows at each poll,
 * and would end a run within seconds.
 */
const csvRunsAsTheyAreHandlers = (world: StudioWorld) => [
  mockRoute(
    StudioAgentSessionsRoutes.getCsvExtractionRuns,
    ({ params }) => world.csvExtractionRuns[params.agentId] ?? [],
  ),
  mockRoute(
    StudioCsvExtractionsRoutes.getOne,
    ({ params }) =>
      (world.csvExtractionRuns[params.agentId] ?? []).find(
        (run) => run.id === params.agentCsvExtractionRunId,
      ) ?? apiError(404),
  ),
]

export const NewExtraction: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).newExtractionUrl,
  }),
}

/** A document's details beside the page: the story opens those of the quarterly report. */
export const DocumentDetails: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).newExtractionUrl,
  }),
  play: async ({ canvasElement }) => {
    // The page's own list: the sidebar's history names the report too.
    const page = await within(canvasElement).findByRole("main", {}, { timeout: 5000 })
    const details = await within(page).findByRole(
      "button",
      { name: /quarterly-report\.pdf/, expanded: false },
      { timeout: 5000 },
    )
    await userEvent.click(details)
  },
}

/** The notes are still being read: the page shows the agent reading, then the result. */
export const ExtractionPending: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).runUrl("meeting-notes.md"),
  }),
}

export const ExtractionResult: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).runUrl("quarterly-report.pdf"),
  }),
}

export const ExtractionFailure: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).runUrl("scanned-manual.pdf"),
  }),
}

export const CsvSetup: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).csvSetupUrl("articles.csv"),
  }),
}

/**
 * A CSV file with a header line and no data row has no row for the agent to run on: its page
 * says so, and leads to another file.
 */
export const CsvSetupOfHeaderOnlyFile: Story = {
  parameters: studio({
    world: buildCsvFilesWithoutRowsWorld,
    url: (world) => extractionUrlsOf(world).csvSetupUrl("header-only.csv"),
  }),
}

/**
 * A CSV file with no header line has no column to set up: its page says so, and leads to another
 * file.
 */
export const CsvSetupOfFileWithoutColumns: Story = {
  parameters: studio({
    world: buildCsvFilesWithoutRowsWorld,
    url: (world) => extractionUrlsOf(world).csvSetupUrl("empty.csv"),
  }),
}

export const CsvRun: Story = {
  parameters: studio({
    world: buildExtractionAgentWorld,
    url: (world) => extractionUrlsOf(world).csvRunUrl("articles.csv"),
  }),
}

/**
 * The run of a CSV file still goes on, and the person clicked "Stop": the app asks before it
 * stops the run. The story's run stays where it is until the person confirms.
 */
export const CsvRunStopConfirmation: Story = {
  parameters: studio({
    world: buildCsvRunInProgressWorld,
    handlers: csvRunsAsTheyAreHandlers,
    url: (world) => extractionUrlsOf(world).csvRunUrl("articles.csv"),
  }),
  // The button's name in either language of the toolbar.
  play: async ({ canvasElement }) => {
    const stop = await within(canvasElement).findByRole(
      "button",
      { name: /^(Stop|Arrêter)$/ },
      { timeout: 5000 },
    )
    await userEvent.click(stop)
  },
}
