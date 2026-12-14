import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { ResourcePanel } from "../components/ResourcePanel"

/**
 * A resource a reply points to, open beside the conversation: a video plays, an image shows, a
 * page or a file shows in a frame. Many sites refuse a frame, which the page cannot tell: the
 * panel says so, and its footer opens the resource in a new tab.
 */
const meta = {
  title: "Chat/Panels/ResourcePanel",
  component: ResourcePanel,
  parameters: { layout: "fullscreen" },
  args: {
    resource: {
      kind: "page",
      title: "Pricing page",
      description: "Every plan and what it includes.",
      url: "https://example.org/",
    },
    onClose: fn(),
  },
  decorators: [
    (Story) => (
      <div className="flex h-svh w-full">
        <div className="flex-1 p-6 text-sm text-muted-foreground">The conversation</div>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ResourcePanel>

export default meta
type Story = StoryObj<typeof meta>

/** A web page, in a frame, with the hint for a page that stays blank. */
export const Page: Story = {}

/** A site that refuses to be framed: the frame stays blank, and the hint says to open a new tab. */
export const PageThatRefusesAFrame: Story = {
  args: {
    resource: {
      kind: "page",
      title: "Help center",
      description: "Articles on billing.",
      url: "https://github.com/",
    },
  },
}

/** A YouTube video, which plays in the panel; the footer opens it on YouTube. */
export const Video: Story = {
  args: {
    resource: {
      kind: "video",
      title: "How to change your plan",
      description: "A two-minute video that walks through the Billing tab.",
      url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
      videoId: "aqz-KE-bpKQ",
    },
  },
}

/** An image, with its description under it. */
export const Image: Story = {
  args: {
    resource: {
      kind: "image",
      title: "Plan comparison chart",
      description: "The plans side by side.\nUpdated each quarter.",
      url: "https://placehold.co/800x450.png",
    },
  },
}

/** A resource without a description. */
export const WithoutDescription: Story = {
  args: {
    resource: {
      kind: "image",
      title: "Plan comparison chart",
      description: null,
      url: "https://placehold.co/800x450.png",
    },
  },
}

/** A long title, cut in the panel's header. */
export const LongTitle: Story = {
  args: {
    resource: {
      kind: "page",
      title: "Everything you need to know about plans, seats, invoices and refunds in one place",
      description: null,
      url: "https://example.org/",
    },
  },
}

/** On a phone, the panel covers the conversation. */
export const OnAPhone: Story = {
  globals: { viewport: { value: "iphone14", isRotated: false } },
}
