import "./preview.css"
import { loadMessages as loadAppUiMessages } from "@bayes-platform/app-ui/locales"
import { i18n } from "@lingui/core"
import type { Preview } from "@storybook/react-vite"
import { INITIAL_VIEWPORTS } from "storybook/viewport"
import { LOCALES, type Locale, loadMessages } from "../src/locales"
import { StoryProviders } from "../src/stories/StoryProviders"
import { type ChatStoryParameters, serveStoryWorld } from "../src/stories/story-api"

const LANGUAGE_NAMES: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
  es: "Español",
  pl: "Polski",
}

const isLocale = (value: unknown): value is Locale => LOCALES.some((locale) => locale === value)

/** Shows the chat in a language, with the texts of app-ui it renders, as an app loads them. */
async function activateLocale(locale: Locale): Promise<void> {
  const [appUi, chat] = await Promise.all([loadAppUiMessages(locale), loadMessages(locale)])
  i18n.loadAndActivate({ locale, messages: { ...appUi, ...chat } })
  document.documentElement.lang = locale
}

const preview: Preview = {
  // Each story gets what an app gives the chat, afresh.
  decorators: [
    (Story, { id }) => (
      <StoryProviders key={id}>
        <Story />
      </StoryProviders>
    ),
  ],
  globalTypes: {
    locale: {
      description: "The language of the chat",
      toolbar: {
        icon: "globe",
        items: LOCALES.map((locale) => ({ value: locale, title: LANGUAGE_NAMES[locale] })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { locale: "en" },
  parameters: {
    layout: "padded",
    controls: { expanded: true },
    // The whole conversation first, then its parts as they nest.
    options: {
      storySort: {
        order: ["Chat", ["Conversation", "Message", "Reply", "Message box", "Panels", "Markdown"]],
      },
    },
    viewport: {
      options: {
        ...INITIAL_VIEWPORTS,
        iphone14: {
          name: "iPhone 14 (390px)",
          styles: { width: "390px", height: "844px" },
          type: "mobile",
        },
      },
    },
  },
  // Each story starts from its own world on the mocked API, in the language of the toolbar.
  loaders: [
    async ({ globals, parameters }) => {
      await activateLocale(isLocale(globals.locale) ? globals.locale : "en")
      const chatParameters: ChatStoryParameters | undefined = parameters.chat
      serveStoryWorld(chatParameters)
      return {}
    },
  ],
}

export default preview
