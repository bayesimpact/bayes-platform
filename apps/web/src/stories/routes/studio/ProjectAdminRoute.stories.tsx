import { PROJECT_AGENT_SESSION_CATEGORY_REVISION_READ_PERMISSION } from "@bayes-platform/api-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"
import {
  projectAgentSessionCategoryFactory,
  projectAgentSessionCategoryRevisionFactory,
  retentionSweepRunFactory,
} from "@/common/features/projects/projects.factory"
import type { ProjectAgentSessionCategory } from "@/common/features/projects/projects.models"
import i18n from "@/i18n"
import { buildDecorator, render } from "@/stories/decorators"
import { buildMockProjectsService } from "@/stories/projects/mock-services"
import {
  buildStudioData,
  type StudioStoryArgs,
  studioStoryArgs,
  studioStoryArgTypes,
} from "@/stories/routes/studio/helpers"
import { mergeSeeds, seed } from "@/stories/seed"
import { StudioRoutes } from "@/studio/routes/helpers"
import { studioRoutes } from "@/studio/routes/StudioRoutes"

type StoryArgs = StudioStoryArgs & {
  withAgentSessionCategories?: boolean
  /** Gives some of the categories a description. Off shows categories with a name only. */
  withCategoryDescriptions?: boolean
  /** Off shows the categories to a person who cannot read their history. */
  canReadCategoryRevisions?: boolean
  withRetentionLog?: boolean
}

const meta = {
  title: "routes/studio/project/admin",
  parameters: { layout: "fullscreen" },
  argTypes: {
    ...studioStoryArgTypes,
    withAgentSessionCategories: { control: "boolean" },
    withCategoryDescriptions: { control: "boolean" },
    canReadCategoryRevisions: { control: "boolean" },
    withRetentionLog: { control: "boolean" },
  },
  args: {
    ...studioStoryArgs,
    withAgentSessionCategories: false,
    withCategoryDescriptions: true,
    canReadCategoryRevisions: true,
    withRetentionLog: true,
  },
  render: render({
    routes: studioRoutes,
    path: StudioRoutes.projectAdmin.path,
  }),
} satisfies Meta<StoryArgs>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Two pairs of close names, which a description tells apart, and one category left without one.
 * Conversations already have "Billing question", which is at its third revision, and "Onboarding".
 */
function buildCategories(withDescriptions: boolean): ProjectAgentSessionCategory[] {
  const categories = [
    {
      name: "Billing question",
      isUsedInConversation: true,
      revision: 3,
      description:
        "The user asks how an amount was calculated, disputes a charge or asks about payment terms.",
    },
    {
      name: "Invoice lookup",
      description:
        "The user wants a copy of an invoice or its status. No question about the amount itself.",
    },
    {
      name: "Out of scope",
      description:
        "A real request the assistant cannot handle: another product, another team, a decision only a person can take.",
    },
    {
      name: "Off topic",
      description: "Small talk, jokes or tests with no request behind them.",
    },
    { name: "Onboarding", isUsedInConversation: true, description: null },
  ]
  return categories.map(({ name, description, isUsedInConversation, revision }) =>
    projectAgentSessionCategoryFactory.build({
      name,
      revision: revision ?? 1,
      description: withDescriptions ? description : null,
      isUsedInConversation: isUsedInConversation ?? false,
    }),
  )
}

const HOUR_MS = 60 * 60 * 1000

/** The three revisions of "Billing question": a first name, a description, then both reworded. */
const BILLING_QUESTION_REVISIONS = [
  {
    revision: 3,
    name: "Billing question",
    description:
      "The user asks how an amount was calculated, disputes a charge or asks about payment terms.",
    createdAt: Date.now() - 2 * HOUR_MS,
    createdByName: "Sam Rivera",
  },
  {
    revision: 2,
    name: "Billing",
    description: "The user asks about an amount on an invoice.",
    createdAt: Date.now() - 9 * 24 * HOUR_MS,
    createdByName: "Alex Martin",
  },
  {
    revision: 1,
    name: "Billing",
    description: null,
    createdAt: Date.now() - 40 * 24 * HOUR_MS,
    createdByName: null,
  },
].map((revision) => projectAgentSessionCategoryRevisionFactory.build(revision))

