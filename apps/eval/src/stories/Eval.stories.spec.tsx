import { tabTitles } from "@bayes-platform/app-ui/testing/side-panel"
import { useLingui } from "@lingui/react"
import { composeStories, composeStory, setProjectAnnotations } from "@storybook/react-vite"
import { useQueryClient } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { userEvent } from "storybook/test"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as campaignStories from "./Campaigns.stories"
import * as conversationEvaluationStories from "./ConversationEvaluations.stories"
import * as generalStories from "./Eval.stories"
import * as reviewerStories from "./Reviewer.stories"
import * as testerStories from "./Tester.stories"

setProjectAnnotations(previewAnnotations)

/** A component that needs what Storybook gives a story of one component: a locale and a cache. */
function LocaleAndCache() {
  const { i18n } = useLingui()
  const isRetrying = useQueryClient().getDefaultOptions().queries?.retry !== false
  return <p>{`Locale ${i18n.locale}, ${isRetrying ? "retrying" : "not retrying"}`}</p>
}

const {
  PageNotFound,
  ProjectsFailToLoad,
  Loading,
  SidebarPeek,
  NewReleaseOut,
  PageFailsAfterNewRelease,
  ...generalPages
} = composeStories(generalStories)
const {
  RemoveQuestion,
  LeaveWithUnsavedChanges,
  ChooseAgentVersion,
  ChooseFirstVersionInProduction,
  ...campaignPages
} = composeStories(campaignStories)
const {
  NewDataset,
  AddRecord,
  AddSeveralRecords,
  DuplicateDataset,
  NewSubset,
  DeleteSubset,
  AddRecordToSubset,
  MoveRecordsToSubset,
  SetRecordsStatus,
  RunEvaluation,
  PickJudgeInstructions,
  SavedJudgeInstructions,
  ChangedJudgeInstructions,
  RunJudgeInstructionsToSave,
  RunJudgeInstructionsSaved,
  NoSavedJudgeInstructions,
  SearchJudgeInstructionsNoMatch,
  RunJudgeNoInstructions,
  RunJudgeInstructionsSaveFails,
  EditRunDescription,
  RunDescriptionSaveFails,
  RunDescriptionReadOnly,
  ...conversationEvaluationPages
} = composeStories(conversationEvaluationStories)
// The reviewer and the tester both have a story named after their campaign.
const {
  ClosedCampaign: ReviewerClosedCampaign,
  SaveAsTestCase,
  ReviewTestCase,
  TestCaseDraftFails,
  TestCaseSaveFails,
  ...reviewerPages
} = composeStories(reviewerStories)
const {
  Campaign: TesterCampaign,
  GiveFeedback,
  FeedbackBesideForm,
  StartSessionWithDocumentTagFilter,
  ...testerPages
} = composeStories(testerStories)

/**
 * Shows what the run on screen used, « Agent and judge », the default tab of its page: the bar's
 * side panel button opens the panel on it, unless the window had room and it showed by itself.
 */
async function showRunSettings() {
  await screen.findByRole("heading", { name: /^Run of / })
  // The tab of the page before, such as the form that started the run, leaves a moment later.
  await waitFor(() =>
    expect(
      screen.queryByRole("complementary", { name: "Agent and judge" }) ??
        screen.queryByRole("button", { name: "Show the side panel" }),
    ).not.toBeNull(),
  )
  const button = screen.queryByRole("button", { name: "Show the side panel" })
  if (button) await userEvent.click(button)
  return screen.findByRole("complementary", { name: "Agent and judge" })
}

/** Opens the Judge tab of the run page on screen, through the side panel. */
async function openRunJudgeTab() {
  const panel = await showRunSettings()
  await userEvent.click(within(panel).getByRole("tab", { name: "Judge" }))
  return screen.getByRole("tabpanel", { name: "Judge" })
}

/** The stories of a page, from every folder of Storybook. */
const pageStories = {
  ...generalPages,
  ...campaignPages,
  ...conversationEvaluationPages,
  ...reviewerPages,
  ReviewerClosedCampaign,
  TesterCampaign,
  ...testerPages,
}

