import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { SourcesList } from "../components/SourcesList"
import { mockRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { chatStory } from "./story-api"
import { sampleSources, storyConversation } from "./story-data"

/**
 * The documents a reply relied on: one line, "Used 3 sources", that opens on each document and
 * the passages it cited. A document shared with the project's members has a button that opens it;
 * a crawled web page has none.
 */
const meta = {
  title: "Chat/Reply/SourcesList",
  component: SourcesList,
  args: { conversation: storyConversation, sources: sampleSources },
} satisfies Meta<typeof SourcesList>

export default meta
type Story = StoryObj<typeof meta>

/** Opens the list, as the person does with a click on its line. */
const openSources = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await userEvent.click(await within(canvasElement).findByText(/^Used \d+ sources?$/))
}

/** Three sources, folded into their line. */
export const Folded: Story = {}

/** Three sources, opened: two documents that open, and a crawled web page that does not. */
export const Opened: Story = {
  play: openSources,
}

/** One source: the line says "Used 1 source". */
export const OneSource: Story = {
  args: { sources: sampleSources.slice(0, 1) },
  play: openSources,
}

/** A crawled web page alone: no file to open. */
export const WebPageOnly: Story = {
  args: { sources: sampleSources.slice(2) },
  play: openSources,
}

/** The documents are not shared with every member of the project: no button opens them. */
export const DocumentsNotPublic: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.documents.getIsPublic, () => ({ isPublicDocument: false })),
    ],
  }),
  play: openSources,
}

/** The app still asks whether the documents are public: their buttons wait to show. */
export const PublicStatusLoading: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.documents.getIsPublic, () => new Promise<never>(() => {})),
    ],
  }),
  play: openSources,
}