const projectAdminDecorator = buildDecorator<StoryArgs>(
  ({
    withAgentSessionCategories,
    withCategoryDescriptions,
    canReadCategoryRevisions,
    withRetentionLog,
    ...args
  }) => {
    const { baseSeeds, project } = buildStudioData(args)
    const categories = withAgentSessionCategories
      ? buildCategories(withCategoryDescriptions ?? true)
      : []
    const seededProject = {
      ...project,
      agentSessionCategories: categories,
      permissions: [
        ...project.permissions,
        ...((canReadCategoryRevisions ?? true)
          ? [PROJECT_AGENT_SESSION_CATEGORY_REVISION_READ_PERMISSION]
          : []),
      ],
    }
    const retentionLog = {
      nextRunAt: Date.now() + 8 * 60 * 60 * 1000,
      runs: withRetentionLog
        ? [
            retentionSweepRunFactory.build({ status: "OK", purgedCount: 12 }),
            retentionSweepRunFactory.build({
              status: "PARTIAL",
              purgedCount: 3,
              report:
                "- Conversations purged: 3\n- Embed sessions purged: 0\n- Purge failures: 2 (retried on the next run)",
            }),
            retentionSweepRunFactory.build({
              status: "ERROR",
              purgedCount: 0,
              report: "The run failed: the database connection dropped.",
            }),
            retentionSweepRunFactory.build({ status: "OK", purgedCount: 0 }),
          ]
        : [],
    }
    return {
      state: mergeSeeds(
        baseSeeds,
        seed.projects([seededProject], { currentId: seededProject.id }),
        seed.retentionSweepRuns(retentionLog),
      ),
      services: {
        projects: buildMockProjectsService({
          projects: [seededProject],
          retentionSweepRuns: retentionLog,
          categoryRevisions: BILLING_QUESTION_REVISIONS,
        }),
      },
    }
  },
)

const body = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body)

// Labels come from i18n: the story runs in the language Storybook is set to.
async function openCategoriesTab(canvasElement: HTMLElement) {
  const page = body(canvasElement)
  await userEvent.click(
    await page.findByRole("tab", { name: i18n.t("projectAdmin:tabs.agentSessionCategories") }),
  )
  return page
}

async function openRetentionTab(canvasElement: HTMLElement) {
  const page = body(canvasElement)
  await userEvent.click(
    await page.findByRole("tab", { name: i18n.t("projectAdmin:tabs.retention") }),
  )
  return page
}

async function dialogOpened(canvasElement: HTMLElement) {
  const dialog = await body(canvasElement).findByRole("dialog")
  await Promise.all(dialog.getAnimations().map((animation) => animation.finished))
  return within(dialog)
}

export const Default: Story = {
  decorators: [projectAdminDecorator],
}

/** The retention tab of a workspace that keeps its conversations: nothing is said of the limits. */
export const Retention: Story = {
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openRetentionTab(canvasElement)
    await expect(
      page.getByRole("radio", { name: new RegExp(i18n.t("projectAdmin:retention.keep")) }),
    ).toBeChecked()
    await expect(
      page.queryByText(i18n.t("projectAdmin:retention.limitsTitle")),
    ).not.toBeInTheDocument()
  },
}

/** Counters only picked, before saving: what changes, and an erasure that nobody ticked. */
export const RetentionCountersOnly: Story = {
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openRetentionTab(canvasElement)
    await userEvent.click(
      page.getByRole("radio", { name: new RegExp(i18n.t("projectAdmin:retention.countersOnly")) }),
    )
    await expect(page.getByText(i18n.t("projectAdmin:retention.limitsTitle"))).toBeVisible()
    await expect(
      page.getByRole("checkbox", { name: i18n.t("projectAdmin:retention.eraseKept") }),
    ).not.toBeChecked()
  },
}

/** Erasing the conversations kept so far asks once more before it saves. */
export const RetentionEraseKept: Story = {
  decorators: [projectAdminDecorator],
  play: async (context) => {
    await RetentionCountersOnly.play?.(context)
    const page = body(context.canvasElement)
    await userEvent.click(
      page.getByRole("checkbox", { name: i18n.t("projectAdmin:retention.eraseKept") }),
    )
    // The other tabs stay mounted, hidden from the roles: one Save button is left.
    await userEvent.click(page.getByRole("button", { name: i18n.t("actions:save") }))
    const dialog = await dialogOpened(context.canvasElement)
    await expect(dialog.getByText(i18n.t("projectAdmin:retention.eraseConfirmTitle"))).toBeVisible()
  },
}

/**
 * The categories tab: each category with its description, or "No description". "Billing question"
 * shows its revision: its name or description changed twice.
 */
export const WithCategories: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await expect(await page.findByText("Invoice lookup")).toBeVisible()
    await expect(
      page.getByText(i18n.t("projectAdmin:agentSessionCategories.revisionBadge", { revision: 3 })),
    ).toBeVisible()
  },
}

