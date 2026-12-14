import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { ResourceCards } from "../components/ResourceCards"
import { sampleResources } from "./story-data"

/**
 * The resources a reply points to, as cards in two columns, one on a phone. A plain click opens
 * one beside the conversation (`onOpenResource`); a Cmd, Ctrl or middle click opens a new tab.
 */
const meta = {
  title: "Chat/Reply/ResourceCards",
  component: ResourceCards,
  args: { resources: sampleResources, onOpenResource: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ResourceCards>

export default meta
type Story = StoryObj<typeof meta>

/** Every kind of resource: a video, a page, an image, a library file and a link with no address. */
export const EveryKind: Story = {}

/** One resource alone. */
export const OneResource: Story = {
  args: { resources: sampleResources.slice(1, 2) },
}

/** Two resources side by side. */
export const TwoResources: Story = {
  args: { resources: sampleResources.slice(0, 2) },
}

/** On a phone, the cards stand in one column. */
export const OnAPhone: Story = {
  globals: { viewport: { value: "iphone14", isRotated: false } },
}
