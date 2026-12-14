import { composeStories, setProjectAnnotations } from "@storybook/react-vite"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as pageStories from "./AgentPages.stories"

setProjectAnnotations(previewAnnotations)

const stories = composeStories(pageStories)

/** Each story and something its page shows once loaded: every story is listed. */
const PAGES = {
  Analytics: () => screen.findByRole("button", { name: "Date range: Last 7 days" }),
  AnalyticsOverAMonth: () => screen.findByRole("button", { name: "Date range: Last 30 days" }),
  Feedback: () => screen.findByText("The price is the yearly one, not the monthly one."),
  Members: () => screen.findByRole("region", { name: "Pending invitations" }),
  SafetyReview: () => screen.findByRole("textbox", { name: "Session id" }),
} satisfies Record<keyof typeof stories, unknown>

describe("the stories of the pages about an agent", () => {
  it.each(Object.entries(PAGES))("%s opens its page", async (name, shows) => {
    // The key is one of the stories: the map above lists them all.
    const Story = stories[name as keyof typeof stories]
    await Story.load()
    render(<Story />)
    expect(await shows()).toBeInTheDocument()
  })

  it("Analytics ranks the categories of the agent's conversations", async () => {
    await stories.Analytics.load()
    render(<stories.Analytics />)
    expect(
      await screen.findByRole("heading", { name: "Conversations by category" }),
    ).toBeInTheDocument()
    expect(await screen.findByText("Pricing")).toBeInTheDocument()
  })

  it("Members offers to take a role from a member, and locks an owner's", async () => {
    await stories.Members.load()
    render(<stories.Members />)
    expect(
      await screen.findByRole("button", { name: "Owner cannot be removed" }),
    ).toBeInTheDocument()
    // Two members hold the admin role beside another one.
    expect(screen.getAllByRole("button", { name: "Remove Admin" })).toHaveLength(2)
  })
})
