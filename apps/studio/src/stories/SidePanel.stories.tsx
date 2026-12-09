import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import {
  buildResourcesConversationWorld,
  RESOURCES_CONVERSATION_TITLE,
} from "@/test/factories/studio-world.factory"
import { studio } from "@/test/msw/story-api"
import { sessionUrlOf } from "@/test/studio-urls"
import { studioMeta } from "./studio-meta"

/**
 * The side panel beside a conversation, full height, with one tab for each thing the person
 * opened: the agent's settings, what the agent remembers and each resource its reply points to.
 * Every story opens "Changing my plan", whose reply points to a video, a page and an image.
 */
const meta = {
  title: "Studio/Side panel",
  ...studioMeta,
  parameters: studio({
    world: buildResourcesConversationWorld,
    url: (world) => sessionUrlOf(world, RESOURCES_CONVERSATION_TITLE),
  }),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The conversation with the agent's settings open by its URL: the panel holds one tab. */
const settingsUrl = (world: Parameters<typeof sessionUrlOf>[0]): string =>
  `${sessionUrlOf(world, RESOURCES_CONVERSATION_TITLE)}?settings=true`

const withSettings = studio({ world: buildResourcesConversationWorld, url: settingsUrl })

/** The settings in a tab of their own, in the panel that reaches the top of the window. */
export const SettingsOpen: Story = { parameters: withSettings }

/** Opens a resource of the reply, from its card. */
async function openResource(canvasElement: HTMLElement, title: RegExp) {
  await userEvent.click(await within(canvasElement).findByRole("link", { name: title }))
}

/**
 * The video of the reply opened beside the settings: it opens in a tab of its own, in front. The
 * shortcut then brings the settings forward again.
 */
export const VideoAndSettings: Story = {
  parameters: withSettings,
  play: async function openVideoThenSettings({ canvasElement }) {
    await openResource(canvasElement, /^How to change your plan/)
    await within(canvasElement).findByRole("tab", { name: "How to change your plan" })
    // Command on a Mac, Control elsewhere: the page takes the one its platform asks for.
    await userEvent.keyboard("{Control>}{Meta>}j{/Meta}{/Control}")
  },
}

/**
 * Three resources, the memory and the settings: five tabs, more than the panel's width holds. The
 * row never scrolls: the tabs that fit show, the one in front among them, and the « More tabs »
 * button after them lists the others; the long titles end with an ellipsis. With the panel open,
 * the memory opens from the « + » menu at the end of the row, in place of its button in the
 * page's bar.
 */
export const ManyTabs: Story = {
  parameters: withSettings,
  play: async function openEveryTab({ canvasElement }) {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Open in the panel" }))
    // The menu sits in a portal, outside the canvas.
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await page.findByRole("menuitem", { name: /^Memory/ }))
    await openResource(canvasElement, /^How to change your plan/)
    await openResource(canvasElement, /^Pricing page/)
    await openResource(canvasElement, /^Plan comparison chart/)
  },
}

/**
 * The « + » menu at the end of the row, open: what the page can open in the panel, which its bar
 * no longer shows while the panel does. The settings, open already, are greyed out.
 */
export const OpenMenu: Story = {
  parameters: withSettings,
  play: async function openTheMenu({ canvasElement }) {
    await userEvent.click(
      await within(canvasElement).findByRole("button", { name: "Open in the panel" }),
    )
  },
}

/** The panel at phone width: it covers the page, with its row of tabs at the top. */
export const OnAPhone: Story = {
  parameters: withSettings,
  globals: { viewport: { value: "iphone14", isRotated: false } },
}

/** The panel in French, with the settings open: the tab and the buttons are translated. */
export const InFrench: Story = {
  parameters: withSettings,
  globals: { locale: "fr" },
}