/** A person who cannot read the history: "Billing question" shows its revision, with no button. */
export const WithCategoriesWithoutHistory: Story = {
  args: { withAgentSessionCategories: true, canReadCategoryRevisions: false },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await expect(await page.findByText("Billing question")).toBeVisible()
    await expect(
      page.queryByRole("button", {
        name: i18n.t("projectAdmin:agentSessionCategories.showHistory", {
          name: "Billing question",
        }),
      }),
    ).not.toBeInTheDocument()
  },
}

/** Categories created before descriptions existed: a name only. */
export const WithCategoriesWithoutDescriptions: Story = {
  args: { withAgentSessionCategories: true, withCategoryDescriptions: false },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    await openCategoriesTab(canvasElement)
  },
}

export const WithoutCategories: Story = {
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    await openCategoriesTab(canvasElement)
  },
}

/** The add dialog, with a name and a description typed in. */
export const AddCategory: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await userEvent.click(
      page.getByRole("button", { name: i18n.t("projectAdmin:agentSessionCategories.addCategory") }),
    )
    const dialog = await dialogOpened(canvasElement)
    await userEvent.type(
      dialog.getByLabelText(i18n.t("projectAdmin:agentSessionCategories.nameLabel")),
      "Refund request",
    )
    await userEvent.type(
      dialog.getByLabelText(i18n.t("projectAdmin:agentSessionCategories.descriptionLabel")),
      "The user asks for money back on a payment already made.",
    )
  },
}

/** Adding without a name says why, rather than disabling the button. */
export const AddCategoryWithoutName: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await userEvent.click(
      page.getByRole("button", { name: i18n.t("projectAdmin:agentSessionCategories.addCategory") }),
    )
    const dialog = await dialogOpened(canvasElement)
    await userEvent.click(dialog.getByRole("button", { name: i18n.t("actions:add") }))
    await expect(
      await dialog.findByText(i18n.t("projectAdmin:agentSessionCategories.nameRequired")),
    ).toBeVisible()
  },
}

/** The dialog that changes the name and the description of a category no conversation has yet. */
export const EditCategory: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await userEvent.click(
      page.getByRole("button", {
        name: i18n.t("projectAdmin:agentSessionCategories.editCategory", {
          name: "Invoice lookup",
        }),
      }),
    )
    const dialog = await dialogOpened(canvasElement)
    await expect(
      dialog.getByLabelText(i18n.t("projectAdmin:agentSessionCategories.nameLabel")),
    ).toHaveValue("Invoice lookup")
    await expect(
      dialog.getByText(i18n.t("projectAdmin:agentSessionCategories.renameHelp")),
    ).toBeVisible()
    await expect(
      dialog.getByLabelText(i18n.t("projectAdmin:agentSessionCategories.descriptionLabel")),
    ).toHaveValue(
      "The user wants a copy of an invoice or its status. No question about the amount itself.",
    )
  },
}

/**
 * A category that conversations already have stays editable. The dialog says that they keep it
 * and that the change applies to the next messages.
 */
export const EditUsedCategory: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await userEvent.click(
      page.getByRole("button", {
        name: i18n.t("projectAdmin:agentSessionCategories.editCategory", {
          name: "Billing question",
        }),
      }),
    )
    const dialog = await dialogOpened(canvasElement)
    await expect(
      dialog.getByText(i18n.t("projectAdmin:agentSessionCategories.changeAppliesToNext")),
    ).toBeVisible()
  },
}

/**
 * The versions of "Billing question": its three revisions on the left, and what the newest one
 * changed in the name and in the description on the right.
 */
export const CategoryHistory: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async ({ canvasElement }) => {
    const page = await openCategoriesTab(canvasElement)
    await userEvent.click(
      page.getByRole("button", {
        name: i18n.t("projectAdmin:agentSessionCategories.showHistory", {
          name: "Billing question",
        }),
      }),
    )
    const sheet = await dialogOpened(canvasElement)
    await expect(
      sheet.getByText(
        i18n.t("projectAdmin:agentSessionCategories.history.comparing", { before: 2, after: 3 }),
      ),
    ).toBeVisible()
    await expect(sheet.getByText(/Sam Rivera/)).toBeVisible()
  },
}

/** The first revision of a category: what it started with. */
export const CategoryHistoryFirstRevision: Story = {
  args: { withAgentSessionCategories: true },
  decorators: [projectAdminDecorator],
  play: async (context) => {
    await CategoryHistory.play?.(context)
    const sheet = await dialogOpened(context.canvasElement)
    await userEvent.click(
      sheet.getByRole("button", {
        name: new RegExp(
          i18n.t("projectAdmin:agentSessionCategories.history.revisionLabel", { revision: 1 }),
        ),
      }),
    )
    await expect(
      sheet.getByText(i18n.t("projectAdmin:agentSessionCategories.history.firstRevision")),
    ).toBeVisible()
  },
}