/** Each story of a page, and what it shows once that page loaded: every story is listed. */
const PAGES = {
  DatasetList: {
    Story: pageStories.DatasetList,
    loaded: () => screen.findByRole("link", { name: "Open Pricing questions" }),
  },
  NoDataset: {
    Story: pageStories.NoDataset,
    loaded: () => screen.findByText("No dataset yet"),
  },
  Dataset: {
    Story: pageStories.Dataset,
    loaded: () => screen.findByText("Do unused seats get refunded?"),
  },
  RecordsOfOneStatus: {
    Story: pageStories.RecordsOfOneStatus,
    loaded: () => screen.findByRole("button", { name: /^Status: Validated \(/ }),
  },
  NoRecordOfStatus: {
    Story: pageStories.NoRecordOfStatus,
    loaded: () => screen.findByText("No record has this status."),
  },
  ReadOnlyDataset: {
    Story: pageStories.ReadOnlyDataset,
    loaded: () => screen.findByText("Do unused seats get refunded?"),
  },
  DatasetWithSubsets: {
    Story: pageStories.DatasetWithSubsets,
    loaded: () => screen.findByRole("button", { name: "Subset: All records (12)" }),
  },
  DatasetSubset: {
    Story: pageStories.DatasetSubset,
    loaded: () => screen.findByRole("button", { name: "Subset: Billing (5)" }),
  },
  RecordsInNoSubset: {
    Story: pageStories.RecordsInNoSubset,
    loaded: () => screen.findByRole("button", { name: "Subset: Not in a subset (2)" }),
  },
  EmptySubset: {
    Story: pageStories.EmptySubset,
    loaded: () => screen.findByText("This subset has no record yet."),
  },
  RunEvaluationOnEmptySubset: {
    Story: pageStories.RunEvaluationOnEmptySubset,
    loaded: () => screen.findByText("No record in Refunds"),
  },
  RunEvaluationOnSubset: {
    Story: pageStories.RunEvaluationOnSubset,
    loaded: () => screen.findByText("All 5 records of Plans"),
  },
  DatasetRunsWithSubsets: {
    Story: pageStories.DatasetRunsWithSubsets,
    loaded: () => screen.findByRole("cell", { name: "Billing" }),
  },
  SubsetRun: {
    Story: pageStories.SubsetRun,
    loaded: () => screen.findByText(/Pricing questions › Billing/),
  },
  DatasetRuns: {
    Story: pageStories.DatasetRuns,
    // Its runs, each by its short id and how long ago it started.
    loaded: async () => {
      await screen.findByText("4 runs")
      await screen.findByRole("columnheader", { name: "ID" })
      return screen.findByText("1 minute ago")
    },
  },
  CompareRuns: {
    Story: pageStories.CompareRuns,
    loaded: () => screen.findByRole("heading", { name: "Record by record" }),
  },
  RunSeries: {
    Story: pageStories.RunSeries,
    loaded: async () => {
      await screen.findByText("Checks the answers after the pricing change")
      return screen.findByText("Stable records: 1 of 2")
    },
  },
  RunSeriesRecord: {
    Story: pageStories.RunSeriesRecord,
    loaded: async () => {
      const sheet = await screen.findByRole("dialog", { name: "Record" })
      return within(sheet).findByText(/^Answer of run 3/)
    },
  },
  RunSeriesUnderWay: {
    Story: pageStories.RunSeriesUnderWay,
    loaded: () => screen.findByText("Not enough completed runs to measure stability"),
  },
  RunOfSeries: {
    Story: pageStories.RunOfSeries,
    loaded: () => screen.findByRole("link", { name: "delete the series" }),
  },
  WeeklySchedules: {
    Story: pageStories.WeeklySchedules,
    loaded: () => screen.findByText("Skipped because production is unchanged"),
  },
  ScheduleListError: {
    Story: pageStories.ScheduleListError,
    loaded: () => screen.findByText("Could not load schedules."),
  },
  ScheduleEvaluation: {
    Story: pageStories.ScheduleEvaluation,
    loaded: () => screen.findByRole("combobox", { name: "When to run" }),
  },
  RunEvaluationWithRepetitions: {
    Story: pageStories.RunEvaluationWithRepetitions,
    loaded: () => screen.findByRole("spinbutton", { name: "Repetitions" }),
  },
  DatasetRunsWithSeries: {
    Story: pageStories.DatasetRunsWithSeries,
    loaded: () => screen.findByRole("link", { name: "Run 1 of 3 of its series" }),
  },
  RunSeriesRecordsFailToLoad: {
    Story: pageStories.RunSeriesRecordsFailToLoad,
    loaded: async () => {
      await screen.findByText("The records could not load.")
      return screen.findByRole("button", { name: "Try again" })
    },
  },
  RunSeriesRecordFailsToLoad: {
    Story: pageStories.RunSeriesRecordFailsToLoad,
    loaded: async () => {
      const sheet = await screen.findByRole("dialog", { name: "Record" })
      return within(sheet).findByText("This record could not load.")
    },
  },
  FailedRunSeries: {
    Story: pageStories.FailedRunSeries,
    loaded: async () => {
      await screen.findByRole("heading", { name: "Series of 3 runs" })
      // The series and its last run both failed.
      expect((await screen.findAllByText("Failed")).length).toBeGreaterThanOrEqual(2)
      return screen.getByText("2 of 3 runs completed")
    },
  },
  CancelledRunSeries: {
    Story: pageStories.CancelledRunSeries,
    loaded: async () => {
      await screen.findByRole("heading", { name: "Series of 3 runs" })
      // The series and its last run were both cancelled, and nothing is left to cancel.
      expect((await screen.findAllByText("Cancelled")).length).toBeGreaterThanOrEqual(2)
      expect(screen.queryByRole("button", { name: "Cancel the series" })).not.toBeInTheDocument()
      return screen.getByText("2 of 3 runs completed")
    },
  },
  CompletedRun: {
    Story: pageStories.CompletedRun,
    // Its figures, and how long it took.
    loaded: async () => {
      await screen.findByText("Took 2 min 5 sec")
      return screen.findByText("11 / 12")
    },
  },
  RunUnderWay: {
    Story: pageStories.RunUnderWay,
    loaded: () => screen.findByRole("button", { name: "Cancel the run" }),
  },
  FailedRun: {
    Story: pageStories.FailedRun,
    loaded: () => screen.findByText("This run failed before it asked a record."),
  },
  CancelledRun: {
    Story: pageStories.CancelledRun,
    // The records the run had not asked yet have their own filter.
    loaded: async () => {
      await screen.findByText("Cancelled", { selector: "[data-slot=badge]" })
      return screen.findByRole("button", { name: "Not asked (3)" })
    },
  },
  RunEvaluationWithNoJudge: {
    Story: pageStories.RunEvaluationWithNoJudge,
    // The form says why it cannot start a run.
    loaded: async () => {
      await screen.findByText(/No model of this workspace can judge an evaluation/)
      return screen.findByRole("button", { name: "Run" })
    },
  },
  EmptyDataset: {
    Story: pageStories.EmptyDataset,
    loaded: () => screen.findByText("This dataset has no record yet."),
  },
  Home: {
    Story: pageStories.Home,
    loaded: () => screen.findByRole("heading", { name: "Helpful Assistant" }),
  },
  EveryAccess: {
    Story: pageStories.EveryAccess,
    loaded: () => screen.findByRole("button", { name: "Reviewer" }),
  },
  PendingInvitations: {
    Story: pageStories.PendingInvitations,
    loaded: () => screen.findByRole("button", { name: "2 pending invitations" }),
  },
  CampaignManagerOnly: {
    Story: pageStories.CampaignManagerOnly,
    loaded: () => screen.findByRole("heading", { name: "Campaigns" }),
  },
  SeveralProjects: {
    Story: pageStories.SeveralProjects,
    loaded: () => screen.findByRole("dialog", { name: "Switch agent" }),
  },
  AgentAmongSeveral: {
    Story: pageStories.AgentAmongSeveral,
    loaded: () => screen.findByRole("button", { name: /Switch agent/ }),
  },
  ManyAgents: {
    Story: pageStories.ManyAgents,
    loaded: () => screen.findByRole("dialog", { name: "Switch agent" }),
  },
  RecentAgents: {
    Story: pageStories.RecentAgents,
    loaded: async () => {
      const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
      // The list opens on the agents opened last, the one on screen first.
      await within(dialog).findByRole("tab", { name: "Recent", selected: true })
      return within(dialog).findByRole("option", { name: /Writing Helper.*Current/ })
    },
  },
  RecentAgentsOfOneProject: {
    Story: pageStories.RecentAgentsOfOneProject,
    // No tab: Recent heads the list, the agent on screen first.
    loaded: async () => {
      const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
      expect(within(dialog).queryAllByRole("tab")).toEqual([])
      const recent = await within(dialog).findByRole("group", { name: "Recent" })
      return within(recent).findByRole("option", { name: /Helpful Assistant.*Current/ })
    },
  },
  TenProjects: {
    Story: pageStories.TenProjects,
    // Ten tabs of projects, then the tab of the campaigns' agents.
    loaded: async () => {
      const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
      expect(within(dialog).getAllByRole("tab")).toHaveLength(11)
      return within(dialog).findByRole("tab", { name: /^Your campaigns/ })
    },
  },
  NoAgent: {
    Story: pageStories.NoAgent,
    loaded: () => screen.findByText("Your workspaces have no agent yet"),
  },
  NoEvaluationAccess: {
    Story: pageStories.NoEvaluationAccess,
    loaded: () => screen.findByText("You have no access to Evaluation yet"),
  },
  NoEvaluationAccessWithInvitations: {
    Story: generalPages.NoEvaluationAccessWithInvitations,
    loaded: () => screen.findByText("2 pending invitations"),
  },
  CampaignList: {
    Story: pageStories.CampaignList,
    loaded: () => screen.findByRole("heading", { name: "Campaigns" }),
  },
  NoCampaign: {
    Story: pageStories.NoCampaign,
    loaded: () => screen.findByText("No review campaign yet"),
  },
  NewCampaign: {
    Story: pageStories.NewCampaign,
    loaded: () => screen.findByRole("button", { name: "Choose a version" }),
  },
  DraftCampaign: {
    Story: pageStories.DraftCampaign,
    loaded: () => screen.findByRole("textbox", { name: "Name" }),
  },
  SetupSessionQuestions: {
    Story: pageStories.SetupSessionQuestions,
    loaded: () => screen.findByRole("heading", { name: "After each session" }),
  },
  SetupFinalQuestions: {
    Story: pageStories.SetupFinalQuestions,
    loaded: () => screen.findByRole("heading", { name: "Final survey" }),
  },
  SetupReviewerQuestions: {
    Story: pageStories.SetupReviewerQuestions,
    loaded: () => screen.findByRole("heading", { name: "Session review" }),
  },
  SetupActivate: {
    Story: pageStories.SetupActivate,
    loaded: () => screen.findByRole("button", { name: "Activate the campaign" }),
  },
  SetupInvite: {
    Story: pageStories.SetupInvite,
    loaded: () => screen.findByRole("heading", { name: "Invite participants" }),
  },
  CampaignPreview: {
    Story: pageStories.CampaignPreview,
    loaded: () => screen.findByRole("complementary", { name: "Preview" }),
  },
  ActiveCampaign: {
    Story: pageStories.ActiveCampaign,
    loaded: () => screen.findByRole("heading", { name: "Pending invitations" }),
  },
  ActiveCampaignOnPhone: {
    Story: pageStories.ActiveCampaignOnPhone,
    loaded: () => screen.findByRole("heading", { name: "Pending invitations" }),
  },
  LockedSetup: {
    Story: pageStories.LockedSetup,
    loaded: () => screen.findByRole("tab", { name: "Session review" }),
  },
  ClosedCampaignOnArchivedVersion: {
    Story: pageStories.ClosedCampaignOnArchivedVersion,
    loaded: () => screen.findByText("An archived version"),
  },
  ClosedCampaignSetup: {
    Story: pageStories.ClosedCampaignSetup,
    loaded: () => screen.findByText("Version 2"),
  },
  ClosedCampaign: {
    Story: pageStories.ClosedCampaign,
    loaded: () => screen.findByText("Final surveys"),
  },
  CampaignReport: {
    Story: pageStories.CampaignReport,
    loaded: () => screen.findByText("Mean reviewer rating"),
  },
  Sessions: {
    Story: pageStories.Sessions,
    loaded: () => screen.findByRole("heading", { name: "Sessions to review" }),
  },
  BlindSession: {
    Story: pageStories.BlindSession,
    loaded: () => screen.findByRole("heading", { name: "Session facts" }),
  },
  ReviewedSession: {
    Story: pageStories.ReviewedSession,
    loaded: () => screen.findByRole("heading", { name: "Other reviewers" }),
  },
  ReviewerClosedCampaign: {
    Story: pageStories.ReviewerClosedCampaign,
    loaded: () => screen.findByRole("heading", { name: "Your review" }),
  },
  Report: {
    Story: pageStories.Report,
    loaded: () => screen.findByText("Mean reviewer rating"),
  },
  TesterCampaign: {
    Story: pageStories.TesterCampaign,
    loaded: () => screen.findByRole("button", { name: "Start a session" }),
  },
  SeveralAgents: {
    Story: pageStories.SeveralAgents,
    loaded: () => screen.findByRole("button", { name: /^Switch agent/ }),
  },
  ClosedTesterCampaign: {
    Story: pageStories.ClosedTesterCampaign,
    loaded: () =>
      screen.findByText(
        "The campaign is closed: you can no longer start sessions or give feedback.",
      ),
  },
  ClosedTesterCampaignNoSession: {
    Story: pageStories.ClosedTesterCampaignNoSession,
    loaded: () => screen.findByText("You started no session in this campaign."),
  },
  NoSession: {
    Story: pageStories.NoSession,
    loaded: () => screen.findByText(/You have not started a session yet/),
  },
  Session: {
    Story: pageStories.Session,
    loaded: () => screen.findByText(/For a team of five/),
  },
  RatedSession: {
    Story: pageStories.RatedSession,
    loaded: () => screen.findByText(/You can change plan at any time/),
  },
  FinalSurvey: {
    Story: pageStories.FinalSurvey,
    loaded: () => screen.findByRole("button", { name: "Submit survey" }),
  },
} satisfies Record<keyof typeof pageStories, unknown>

/** The pages the app shows when something went wrong. */
const ERROR_PAGES = [
  "This page could not load",
  "Page not found",
  "A new version of the app is available",
]

const expectNoErrorPage = () => {
  for (const title of ERROR_PAGES) expect(screen.queryByText(title)).not.toBeInTheDocument()
}

describe("the stories of the app", () => {
  it.each(Object.entries(PAGES))("%s opens its page", async (_name, { Story, loaded }) => {
    await Story.load()
    render(<Story />)

    expect(await loaded()).toBeInTheDocument()
    expectNoErrorPage()
  })

  it("NewDataset asks the name of the dataset", async () => {
    await NewDataset.load()
    render(<NewDataset />)

    const dialog = await screen.findByRole("dialog", { name: "New dataset" })
    expect(within(dialog).getByRole("textbox", { name: "Name" })).toBeInTheDocument()
  })

  it("RunEvaluation picks the version in production and the default judge, then opens the run", async () => {
    await RunEvaluation.load()
    render(<RunEvaluation />)

    expect(
      await screen.findByRole("complementary", { name: "Run an evaluation" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Agent version" })).toHaveTextContent("Spring release")
    expect(screen.getByRole("combobox", { name: "Judge model" })).toHaveValue("model-large")
    expect(screen.getByRole("radio", { name: "All 12 records of the dataset" })).toBeChecked()

    // Run creates the run, starts it and opens its page, which follows it.
    await userEvent.click(screen.getByRole("button", { name: "Run" }))
    expect(await screen.findByRole("button", { name: "Cancel the run" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: /^Run of / })).toBeInTheDocument()
  })

  it("RunEvaluation starts a run with its description, which the run's page shows", async () => {
    await RunEvaluation.load()
    render(<RunEvaluation />)

    await userEvent.type(
      await screen.findByRole("textbox", { name: "Description (optional)" }),
      "Checks the shorter greeting",
    )
    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    expect(await screen.findByRole("button", { name: "Cancel the run" })).toBeInTheDocument()
    expect(screen.getByText("Checks the shorter greeting")).toBeInTheDocument()
  })

  it("EditRunDescription fills the field with the run's description", async () => {
    await EditRunDescription.load()
    const { container } = render(<EditRunDescription />)
    await act(() => EditRunDescription.play?.({ canvasElement: container }))

    expect(await screen.findByRole("textbox", { name: "Description (optional)" })).toHaveValue(
      "Checks the answers on the yearly plans after the new pricing page.",
    )
  })

  it("RunDescriptionSaveFails asks to try again, and keeps the field open", async () => {
    await RunDescriptionSaveFails.load()
    const { container } = render(<RunDescriptionSaveFails />)
    await act(() => RunDescriptionSaveFails.play?.({ canvasElement: container }))

    expect(
      await screen.findByText("The description could not be saved. Try again."),
    ).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Description (optional)" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  })

  it("RunDescriptionReadOnly shows the description, with nothing to edit it", async () => {
    await RunDescriptionReadOnly.load()
    render(<RunDescriptionReadOnly />)

    expect(
      await screen.findByText("Checks the answers on the yearly plans after the new pricing page."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit the description" })).toBeNull()
  })

  it("CompletedRun lists the runs of its dataset in the sidebar, under the dataset", async () => {
    const { CompletedRun } = pageStories
    await CompletedRun.load()
    render(<CompletedRun />)

    const dataset = (await screen.findByRole("link", { name: "Pricing questions" })).closest("li")
    if (!dataset) throw new Error("The sidebar has no entry for the dataset")
    // The runs stand under the name of where they are: under way, over, failed.
    for (const status of ["Running", "Completed", "Failed"]) {
      expect(await within(dataset).findByText(status)).toBeInTheDocument()
    }
    const runs = within(dataset)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.includes("/runs/"))
    expect(runs).toHaveLength(4)
    // The run whose page shows is the marked one, not its dataset.
    expect(runs.filter((run) => run.getAttribute("aria-current") === "page")).toHaveLength(1)
    expect(screen.getByRole("link", { name: "Pricing questions" })).not.toHaveAttribute(
      "aria-current",
    )
  })

  it("DatasetRuns compares the runs a person checks, score by score", async () => {
    const { DatasetRuns } = pageStories
    await DatasetRuns.load()
    render(<DatasetRuns />)

    await userEvent.click(await screen.findByRole("tab", { name: "Completed (2)" }))
    expect(screen.getByRole("button", { name: "Compare runs" })).toBeDisabled()
    const boxes = await screen.findAllByRole("checkbox", { name: /^Compare the run of/ })
    for (const box of boxes) await userEvent.click(box)

    await userEvent.click(await screen.findByRole("link", { name: "Compare 2 runs" }))
    expect(await screen.findByRole("heading", { name: "Compare runs" })).toBeInTheDocument()
    // One run gave its judge instructions: the figures say so, and name each judge's model.
    expect(screen.getByRole("cell", { name: "Instructions for the judge" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Judge model" })).toBeInTheDocument()
    // A run's version opens the history of the agent's versions, to see what changed.
    await userEvent.click(screen.getByRole("button", { name: "Compare version 2 with the others" }))
    const sheet = await screen.findByRole("dialog", { name: "Versions of Helpful Assistant" })
    expect(within(sheet).getByText("The run used this version")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    // The record one run failed on has a score in the other run only.
    const row = (await screen.findByText("Do unused seats get refunded?")).closest("tr")
    if (!row) throw new Error("The comparison has no row for the record")
    expect(within(row).getByText("4 / 5")).toBeInTheDocument()
  })

  it("TesterCampaign opens a session to chat while its feedback is due, and to view it after", async () => {
    await TesterCampaign.load()
    render(<TesterCampaign />)

    const chats = await screen.findAllByRole("link", { name: /^Chat in the session of/ })
    const views = screen.getAllByRole("link", { name: /^View the session of/ })
    expect(chats[0]).toHaveTextContent("Chat")
    expect(views[0]).toHaveTextContent("View")
    // Only a session whose feedback is due offers to give it.
    expect(
      screen.getAllByRole("button", { name: /^Give feedback on the session of/ }),
    ).toHaveLength(chats.length)
  })

  it("SaveAsTestCase opens the dialog of the first reply", async () => {
    await SaveAsTestCase.load()
    const { container } = render(<SaveAsTestCase />)
    await act(() => SaveAsTestCase.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Save as test case" })
    expect(
      within(dialog).getByText("Is this the answer the agent should give?"),
    ).toBeInTheDocument()
    expectNoErrorPage()
  })

  it.each([
    { name: "ReviewTestCase", Story: ReviewTestCase, text: "Expected answer" },
    {
      name: "TestCaseDraftFails",
      Story: TestCaseDraftFails,
      text: "The test case could not be drafted",
    },
    {
      name: "TestCaseSaveFails",
      Story: TestCaseSaveFails,
      text: "The test case could not be saved. Try again.",
    },
  ])("$name shows its state in the dialog", async ({ Story, text }) => {
    await Story.load()
    const { container } = render(<Story />)
    await act(() => Story.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Save as test case" })
    expect(await within(dialog).findByText(text)).toBeInTheDocument()
    expectNoErrorPage()
  })

  it("StartSessionWithDocumentTagFilter asks which part of the knowledge base a session searches", async () => {
    await StartSessionWithDocumentTagFilter.load()
    const { container } = render(<StartSessionWithDocumentTagFilter />)
    await act(() => StartSessionWithDocumentTagFilter.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Start a session" })
    expect(within(dialog).getByRole("button", { name: /^Knowledge base/ })).toBeInTheDocument()
    expectNoErrorPage()
  })

  it("GiveFeedback opens the tester's feedback in a tab of the side panel", async () => {
    await GiveFeedback.load()
    const { container } = render(<GiveFeedback />)
    await act(() => GiveFeedback.play?.({ canvasElement: container }))

    expect(
      await screen.findByRole("complementary", { name: "How was this session?" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "How was this session?" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    // The conversation stays in view beside it.
    expect(screen.getByText(/For a team of five/)).toBeInTheDocument()
  })

  it("FeedbackBesideForm keeps the feedback written in part behind the form, both tabs", async () => {
    await FeedbackBesideForm.load()
    const { container } = render(<FeedbackBesideForm />)
    await act(() => FeedbackBesideForm.play?.({ canvasElement: container }))

    expect(await screen.findByRole("tab", { name: "Form in progress" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(tabTitles()).toEqual(["How was this session?", "Form in progress"])

    // The feedback's tab shows it as the tester left it.
    await userEvent.click(screen.getByRole("tab", { name: "How was this session?" }))
    const feedback = await screen.findByRole("complementary", { name: "How was this session?" })
    expect(within(feedback).getByRole("textbox", { name: "Comment" })).toHaveValue(
      "Clear answers, a bit long.",
    )
  })

  it("RunUnderWay asks before it cancels the run", async () => {
    const { RunUnderWay } = pageStories
    await RunUnderWay.load()
    render(<RunUnderWay />)

    await userEvent.click(await screen.findByRole("button", { name: "Cancel the run" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Cancel this run?" })
    expect(screen.getByText("Running", { selector: "[data-slot=badge]" })).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel the run" }))
    expect(
      await screen.findByText("Cancelled", { selector: "[data-slot=badge]" }),
    ).toBeInTheDocument()
  })

  it("DatasetRuns opens the history of the agent's versions from a run's version, only to read", async () => {
    const { DatasetRuns } = pageStories
    await DatasetRuns.load()
    render(<DatasetRuns />)

    await userEvent.click(
      await screen.findByRole("button", { name: "Compare version 2 with the others" }),
    )
    const sheet = await screen.findByRole("dialog", { name: "Versions of Helpful Assistant" })
    expect(within(sheet).getByText("The run used this version")).toBeInTheDocument()
    expect(
      within(sheet).queryByRole("button", { name: "Select this version" }),
    ).not.toBeInTheDocument()
  })

  it("CompletedRun shows the form the agent filled, and where each record stands", async () => {
    const { CompletedRun } = pageStories
    await CompletedRun.load()
    render(<CompletedRun />)

    expect(await screen.findByRole("columnheader", { name: "Filled form" })).toBeInTheDocument()
    expect(screen.getByText("No fields filled")).toBeInTheDocument()
    expect(screen.getByText(/"plan": "Pro"/)).toBeInTheDocument()
    // Each record says where it stands: eleven were graded, one failed.
    expect(screen.getByText("12 records")).toBeInTheDocument()
    expect(screen.getAllByText("Graded").length).toBeGreaterThan(10)
  })

  it("CompletedRun says what the run used, in two tabs of its side panel", async () => {
    const { CompletedRun } = pageStories
    await CompletedRun.load()
    render(<CompletedRun />)

    const panel = await showRunSettings()
    // The page offers one tab, its own: no button of its own in the page's bar.
    expect(screen.getAllByRole("tab", { name: "Agent and judge" })).toHaveLength(1)
    expect(screen.queryByRole("button", { name: "Agent and judge" })).not.toBeInTheDocument()
    expect(within(panel).getByText("Conversational agent")).toBeInTheDocument()
    // What the version set for its model, and which documents it searched.
    expect(within(panel).getByText("High")).toBeInTheDocument()
    expect(within(panel).getByText("0.2")).toBeInTheDocument()
    expect(within(panel).getByText("The documents of its tags")).toBeInTheDocument()
    expect(within(panel).getByRole("link", { name: /Open in Studio/ })).toBeInTheDocument()
    expect(
      within(panel).getByRole("button", { name: "Compare version 3 with the others" }),
    ).toBeInTheDocument()

    await userEvent.click(within(panel).getByRole("tab", { name: "Judge" }))
    expect(
      await within(panel).findByText(
        "Accept an answer that names the right plan, whatever its wording.",
      ),
    ).toBeInTheDocument()
  })

  it("CompletedRun narrows its results to the errors, then to the low scores", async () => {
    const { CompletedRun } = pageStories
    await CompletedRun.load()
    render(<CompletedRun />)

    const filters = await screen.findByRole("group", { name: "Filter the results" })
    // A run that is over has no record waiting: it offers no filter for them.
    expect(within(filters).queryByRole("button", { name: /^Waiting/ })).not.toBeInTheDocument()
    const rows = () => screen.getAllByRole("row").length - 1

    expect(rows()).toBe(12)
    await userEvent.click(within(filters).getByRole("button", { name: "Errors (1)" }))
    expect(rows()).toBe(1)
    expect(screen.getByText("The model did not answer in time.")).toBeInTheDocument()

    await userEvent.click(within(filters).getByRole("button", { name: "Low scores (1)" }))
    expect(rows()).toBe(1)
    expect(screen.getByText("0 / 5")).toBeInTheDocument()

    await userEvent.click(within(filters).getByRole("button", { name: "All (12)" }))
    expect(rows()).toBe(12)
  })

  it("CompletedRun opens a result whole in a sheet, from its row", async () => {
    const { CompletedRun } = pageStories
    await CompletedRun.load()
    render(<CompletedRun />)

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Open the result of: Do you offer a discount for a yearly payment?",
      }),
    )
    const sheet = await screen.findByRole("dialog", { name: "Result" })
    expect(within(sheet).getByText("Do you offer a discount for a yearly payment?")).toBeVisible()
    expect(within(sheet).getByText("3 / 5")).toBeInTheDocument()
    expect(within(sheet).getByRole("heading", { name: "Agent's answer" })).toBeInTheDocument()
  })

  it("PickJudgeInstructions lists the saved instructions, newest first, with who saved them", async () => {
    await PickJudgeInstructions.load()
    const { container } = render(<PickJudgeInstructions />)
    await act(() => PickJudgeInstructions.play?.({ canvasElement: container }))

    const options = within(await screen.findByRole("listbox")).getAllByRole("option")
    expect(options.map((option) => option.textContent)).toEqual([
      "New instructions",
      expect.stringMatching(/^Penalize an answer.*Saved by Sam Rivera, 2 days ago$/s),
      expect.stringMatching(/^Only grade the facts.*Saved by Alex Example, 5 days ago$/s),
      expect.stringMatching(/^An answer that sends.*Saved 1 month ago$/s),
    ])
  })

  it("SavedJudgeInstructions fills the field with the saved text, under who saved it", async () => {
    await SavedJudgeInstructions.load()
    const { container } = render(<SavedJudgeInstructions />)
    await act(() => SavedJudgeInstructions.play?.({ canvasElement: container }))

    expect(
      await screen.findByRole("textbox", { name: "Text of the instructions for the judge" }),
    ).toHaveValue(
      "Only grade the facts: ignore the tone, the length and the formatting of the answer.",
    )
    expect(screen.getByRole("complementary", { name: "Run an evaluation" })).toHaveTextContent(
      "Saved by Alex Example, 5 days ago",
    )

    // The run points at the saved instructions: its Judge tab names who saved them.
    await userEvent.click(screen.getByRole("button", { name: "Run" }))
    const judge = await openRunJudgeTab()
    expect(judge).toHaveTextContent("Saved by Alex Example, 5 days ago")
    expect(within(judge).queryByRole("button", { name: "Save these instructions" })).toBeNull()
  })

  it("ChangedJudgeInstructions says the run saves new instructions, and undoes the changes", async () => {
    await ChangedJudgeInstructions.load()
    const { container } = render(<ChangedJudgeInstructions />)
    await act(() => ChangedJudgeInstructions.play?.({ canvasElement: container }))

    expect(
      await screen.findByText(
        "You changed saved instructions: the run saves them as new instructions.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Undo the changes" }))
    const text = screen.getByRole("textbox", { name: "Text of the instructions for the judge" })
    expect(text).toHaveValue(
      "Only grade the facts: ignore the tone, the length and the formatting of the answer.",
    )

    // An empty text gives the judge nothing, and saves nothing.
    fireEvent.change(text, { target: { value: " " } })
    expect(screen.getByText("The run gives the judge no instructions.")).toBeInTheDocument()
  })

  it("ChangedJudgeInstructions starts a run that saves the new text, by the person", async () => {
    await ChangedJudgeInstructions.load()
    const { container } = render(<ChangedJudgeInstructions />)
    await act(() => ChangedJudgeInstructions.play?.({ canvasElement: container }))

    await userEvent.click(await screen.findByRole("button", { name: "Run" }))
    const judge = await openRunJudgeTab()
    expect(judge).toHaveTextContent("Accept a rounded price.")
    expect(judge).toHaveTextContent(/Saved by Alex Example, /)
    expect(judge).not.toHaveTextContent("5 days ago")
  })

  it("NoSavedJudgeInstructions offers new instructions only", async () => {
    await NoSavedJudgeInstructions.load()
    const { container } = render(<NoSavedJudgeInstructions />)
    await act(() => NoSavedJudgeInstructions.play?.({ canvasElement: container }))

    const list = await screen.findByRole("listbox")
    expect(
      within(list)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["New instructions"])
    expect(within(list).queryByText("Saved instructions")).toBeNull()
  })

  it("SearchJudgeInstructionsNoMatch searches the texts and the authors, never the ids", async () => {
    await SearchJudgeInstructionsNoMatch.load()
    const { container } = render(<SearchJudgeInstructionsNoMatch />)
    await act(() => SearchJudgeInstructionsNoMatch.play?.({ canvasElement: container }))

    expect(await screen.findByText("No saved instructions hold this text.")).toBeInTheDocument()
    const search = screen.getByPlaceholderText("Search the saved instructions")
    // Every id holds a digit: a search on the ids would find every saved instruction.
    fireEvent.change(search, { target: { value: "7" } })
    expect(await screen.findByText("No saved instructions hold this text.")).toBeInTheDocument()
    fireEvent.change(search, { target: { value: "sam" } })
    const options = within(await screen.findByRole("listbox")).getAllByRole("option")
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringMatching(/^Penalize an answer.*Saved by Sam Rivera, 2 days ago$/s),
    ])
  })

  it("RunJudgeInstructionsToSave saves the run's instructions, then names who saved them", async () => {
    await RunJudgeInstructionsToSave.load()
    const { container } = render(<RunJudgeInstructionsToSave />)
    await act(() => RunJudgeInstructionsToSave.play?.({ canvasElement: container }))

    await userEvent.click(await screen.findByRole("button", { name: "Save these instructions" }))
    const judge = screen.getByRole("tabpanel", { name: "Judge" })
    await waitFor(() => expect(judge).toHaveTextContent(/Saved by Alex Example, /))
    expect(
      screen.queryByRole("button", { name: "Save these instructions" }),
    ).not.toBeInTheDocument()
  })

  it("RunJudgeNoInstructions says the judge got none, with nothing to save", async () => {
    await RunJudgeNoInstructions.load()
    const { container } = render(<RunJudgeNoInstructions />)
    await act(() => RunJudgeNoInstructions.play?.({ canvasElement: container }))

    const judge = await screen.findByRole("tabpanel", { name: "Judge" })
    expect(judge).toHaveTextContent("None")
    expect(within(judge).queryByRole("button", { name: "Save these instructions" })).toBeNull()
  })

  it("RunJudgeInstructionsSaveFails asks to try again, and keeps the button", async () => {
    await RunJudgeInstructionsSaveFails.load()
    const { container } = render(<RunJudgeInstructionsSaveFails />)
    await act(() => RunJudgeInstructionsSaveFails.play?.({ canvasElement: container }))

    expect(
      await screen.findByText("The instructions could not be saved. Try again."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save these instructions" })).toBeEnabled()
  })

  it("RunJudgeInstructionsSaved names who saved the run's instructions", async () => {
    await RunJudgeInstructionsSaved.load()
    const { container } = render(<RunJudgeInstructionsSaved />)
    await act(() => RunJudgeInstructionsSaved.play?.({ canvasElement: container }))

    expect(await screen.findByRole("tabpanel", { name: "Judge" })).toHaveTextContent(
      "Saved by Sam Rivera, 1 day ago",
    )
  })

  it("AddRecord asks a record's input and expected output", async () => {
    await AddRecord.load()
    const { container } = render(<AddRecord />)
    await act(() => AddRecord.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Add a record" })
    expect(within(dialog).getByRole("textbox", { name: "Input" })).toBeInTheDocument()
    expect(within(dialog).getByRole("textbox", { name: "Expected output" })).toBeInTheDocument()
  })

  it("AddSeveralRecords names the line that makes no record", async () => {
    await AddSeveralRecords.load()
    const { container } = render(<AddSeveralRecords />)
    await act(() => AddSeveralRecords.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Bulk add records" })
    expect(
      await within(dialog).findByText("Line 2 has no input or no expected output."),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Add 1 record" })).toBeDisabled()
  })

  it("DuplicateDataset names the copy after its dataset, ready to send", async () => {
    await DuplicateDataset.load()
    const { container } = render(<DuplicateDataset />)
    await act(() => DuplicateDataset.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Duplicate Pricing questions" })
    expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveValue(
      "Copy of Pricing questions",
    )
    expect(within(dialog).getByRole("button", { name: "Duplicate" })).toBeEnabled()
  })

  it("NewSubset asks the name of the subset", async () => {
    await NewSubset.load()
    const { container } = render(<NewSubset />)
    await act(() => NewSubset.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "New subset" })
    expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveValue("")
  })

  it("AddRecordToSubset adds the record to the subset that shows by default", async () => {
    await AddRecordToSubset.load()
    const { container } = render(<AddRecordToSubset />)
    await act(() => AddRecordToSubset.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Add a record" })
    const subset = within(dialog).getByRole("combobox", { name: "Subset" })
    expect(within(subset).getByRole("option", { selected: true })).toHaveTextContent("Billing")
  })

  it("DeleteSubset asks what becomes of the records of the subset", async () => {
    await DeleteSubset.load()
    const { container } = render(<DeleteSubset />)
    await act(() => DeleteSubset.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("alertdialog", { name: "Delete the subset Billing?" })
    expect(within(dialog).getByText("What becomes of its 5 records?")).toBeInTheDocument()
    expect(within(dialog).getAllByRole("radio")).toHaveLength(3)
  })

  it("MoveRecordsToSubset offers the subsets to move the records picked to", async () => {
    await MoveRecordsToSubset.load()
    const { container } = render(<MoveRecordsToSubset />)
    await act(() => MoveRecordsToSubset.play?.({ canvasElement: container }))

    expect(await screen.findByText("3 records selected")).toBeInTheDocument()
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Plans (5)",
      "Billing (5)",
      "Refunds (0)",
      "New subset",
    ])
  })

  it("SetRecordsStatus offers the statuses the records picked can get", async () => {
    await SetRecordsStatus.load()
    const { container } = render(<SetRecordsStatus />)
    await act(() => SetRecordsStatus.play?.({ canvasElement: container }))

    expect(await screen.findByText("2 records selected")).toBeInTheDocument()
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Draft",
      "Needs changes",
      "Validated",
    ])
  })

  it("PageNotFound says so", async () => {
    await PageNotFound.load()
    render(<PageNotFound />)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("ProjectsFailToLoad shows its error at once, with a retry", async () => {
    await ProjectsFailToLoad.load()
    render(<ProjectsFailToLoad />)

    expect(await screen.findByText("This page could not load")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("NewReleaseOut shows a banner whose button reloads the page", async () => {
    await NewReleaseOut.load()
    const { container } = render(<NewReleaseOut />)
    expect(await screen.findByRole("navigation", { name: /^Sections of/ })).toBeInTheDocument()
    await act(() => NewReleaseOut.play?.({ canvasElement: container }))

    const banner = screen.getByRole("status")
    expect(within(banner).getByText("A new version of Evaluation is available")).toBeInTheDocument()
    expect(
      within(banner).getByText("Reloading the page clears what you have not sent or saved."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
  })

  it("PageFailsAfterNewRelease offers a reload, not a retry", async () => {
    await PageFailsAfterNewRelease.load()
    const { container } = render(<PageFailsAfterNewRelease />)
    expect(await screen.findByText("This page could not load")).toBeInTheDocument()
    await act(() => PageFailsAfterNewRelease.play?.({ canvasElement: container }))

    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
  })

  it("SidebarPeek shows the hidden sidebar while the pointer rests on its button", async () => {
    await SidebarPeek.load()
    const { container } = render(<SidebarPeek />)
    await act(() => SidebarPeek.play?.({ canvasElement: container }))

    const sidebar = () => container.querySelector('[data-slot="sidebar-container"]')
    await waitFor(() => expect(sidebar()).toHaveAttribute("data-peek"))
    expect(sidebar()?.closest('[data-slot="sidebar"]')).toHaveAttribute("data-state", "collapsed")

    // It hides a moment after the pointer leaves the button. The stories' own pointer leaves it,
    // so the next story does not start over that button.
    await userEvent.unhover(screen.getByRole("button", { name: "Show the sidebar" }))
    await waitFor(() => expect(sidebar()).not.toHaveAttribute("data-peek"))
  })

  it("Home hides the open sidebar on ⌘B, even while the pointer rests on it", async () => {
    const Home = pageStories.Home
    await Home.load()
    const { container } = render(<Home />)
    await screen.findByRole("button", { name: "Hide the sidebar" })
    const sidebar = () => container.querySelector('[data-slot="sidebar-container"]')
    const openSidebar = sidebar()
    expect(openSidebar).not.toBeNull()
    if (!openSidebar) return

    await userEvent.hover(openSidebar)
    await waitFor(() => expect(sidebar()).toHaveAttribute("data-peek"))
    await userEvent.keyboard("{Control>}b{/Control}")

    // Hidden for good: no peek card is left under the pointer.
    expect(await screen.findByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(sidebar()).not.toHaveAttribute("data-peek")
    await userEvent.unhover(openSidebar)
  })

  it("RemoveQuestion asks before it removes a question with text", async () => {
    await RemoveQuestion.load()
    const { container } = render(<RemoveQuestion />)
    await act(() => RemoveQuestion.play?.({ canvasElement: container }))

    expect(
      await screen.findByRole("alertdialog", { name: "Remove question 1?" }),
    ).toBeInTheDocument()
  })

  it("ChooseAgentVersion opens the history of the agent's versions", async () => {
    await ChooseAgentVersion.load()
    const { container } = render(<ChooseAgentVersion />)
    await act(() => ChooseAgentVersion.play?.({ canvasElement: container }))

    expect(
      await screen.findByRole("dialog", { name: "Versions of Helpful Assistant" }),
    ).toBeInTheDocument()
  })

  it("ChooseFirstVersionInProduction names the first of several versions", async () => {
    await ChooseFirstVersionInProduction.load()
    const { container } = render(<ChooseFirstVersionInProduction />)
    await act(() => ChooseFirstVersionInProduction.play?.({ canvasElement: container }))

    const dialog = await screen.findByRole("dialog", { name: "Versions of Helpful Assistant" })
    expect(await within(dialog).findByText("First version")).toBeInTheDocument()
    expect(within(dialog).queryByText("Only one version")).not.toBeInTheDocument()
  })

  it("LeaveWithUnsavedChanges asks before the changes are lost", async () => {
    await LeaveWithUnsavedChanges.load()
    const { container } = render(<LeaveWithUnsavedChanges />)
    await act(() => LeaveWithUnsavedChanges.play?.({ canvasElement: container }))

    expect(
      await screen.findByRole("alertdialog", { name: "Leave without saving?" }),
    ).toBeInTheDocument()
  })

  it("Loading shows the frame of the app, and no page yet", async () => {
    await Loading.load()
    render(<Loading />)

    expect(await screen.findByRole("main")).toBeInTheDocument()
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
    expectNoErrorPage()
  })
})

describe("a story of one component", () => {
  it("gets the language of the toolbar and a cache whose queries do not retry", async () => {
    const Story = composeStory({ render: () => <LocaleAndCache /> }, { title: "Component" })
    await Story.load()
    render(<Story />)

    expect(screen.getByText("Locale en, not retrying")).toBeInTheDocument()
  })
})
