import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, within } from "storybook/test"
import { ConversationView } from "../components/ConversationView"
import { ConversationFrame } from "./ConversationFrame"
import { chatStory } from "./story-api"
import { AGENT_NAME, buildForm, sampleConversation, storyConversation } from "./story-data"

/**
 * The conversation under a side panel host, as the playground mounts it: the forms and each
 * resource a reply points to open together as tabs of one full-height panel, beside the
 * conversation. Opening a resource that is already open brings its tab forward.
 */
const meta = {
  title: "Chat/Conversation/ConversationView with tabs",
  component: ConversationView,
  parameters: { layout: "fullscreen", ...chatStory({ messages: sampleConversation }) },
  decorators: [
    (Story) => (
      <SidePanelHostProvider>
        <div className="flex h-svh w-full">
          <div className="flex min-w-0 flex-1">
            <ConversationFrame>
              <Story />
            </ConversationFrame>
          </div>
          <SidePanelHost />
        </div>
      </SidePanelHostProvider>
    ),
  ],
  args: {
    conversation: storyConversation,
    agentName: AGENT_NAME,
    forms: [buildForm()],
    hasSourcesTool: true,
    onSidePanelDismiss: fn(),
  },
} satisfies Meta<typeof ConversationView>

export default meta
type Story = StoryObj<typeof meta>

/**
 * The video of a reply, then the forms, which the panel's « + » menu opens beside it: two tabs,
 * the forms in front. Under a host, the conversation has no Forms button of its own.
 */
export const VideoAndForms: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("link", { name: /How to change your plan/ }))
    // The panel and its menu sit outside the conversation, the menu in a portal.
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await page.findByRole("button", { name: "Open in the panel" }))
    await userEvent.click(await page.findByRole("menuitem", { name: "Form in progress" }))
    await expect(await page.findAllByRole("tab")).toHaveLength(2)
    await expect(page.getByRole("tab", { name: "Form in progress" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await expect(args.onSidePanelDismiss).not.toHaveBeenCalled()
  },
}
