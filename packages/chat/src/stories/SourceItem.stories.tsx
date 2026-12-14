import type { Meta, StoryObj } from "@storybook/react-vite"
import { SourceItem } from "../components/SourceItem"
import { apiError, mockRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { chatStory } from "./story-api"
import { sampleSources, storyConversation, storyId } from "./story-data"

const [pdfSource, docxSource, webSource] = sampleSources
if (!pdfSource || !docxSource || !webSource) throw new Error("The samples hold three sources")

/**
 * One document a reply relied on, with the passages it cited. Its button opens the document in a
 * new tab, once the app knows the person may open it.
 */
const meta = {
  title: "Chat/Reply/SourceItem",
  component: SourceItem,
  args: { conversation: storyConversation, source: pdfSource },
  // An item of the list of sources.
  decorators: [
    (Story) => (
      <ul className="max-w-xl text-muted-foreground">
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof SourceItem>

export default meta
type Story = StoryObj<typeof meta>

/** A document shared with the project's members, with two passages and its button. */
export const PublicDocument: Story = {}

/** A document with a single passage. */
export const OnePassage: Story = {
  args: { source: docxSource },
}

/** A page of a crawled website: a globe, and no file to open. */
export const WebPage: Story = {
  args: { source: webSource },
}

/** A document that is not shared with every member: no button. */
export const NotPublic: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.documents.getIsPublic, () => ({ isPublicDocument: false })),
    ],
  }),
}

/** A document with no title: "Untitled document". */
export const Untitled: Story = {
  args: {
    source: { documentId: storyId(504), chunks: pdfSource.chunks },
  },
}

/** A document the reply cited no passage of. */
export const NoPassage: Story = {
  args: { source: { ...pdfSource, chunks: [] } },
}

/** A long title, which is cut, and a long passage, which wraps. */
export const LongTitleAndPassage: Story = {
  args: {
    source: {
      documentId: storyId(505),
      documentTitle:
        "Pricing, billing and support terms for every plan, with the changes of this year and the next.pdf",
      chunks: [
        {
          chunkId: "chunk-long",
          partialContent:
            "Each plan renews every month on the day it started. A change of plan takes effect at once: the seats go up or down, and the next invoice shows the difference for the rest of the month. A paused plan keeps its data for three months, after which it closes unless the account owner picks a plan again.",
        },
      ],
    },
  },
}

/** The document's link cannot be had: a click on the button shows an error toast. */
export const OpenFails: Story = {
  parameters: chatStory({
    handlers: () => [mockRoute(testRoutes.documents.getTemporaryUrl, () => apiError(500))],
  }),
}
