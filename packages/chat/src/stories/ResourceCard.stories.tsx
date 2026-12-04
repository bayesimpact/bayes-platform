import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import type { ChatResource } from "../chat-messages"
import { ResourceCard } from "../components/ResourceCard"
import { sampleResources } from "./story-data"

/** The sample resource of that id. */
function resourceOf(id: string): ChatResource {
  const resource = sampleResources.find((sample) => sample.id === id)
  if (!resource) throw new Error(`No sample resource ${id}`)
  return resource
}

/**
 * A resource a reply points to, as a card: a YouTube video shows its thumbnail, an image or a
 * library file shows itself, a web page shows its title. A plain click calls `onOpenResource`,
 * which opens it beside the conversation; a link that is neither a web page nor a library file
 * shows a card that is no link.
 */
const meta = {
  title: "Chat/Reply/ResourceCard",
  component: ResourceCard,
  args: { resource: resourceOf("resource-page"), onOpenResource: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ResourceCard>

export default meta
type Story = StoryObj<typeof meta>

/** A web page: its title, its description and the arrow of a link. */
export const WebPage: Story = {}

/** A YouTube video: its thumbnail with a play button. A click plays it in the side panel. */
export const YouTubeVideo: Story = {
  args: { resource: resourceOf("resource-video") },
}

/** An image link: the image itself. */
export const Image: Story = {
  args: { resource: resourceOf("resource-image") },
}

/**
 * A file of the agent's library, which shows as an image when it is one. No API serves it here:
 * the image fails, and the card shows its title alone.
 */
export const LibraryFile: Story = {
  args: { resource: resourceOf("resource-file") },
}

/** A link that is neither a web page nor a library file: a card that is no link, with no arrow. */
export const NoLink: Story = {
  args: { resource: resourceOf("resource-no-link") },
}

/** An image that fails to load: the card drops it and shows its title alone. */
export const MediaFails: Story = {
  args: {
    resource: {
      id: "resource-missing-image",
      title: "Plan comparison chart",
      description: "An image the server no longer has.",
      link: "https://example.org/missing-chart.png",
    },
  },
}

/** A resource with no description. */
export const NoDescription: Story = {
  args: { resource: { ...resourceOf("resource-page"), description: "" } },
}

/** A long title, cut on one line, and a long description, cut on two. */
export const LongTexts: Story = {
  args: {
    resource: {
      id: "resource-long",
      title: "Everything about plans, seats, invoices, refunds and support in one long guide",
      description:
        "A guide that walks through each plan, what it includes, how the seats are counted, when the invoices are sent, how a refund works and how fast the support answers, with examples for teams of every size.",
      link: "https://example.org/guides/plans",
    },
  },
}
