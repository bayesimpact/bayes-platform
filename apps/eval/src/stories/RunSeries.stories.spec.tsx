import { composeStories, setProjectAnnotations } from "@storybook/react-vite"
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as runSeriesStories from "./RunSeries.stories"

setProjectAnnotations(previewAnnotations)

const stories = composeStories(runSeriesStories)

/** Each story, and what it shows once its page loaded: every story is listed. */
const PAGES = {
  ConversationSeries: {
    Story: stories.ConversationSeries,
    loaded: () => screen.findByText("Stable records: 1 of 2"),
  },
  ConversationSeriesRecord: {
    Story: stories.ConversationSeriesRecord,
    loaded: async () => {
      const sheet = await screen.findByRole("dialog", { name: "Record" })
      return within(sheet).findByText(/^Answer of run 3/)
    },
  },
  ConversationSeriesUnderWay: {
    Story: stories.ConversationSeriesUnderWay,
    loaded: () => screen.findByText("Not enough completed runs to measure stability"),
  },
  ExtractionSeries: {
    Story: stories.ExtractionSeries,
    loaded: () => screen.findByText("Stable records: 1 of 3"),
  },
  ExtractionSeriesRecord: {
    Story: stories.ExtractionSeriesRecord,
    loaded: async () => {
      const sheet = await screen.findByRole("dialog", { name: "Record" })
      return within(sheet).findByText("The model did not answer in time.")
    },
  },
} satisfies Record<keyof typeof stories, unknown>

/** The pages the app shows when something went wrong. */
const ERROR_PAGES = ["This page could not load", "Page not found"]

describe("the stories of the run series", () => {
  it.each(Object.entries(PAGES))("%s opens its page", async (_name, { Story, loaded }) => {
    await Story.load()
    render(<Story />)

    expect(await loaded()).toBeInTheDocument()
    for (const title of ERROR_PAGES) expect(screen.queryByText(title)).not.toBeInTheDocument()
  })
})
