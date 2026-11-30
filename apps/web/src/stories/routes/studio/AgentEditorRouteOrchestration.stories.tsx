import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import i18n from "@/i18n"
import { openEditorSection } from "@/stories/routes/studio/agent-editor"
import editorMeta, { ConversationAgent } from "./AgentEditorRoute.stories"

/**
 * The Orchestration section of the agent editor. The stories sit in a folder of their own under
 * the editor's stories, and reuse its route and its seeded conversation agent. The title is
 * written out: Storybook reads it from the source.
 */
const meta = {
  ...editorMeta,
  title: "routes/studio/project/agent/edit/orchestration",
} satisfies Meta<typeof editorMeta.args>

export default meta
type Story = StoryObj<typeof editorMeta>

/**
 * The dialog renders outside the canvas, and fades in: the check waits for the end of the fade,
 * a dialog found too early is not visible yet.
 */
async function expectDialogVisible() {
  const dialog = await within(document.body).findByRole("dialog")
  await waitFor(() => expect(dialog).toBeVisible())
}

/**
 * The section with one sub-agent: its tool name and its mode side by side, then its description
 * with the character count. Under it, the agents that can still be added. The section shows
 * beside the menu, with its own Save: a change applies in production at once.
 */
export const Default: Story = {
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    const canvas = await openEditorSection(canvasElement, "orchestration")
    await expect(await canvas.findByDisplayValue("ask_research_agent")).toBeVisible()
    // Nothing changed yet: there is nothing to save.
    await expect(canvas.getByRole("button", { name: i18n.t("actions:save") })).toBeDisabled()
  },
}

/** No sub-agent yet: the empty state, then every other conversation agent of the project. */
export const WithoutSubAgents: Story = {
  args: { withSubAgents: false },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    await openEditorSection(canvasElement, "orchestration")
  },
}

/**
 * The user adds a sub-agent, then asks for another section without saving: the editor asks
 * before it drops the change.
 */
export const LeftWithUnsavedChanges: Story = {
  args: { withSubAgents: false },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    const canvas = await openEditorSection(canvasElement, "orchestration")
    const [addButton] = await canvas.findAllByRole("button", {
      name: i18n.t("agentSettings:orchestration.add"),
    })
    if (!addButton) throw new Error("The story needs an agent to add as a sub-agent")
    await userEvent.click(addButton)
    await expect(canvas.getByRole("button", { name: i18n.t("actions:save") })).toBeEnabled()
    await userEvent.click(
      canvas.getByRole("button", { name: i18n.t("agentSettings:tabs.general") }),
    )
    await expectDialogVisible()
  },
}

/** Removing a sub-agent drops its tool name and its description: it asks first. */
export const RemoveSubAgent: Story = {
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    const canvas = await openEditorSection(canvasElement, "orchestration")
    await userEvent.click(
      await canvas.findByRole("button", { name: i18n.t("agentSettings:orchestration.remove") }),
    )
    await expectDialogVisible()
  },
}

/** The instructions of an agent that can be added, read-only, in a full-page sheet. */
export const AgentInstructions: Story = {
  args: { withSubAgents: false },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    const canvas = await openEditorSection(canvasElement, "orchestration")
    const [instructionsButton] = await canvas.findAllByRole("button", {
      name: i18n.t("agentSettings:props.instructions"),
    })
    if (!instructionsButton) throw new Error("The story needs an agent to add as a sub-agent")
    await userEvent.click(instructionsButton)
    await expectDialogVisible()
  },
}
