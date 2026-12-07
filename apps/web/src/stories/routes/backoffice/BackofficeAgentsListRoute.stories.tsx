import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { backofficeRoutes } from "@/backoffice/routes/BackofficeRoutes"
import { BackofficeAgentRoutes } from "@/backoffice/routes/helpers"
import { buildDecorator, render } from "@/stories/decorators"
import {
  type BackofficeStoryArgs,
  backofficeStoryArgs,
  backofficeStoryArgTypes,
  buildBackofficeData,
  buildMockBackofficeService,
} from "@/stories/routes/backoffice/helpers"

type StoryArgs = BackofficeStoryArgs

// The panel lists agents again on mount: the mock service returns the seeded page.
const decorator = buildDecorator<StoryArgs>((args) => {
  const { baseSeeds, agents } = buildBackofficeData(args)
  return {
    state: baseSeeds,
    services: { backoffice: buildMockBackofficeService({ agents }) },
  }
})

const meta = {
  title: "routes/backoffice/agents/list",
  parameters: { layout: "fullscreen" },
  argTypes: backofficeStoryArgTypes,
  args: backofficeStoryArgs,
  decorators: [decorator],
  render: render({
    path: BackofficeAgentRoutes.agents.path,
    routes: backofficeRoutes,
  }),
} satisfies Meta<StoryArgs>

export default meta
type Story = StoryObj<typeof meta>

/** Agents in every state: change a filter to see the list answer. */
export const Populated: Story = {}

/** One filter set: its trigger shows the choice, and "Clear filters" appears. */
export const FilteredByStatus: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("combobox", { name: "Status" }))
    await userEvent.click(
      await within(document.body).findByRole("option", { name: "Not published" }),
    )
  },
}

/** Filters that no agent matches. */
export const NoMatch: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("combobox", { name: "Type" }))
    await userEvent.click(await within(document.body).findByRole("option", { name: "Extraction" }))
    await userEvent.click(await canvas.findByRole("combobox", { name: "Integration" }))
    await userEvent.click(
      await within(document.body).findByRole("option", { name: "Widget or API" }),
    )
  },
}

export const Empty: Story = {
  args: { ...backofficeStoryArgs, withAgents: false },
}
