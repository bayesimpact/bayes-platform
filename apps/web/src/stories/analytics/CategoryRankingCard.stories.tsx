import type { Meta, StoryObj } from "@storybook/react-vite"
import { MemoryRouter } from "react-router-dom"
import { userEvent, within } from "storybook/test"
import { agentFactory } from "@/common/features/agents/agent.factory"
import { organizationFactory } from "@/common/features/organizations/organization.factory"
import { projectFactory } from "@/common/features/projects/projects.factory"
import { buildStoryCategoryPoints, buildStoryDates } from "@/stories/analytics/helpers"
import { CategoryRankingCard } from "@/studio/features/analytics/agent/components/CategoryRankingCard"
import { analyticsCategoryChangeFactory } from "@/studio/features/analytics/project/analytics.factory"

const organization = organizationFactory.build()
const project = projectFactory.transient({ organization }).build()
const agent = agentFactory.transient({ project }).build({ name: "Helpful Assistant" })
const DATES = buildStoryDates("2026-05-10", 14)

const meta = {
  title: "analytics/CategoryRankingCard",
  component: CategoryRankingCard,
  parameters: { layout: "padded" },
  // The link to the versions is a router link.
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    allDates: DATES,
    points: buildStoryCategoryPoints({ agents: [agent], dates: DATES }),
  },
} satisfies Meta<typeof CategoryRankingCard>

export default meta
type Story = StoryObj<typeof meta>

export const Ranking: Story = {}

export const WithoutUncategorized: Story = {
  args: {
    points: buildStoryCategoryPoints({ agents: [agent], dates: DATES, withUncategorized: false }),
  },
}

export const Empty: Story = {
  args: { points: [] },
}

/** Opens the row of a category, to show its daily chart and the markers on it. */
function openRow(categoryName: string): Story["play"] {
  return async ({ canvasElement }) => {
    // The name of the row also holds its figures, so match on how it starts.
    const row = await within(canvasElement).findByRole("button", {
      name: new RegExp(`^${categoryName}`),
    })
    await userEvent.click(row)
  }
}

const descriptionChange = analyticsCategoryChangeFactory.build({
  categoryId: "support",
  date: DATES[6],
})
const rename = analyticsCategoryChangeFactory.build({
  categoryId: "pricing",
  date: DATES[9],
  nameChanged: true,
  descriptionChanged: false,
})

/**
 * The description of one category changed. The header says so, the row and its trend carry a
 * mark, and the daily chart has the number of the new version on the day of the change. The
 * reader cannot see the versions.
 */
export const DescriptionChanged: Story = {
  args: { categoryChanges: [descriptionChange] },
  play: openRow("Support"),
}

/** A category renamed during the period: the whole series is under the new name. */
export const Renamed: Story = {
  args: { categoryChanges: [rename] },
  play: openRow("Pricing"),
}

/** A project owner or admin: the header links to the versions of the categories. */
export const WithVersionsLink: Story = {
  args: { categoryChanges: [descriptionChange], versionsHref: "/admin" },
  play: openRow("Support"),
}

/**
 * Several categories changed, one of them three times: twice on the same day (one marker, name
 * and description) and once more later.
 */
export const SeveralChanges: Story = {
  args: {
    versionsHref: "/admin",
    categoryChanges: [
      descriptionChange,
      analyticsCategoryChangeFactory.build({
        categoryId: "support",
        date: DATES[6],
        revision: 3,
        nameChanged: true,
        descriptionChanged: false,
      }),
      analyticsCategoryChangeFactory.build({
        categoryId: "support",
        date: DATES[11],
        revision: 4,
      }),
      rename,
      analyticsCategoryChangeFactory.build({ categoryId: "billing", date: DATES[3] }),
    ],
  },
  play: openRow("Support"),
}

/** A change on the first day of the period: the marker sits on the first bar. */
export const ChangeOnFirstDay: Story = {
  args: {
    categoryChanges: [
      analyticsCategoryChangeFactory.build({ categoryId: "support", date: DATES[0] }),
    ],
  },
  play: openRow("Support"),
}

const LONG_DATES = buildStoryDates("2026-03-01", 90)

/** Ninety days: the bars are too thin for the number of a version, so a dot marks the change. */
export const LongPeriod: Story = {
  args: {
    allDates: LONG_DATES,
    points: buildStoryCategoryPoints({ agents: [agent], dates: LONG_DATES }),
    categoryChanges: [
      analyticsCategoryChangeFactory.build({ categoryId: "support", date: LONG_DATES[30] }),
      analyticsCategoryChangeFactory.build({
        categoryId: "support",
        date: LONG_DATES[62],
        revision: 3,
      }),
    ],
  },
  play: openRow("Support"),
}
