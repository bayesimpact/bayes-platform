import type {
  AgentVersionOutputDto,
  CampaignInvitationOutputDto,
  CampaignReportOutputDto,
  ConversationDocumentTagFilterDto,
  ConversationMessageOutputDto,
  CreateReviewerTestCaseInputDto,
  InvitationOutputDto,
  MyOrganizationOutputDto,
  MyProjectOutputDto,
  ProjectAgentOutputDto,
  ReviewCampaignDetailOutputDto,
  ReviewCampaignRoleDto,
  TesterSessionOutputDto,
  TesterSurveyOutputDto,
} from "@bayes-platform/eval-contracts"
import {
  DESK_UI_READ_PERMISSION,
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
  EVALUATION_EXTRACTION_DATASET_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_DATASET_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_DATASET_UPDATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
  EVALUATION_UI_READ_PERMISSION,
  type EvaluationScheduleInputDto,
  PROJECT_READ_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_CREATE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_DELETE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_MEMBER_DELETE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_MEMBER_INVITE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_READ_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_UPDATE_PERMISSION,
  REVIEW_CAMPAIGN_REPORT_READ_PERMISSION,
  REVIEWER_UI_READ_PERMISSION,
  type ScheduleOutputDto,
  STUDIO_UI_READ_PERMISSION,
  TESTER_UI_READ_PERMISSION,
  TOOL_NAMES,
} from "@bayes-platform/eval-contracts"
import { required } from "../required"
import { agentVersionIdOf, buildAgentVersions, buildProjectAgent } from "./agents.factory"
import {
  buildConversationDataset,
  buildConversationDatasetRecord,
  buildPricingDatasets,
  type ConversationDatasetRecord,
} from "./conversation-datasets.factory"
import {
  buildConversationRun,
  buildConversationRunRecord,
  buildPricingRuns,
  type ConversationRunRecord,
} from "./conversation-runs.factory"
import { buildConversationMessage, buildToolCall } from "./conversations.factory"
import {
  buildExtractionFile,
  buildSupportDatasets,
  type ExtractionDatasetEntry,
  type ExtractionFileEntry,
} from "./extraction-datasets.factory"
import { buildLargeRun, buildSupportRuns, type ExtractionRunEntry } from "./extraction-runs.factory"
import { buildInvitation } from "./invitations.factory"
import {
  buildJudgeInstruction,
  buildPricingJudgeInstructions,
  type JudgeInstructionRecord,
} from "./judge-instructions.factory"
import { buildMyOrganization, buildMyProject } from "./projects.factory"
import {
  buildCampaignInvitation,
  buildCampaignMembership,
  buildCampaignReport,
  buildReviewCampaign,
  buildReviewerReview,
  buildReviewSession,
  buildTesterSession,
  daysAgo,
  type ReviewSessionRecord,
} from "./review-campaigns.factory"
import {
  buildConversationRunSeriesEntry,
  buildExtractionRunSeriesEntry,
  type ConversationRunSeriesEntry,
  type ExtractionRunSeriesEntry,
} from "./run-series.factory"

/** What a project's owner or admin holds for its review campaigns, beside evaluating its agents. */
const MANAGER_PERMISSIONS = [
  PROJECT_READ_PERMISSION,
  STUDIO_UI_READ_PERMISSION,
  EVALUATION_UI_READ_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_READ_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_CREATE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_UPDATE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_DELETE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_MEMBER_INVITE_PERMISSION,
  PROJECT_REVIEW_CAMPAIGN_MEMBER_DELETE_PERMISSION,
  REVIEW_CAMPAIGN_REPORT_READ_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_DATASET_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_DATASET_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_DATASET_UPDATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
]

/**
 * Everything the mocked API answers: the person's organizations, projects and agents, the review
 * campaigns of those projects, and what the person does in the campaigns they test or review.
 */
export type EvalWorld = {
  organizations: MyOrganizationOutputDto[]
  projects: MyProjectOutputDto[]
  agents: ProjectAgentOutputDto[]
  /**
   * The versions of an agent's settings, by agent id, newest first: those of
   * `buildAgentVersions` for an agent with none here.
   */
  agentVersions: Record<string, AgentVersionOutputDto[]>
  campaigns: ReviewCampaignDetailOutputDto[]
  /** The conversation datasets of the projects, each with its records. */
  conversationDatasets: ConversationDatasetRecord[]
  /** The conversation runs of the projects, each with its records, newest first. */
  conversationRuns: ConversationRunRecord[]
  /** The instructions for the judge that the evaluators of the projects saved, newest first. */
  judgeInstructions: JudgeInstructionRecord[]
  /** The CSV files of the projects, which extraction datasets are built from. */
  extractionFiles: ExtractionFileEntry[]
  /** The extraction datasets of the projects, each with its records. */
  extractionDatasets: ExtractionDatasetEntry[]
  /** The extraction runs of the projects, each with its records, newest first. */
  extractionRuns: ExtractionRunEntry[]
  /** Weekly schedules of the projects. */
  schedules: { projectId: string; input: EvaluationScheduleInputDto; summary: ScheduleOutputDto }[]
  /** The conversation run series of the projects, newest first. */
  conversationRunSeries: ConversationRunSeriesEntry[]
  /** The extraction run series of the projects, newest first. */
  extractionRunSeries: ExtractionRunSeriesEntry[]
  /** The pending invitations of each campaign, by campaign id. */
  invitations: Record<string, CampaignInvitationOutputDto[]>
  /** The report of each campaign, by campaign id: an empty one when none is set. */
  reports: Record<string, CampaignReportOutputDto>
  /** The roles the signed-in person holds in campaigns, by campaign id. */
  myCampaignRoles: Record<string, ReviewCampaignRoleDto[]>
  /** The sessions the signed-in person started as a tester, by campaign id, newest first. */
  testerSessions: Record<string, TesterSessionOutputDto[]>
  /** The messages of the sessions the person started as a tester, by session id, oldest first. */
  testerMessages: Record<string, ConversationMessageOutputDto[]>
  /** The document tag filter of an agent, by agent id: a tester's new session picks one of its tags. */
  documentTagFilters: Record<string, ConversationDocumentTagFilterDto>
  /** The id of the tag each session the tester started picked, by session id: none for the default. */
  startedDocumentTagFilters: Record<string, string | undefined>
  /** The signed-in person's final survey, by campaign id. */
  testerSurveys: Record<string, TesterSurveyOutputDto | null>
  /** The testers' sessions the signed-in person can review, by campaign id, newest first. */
  reviewSessions: Record<string, ReviewSessionRecord[]>
  /** The test cases the person saved from a tester's session, as the app sent them. */
  savedTestCases: CreateReviewerTestCaseInputDto[]
  /**
   * The signed-in person's pending invitations, with the campaign role each one grants once
   * accepted, when it is one.
   */
  myInvitations: {
    invitation: InvitationOutputDto
    grantsCampaignRole: { campaignId: string; role: ReviewCampaignRoleDto } | null
  }[]
}

/**
 * What a world holds none of yet, made afresh for each world: a list a handler or a test changes,
 * such as a series a test adds, stays in its own world.
 */
const emptyCampaignData = () =>
  ({
    agentVersions: {},
    campaigns: [],
    conversationDatasets: [],
    conversationRuns: [],
    judgeInstructions: [],
    extractionFiles: [],
    extractionDatasets: [],
    extractionRuns: [],
    schedules: [],
    conversationRunSeries: [],
    extractionRunSeries: [],
    invitations: {},
    reports: {},
    myCampaignRoles: {},
    testerSessions: {},
    testerMessages: {},
    documentTagFilters: {},
    startedDocumentTagFilters: {},
    testerSurveys: {},
    reviewSessions: {},
    savedTestCases: [],
    myInvitations: [],
  }) satisfies Partial<EvalWorld>

/**
 * The main case: the owner of one project who is its evaluator too, so its one agent opens both
 * its evaluations and its review campaigns. The agent has a draft, an active and a closed campaign.
 */
export function buildEvalWorld(): EvalWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, { permissions: MANAGER_PERMISSIONS })
  const agent = buildProjectAgent(project)
  const draft = buildReviewCampaign(agent, organization.id, {
    name: "Onboarding answers",
    description: "Check how the assistant guides a new customer through their first week.",
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
  })
  const active = buildReviewCampaign(agent, organization.id, {
    status: "active",
    createdAt: daysAgo(6),
    memberships: [
      buildCampaignMembership("sam@example.org", ["tester", "reviewer"]),
      buildCampaignMembership("jo@example.org", ["tester"], { userHasSignedIn: false }),
      buildCampaignMembership("lee@example.org", ["reviewer"]),
    ],
  })
  const closed = buildReviewCampaign(agent, organization.id, {
    name: "Spring review",
    description: "The review of the assistant before its spring release.",
    status: "closed",
    // It reviewed the version before the one in production.
    agentSettingsId: agentVersionIdOf(agent, 2),
    createdAt: daysAgo(40),
    updatedAt: daysAgo(12),
    memberships: [buildCampaignMembership("sam@example.org", ["tester"])],
    aggregates: { meanTesterRating: 4.25, surveyCount: 3, sessionCount: 12 },
  })
  const conversationDatasets = buildPricingDatasets(project.id)
  const [pricingDataset] = conversationDatasets
  return {
    ...emptyCampaignData(),
    organizations: [organization],
    projects: [project],
    agents: [agent],
    campaigns: [draft, active, closed],
    invitations: {
      [active.id]: [
        buildCampaignInvitation(),
        buildCampaignInvitation({
          invitedEmail: "alix@example.org",
          role: "reviewer",
          invitedAt: daysAgo(3),
        }),
      ],
    },
    reports: { [active.id]: buildCampaignReport(), [closed.id]: buildCampaignReport() },
    // Last, so the ids of what comes before stay the ones the stories and the tests know.
    conversationDatasets,
    conversationRuns: pricingDataset ? buildPricingRuns(project.id, agent.id, pricingDataset) : [],
    judgeInstructions: buildPricingJudgeInstructions(project.id),
  }
}

/** What the extraction agent of the stories returns: two fields to find, and a summary. */
const SUPPORT_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", title: "Title" },
    category: { type: "string", title: "Category" },
    summary: { type: "string", title: "Summary" },
  },
}

/**
 * The evaluator of a project whose one agent extracts fields: its project holds two CSV files, a
 * dataset built from one of them with its runs, a dataset that waits for its file, and a large
 * dataset with a run, whose records fill several pages.
 */
export function buildExtractionWorld(): EvalWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, { permissions: MANAGER_PERMISSIONS })
  const agent = buildProjectAgent(project, { name: "Document Reader", type: "extraction" })
  const { files, datasets } = buildSupportDatasets(project.id)
  const [supportDataset] = datasets
  const largeDataset = datasets.find((candidate) => candidate.dataset.name === "All messages")
  return {
    ...emptyCampaignData(),
    organizations: [organization],
    projects: [project],
    agents: [agent],
    agentVersions: {
      [agent.id]: buildAgentVersions(agent).map((version) => ({
        ...version,
        instructions: "Read the customer's message. Give it a short title and a category.",
        greetingMessage: undefined,
        outputJsonSchema: SUPPORT_OUTPUT_SCHEMA,
      })),
    },
    extractionFiles: files,
    extractionDatasets: datasets,
    extractionRuns: [
      ...(supportDataset ? buildSupportRuns(project.id, agent.id, supportDataset) : []),
      // Last, so the first run that is over stays one of the main dataset.
      ...(largeDataset ? [buildLargeRun(project.id, agent.id, largeDataset)] : []),
    ],
  }
}

/** The name of the file of `buildFileWithoutRowsWorld`. */
export const FILE_WITHOUT_ROWS_NAME = "messages-template.csv"

/**
 * The extraction case, with one more file: a template that holds its header line and no data
 * row. The API reads its columns, and refuses to build a dataset from it.
 */
export function buildFileWithoutRowsWorld(): EvalWorld {
  const world = buildExtractionWorld()
  const [project] = world.projects
  if (!project) throw new Error("The extraction world has no project.")
  world.extractionFiles.unshift(
    buildExtractionFile(
      project.id,
      { fileName: FILE_WITHOUT_ROWS_NAME, size: 34, createdAt: daysAgo(0) },
      { header: ["message", "title", "category"], rows: [] },
    ),
  )
  return world
}

/**
 * The main case, whose run under way a person stopped: the records it had not asked yet stand as
 * not asked. Its figures stay as they were, as the API does not count them again.
 */
export function buildCancelledRunWorld(): EvalWorld {
  const world = buildEvalWorld()
  for (const entry of world.conversationRuns) {
    if (entry.run.status !== "running") continue
    entry.run.status = "cancelled"
    for (const record of entry.records) {
      if (record.status === "running") record.status = "cancelled"
    }
  }
  return world
}

/**
 * The main case, whose main dataset has three subsets: Plans holds its first five records, Billing
 * the five after, Refunds none yet, and the last two records belong to none. The main agent ran an
 * evaluation on Billing alone.
 */
export function buildDatasetSubsetsWorld(): EvalWorld {
  const world = buildEvalWorld()
  const [project] = world.projects
  const [agent] = world.agents
  const pricing = world.conversationDatasets.find(
    (entry) => entry.dataset.name === "Pricing questions",
  )
  if (!project || !agent || !pricing) throw new Error("The main world has no pricing dataset")
  const plans = { id: crypto.randomUUID(), name: "Plans" }
  const billing = { id: crypto.randomUUID(), name: "Billing" }
  pricing.subsets = [plans, billing, { id: crypto.randomUUID(), name: "Refunds" }]
  pricing.records.forEach((record, index) => {
    if (index < 5) record.subsetId = plans.id
    else if (index < 10) record.subsetId = billing.id
  })
  const billingRun = buildConversationRun(
    project.id,
    {
      agentId: agent.id,
      evaluationConversationDatasetId: pricing.dataset.id,
      evaluationConversationDatasetSubsetId: billing.id,
      createdAt: daysAgo(1) + 3_600_000,
      updatedAt: daysAgo(1) + 3_700_000,
    },
    pricing.records
      .filter((record) => record.subsetId === billing.id)
      .map((record) =>
        buildConversationRunRecord({
          evaluationConversationDatasetRecordId: record.id,
          input: record.input,
          expectedOutput: record.expectedOutput,
          output: record.expectedOutput,
        }),
      ),
  )
  world.conversationRuns = [billingRun, ...world.conversationRuns]
  return world
}

/**
 * The main case, whose run that is over gave its judge instructions an evaluator saved since: its
 * panel names who saved them, and offers to save them no more.
 */
export function buildSavedJudgeInstructionWorld(): EvalWorld {
  const world = buildEvalWorld()
  const [project] = world.projects
  const completed = world.conversationRuns.find((entry) => entry.run.status === "completed")
  if (!project || !completed) throw new Error("The main world has no project or no run over")
  const content = completed.run.judgeInstructions
  if (content === null) throw new Error("The run over of the main world gave its judge nothing")
  const saved = buildJudgeInstruction(project.id, {
    content,
    createdBy: { name: "Sam Rivera" },
    createdAt: daysAgo(1),
  })
  completed.run.judgeInstructionId = saved.instruction.id
  world.judgeInstructions = [saved, ...world.judgeInstructions]
  return world
}

/**
 * The main case, whose closed campaign ran on a version archived since, and whose draft points at
 * it too: the agent's history no longer lists it.
 */
export function buildArchivedVersionWorld(): EvalWorld {
  const world = buildEvalWorld()
  const archivedId = crypto.randomUUID()
  return {
    ...world,
    campaigns: world.campaigns.map((campaign) =>
      campaign.status === "active" ? campaign : { ...campaign, agentSettingsId: archivedId },
    ),
  }
}

/**
 * The main case, whose agents keep their first saved version in production: saving a version
 * does not move production, so the newer ones were never put there.
 */
export function buildFirstVersionInProductionWorld(): EvalWorld {
  const world = buildEvalWorld()
  const agentVersions = Object.fromEntries(
    world.agents.map((agent) => [
      agent.id,
      buildAgentVersions(agent).map((version) => ({
        ...version,
        isProduction: version.revision === 1,
      })),
    ]),
  )
  return { ...world, agentVersions }
}

/**
 * An owner of a project who is not its evaluator, as owners and admins are by default: the agent
 * opens its review campaigns, and nothing else.
 */
export function buildCampaignManagerWorld(): EvalWorld {
  const world = buildEvalWorld()
  return {
    ...world,
    projects: world.projects.map((project) => ({
      ...project,
      permissions: project.permissions.filter(
        (permission) => permission !== EVALUATION_UI_READ_PERMISSION,
      ),
    })),
  }
}

/**
 * A person who holds everything at once: they evaluate the agent, manage its review campaigns,
 * test the active one and review the closed one.
 */
export function buildEveryAccessWorld(): EvalWorld {
  const world = buildEvalWorld()
  const roles: [string, ReviewCampaignRoleDto][] = [
    ["active", "tester"],
    ["closed", "reviewer"],
  ]
  return {
    ...world,
    myCampaignRoles: Object.fromEntries(
      roles.flatMap(([status, role]) =>
        world.campaigns
          .filter((campaign) => campaign.status === status)
          .map((campaign) => [campaign.id, [role]]),
      ),
    ),
  }
}

/**
 * The main person, with two invitations to answer: one to test the agent's active campaign, which
 * lists it among their campaigns once accepted, and one to another project.
 */
export function buildPendingInvitationsWorld(): EvalWorld {
  const world = buildEvalWorld()
  const active = world.campaigns.find((campaign) => campaign.status === "active")
  const [project] = world.projects
  if (!active || !project) throw new Error("The main world has an active campaign")
  return {
    ...world,
    myInvitations: [
      {
        invitation: buildInvitation({
          projectName: project.name,
          targetName: active.name,
          invitedAt: daysAgo(0),
        }),
        grantsCampaignRole: { campaignId: active.id, role: "tester" },
      },
      {
        invitation: buildInvitation({
          organizationName: "Operations",
          projectName: "Onboarding",
          targetType: "project",
          targetName: "Onboarding",
          role: "member",
          invitedAt: daysAgo(2),
        }),
        grantsCampaignRole: null,
      },
    ],
  }
}

/** The owner of a project whose agent has no review campaign yet. */
export function buildNoCampaignWorld(): EvalWorld {
  return { ...buildEvalWorld(), campaigns: [], invitations: {}, reports: {} }
}

/**
 * The evaluator of two projects in two organizations, with agents of both types, and a project
 * that opens the Desk only, whose agents stay out of the switcher. They manage no campaign.
 */
export function buildSeveralProjectsWorld(): EvalWorld {
  const product = buildMyOrganization({ name: "Product" })
  const operations = buildMyOrganization({ name: "Operations" })
  const pricing = buildMyProject(product, { name: "Pricing" })
  const onboarding = buildMyProject(operations, { name: "Onboarding" })
  const deskOnly = buildMyProject(operations, {
    name: "Help desk",
    permissions: [PROJECT_READ_PERMISSION, DESK_UI_READ_PERMISSION],
  })
  return {
    ...emptyCampaignData(),
    organizations: [product, operations],
    projects: [pricing, onboarding, deskOnly],
    agents: [
      buildProjectAgent(pricing, { name: "Helpful Assistant" }),
      buildProjectAgent(pricing, { name: "Document Reader", type: "extraction" }),
      buildProjectAgent(onboarding, { name: "Writing Helper" }),
      buildProjectAgent(deskOnly, { name: "Support Assistant" }),
    ],
  }
}

/**
 * An evaluator of many projects in three organizations, each with several agents: the case the
 * list of agents and the command center must stay easy to read in.
 */
export function buildManyAgentsWorld(): EvalWorld {
  const product = buildMyOrganization({ name: "Product" })
  const operations = buildMyOrganization({ name: "Operations" })
  const support = buildMyOrganization({ name: "Support" })
  const agentsByProject: [MyOrganizationOutputDto, string, string[]][] = [
    [product, "Pricing", ["Helpful Assistant", "Plan Advisor", "Quote Reader"]],
    [product, "Product tour", ["Feature Guide", "Release Notes Writer"]],
    [
      operations,
      "Onboarding",
      ["Writing Helper", "Welcome Assistant", "Form Reader", "Checklist Guide"],
    ],
    [operations, "Billing", ["Invoice Reader", "Billing Assistant"]],
    [support, "Help center", ["Support Assistant", "Article Writer", "Ticket Reader"]],
    [support, "Feedback", ["Survey Reader", "Summary Writer"]],
  ]
  return buildProjectsWorld([product, operations, support], agentsByProject)
}

/**
 * The evaluator of one project with more than five agents: the command center has no tab, and
 * the agents opened last head its list.
 */
export function buildOneProjectManyAgentsWorld(): EvalWorld {
  const product = buildMyOrganization({ name: "Product" })
  return buildProjectsWorld(
    [product],
    [
      [
        product,
        "Pricing",
        [
          "Helpful Assistant",
          "Plan Advisor",
          "Feature Guide",
          "Welcome Assistant",
          "Checklist Guide",
          "Billing Assistant",
        ],
      ],
    ],
  )
}

/**
 * The evaluator of projects that manage no campaign, each with its agents by their names: a
 * Reader is an extraction agent, any other a conversation agent.
 */
function buildProjectsWorld(
  organizations: MyOrganizationOutputDto[],
  agentsByProject: [MyOrganizationOutputDto, string, string[]][],
): EvalWorld {
  const projects = agentsByProject.map(([organization, name]) =>
    buildMyProject(organization, { name }),
  )
  return {
    ...emptyCampaignData(),
    organizations,
    projects,
    agents: agentsByProject.flatMap(([, , agentNames], index) => {
      const project = projects[index]
      if (!project) return []
      return agentNames.map((name) =>
        buildProjectAgent(project, {
          name,
          type: name.endsWith("Reader") ? "extraction" : "conversation",
        }),
      )
    }),
  }
}

/**
 * The evaluator of ten projects of one organization, who also tests a campaign on an agent of a
 * project they hold no role in: the case the tabs of the command center must hold, one tab per
 * project, then the tab of the agents of their campaigns.
 */
export function buildTenProjectsWorld(): EvalWorld {
  const organization = buildMyOrganization({ name: "Product" })
  const agentsByProject: [string, string[]][] = [
    ["Pricing", ["Helpful Assistant", "Plan Advisor", "Quote Reader"]],
    ["Product tour", ["Feature Guide", "Release Notes Writer"]],
    ["Onboarding", ["Writing Helper", "Welcome Assistant", "Form Reader", "Checklist Guide"]],
    ["Billing", ["Invoice Reader", "Billing Assistant"]],
    ["Help center", ["Support Assistant", "Article Writer", "Ticket Reader"]],
    ["Feedback", ["Survey Reader", "Summary Writer"]],
    ["Partner portal", ["Partner Guide"]],
    ["Internal knowledge base", ["Knowledge Assistant", "Policy Reader"]],
    ["Events", ["Agenda Writer"]],
    ["Research", ["Interview Reader"]],
  ]
  return withNewsletterPilot(
    buildProjectsWorld(
      [organization],
      agentsByProject.map(([name, agentNames]) => [organization, name, agentNames]),
    ),
  )
}

/**
 * A world whose person also tests a campaign, the Newsletter pilot, on an agent of a project they
 * hold no role in, the Newsletter Writer: the command center lists it in the tab of Your campaigns.
 */
export function withNewsletterPilot(world: EvalWorld): EvalWorld {
  const [organization] = world.organizations
  if (!organization) throw new Error("The world has an organization")
  // Not among the person's projects: its agent is theirs through the campaign alone.
  const otherProject = buildMyProject(organization, { permissions: [PROJECT_READ_PERMISSION] })
  const writer = buildProjectAgent(otherProject, { name: "Newsletter Writer" })
  const newsletterPilot = buildReviewCampaign(writer, organization.id, {
    name: "Newsletter pilot",
    description: "Try the writer on the newsletter of next month.",
    status: "active",
  })
  return {
    ...world,
    agents: [...world.agents, writer],
    campaigns: [...world.campaigns, newsletterPilot],
    myCampaignRoles: { ...world.myCampaignRoles, [newsletterPilot.id]: ["tester"] },
    testerSessions: { ...world.testerSessions, [newsletterPilot.id]: [] },
    testerSurveys: { ...world.testerSurveys, [newsletterPilot.id]: null },
  }
}

/** The evaluator of a project that has no agent yet. */
export function buildNoAgentWorld(): EvalWorld {
  const organization = buildMyOrganization()
  return {
    ...emptyCampaignData(),
    organizations: [organization],
    projects: [buildMyProject(organization)],
    agents: [],
  }
}

/** A person the app holds nothing for: their only project opens the Desk alone. */
export function buildNoEvaluationAccessWorld(): EvalWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, {
    name: "Support",
    permissions: [PROJECT_READ_PERMISSION, DESK_UI_READ_PERMISSION],
  })
  return {
    ...emptyCampaignData(),
    organizations: [organization],
    projects: [project],
    agents: [buildProjectAgent(project)],
  }
}

/**
 * A person the app holds nothing for yet, with two invitations to answer: one to test an active
 * campaign, and one to review another. Their project opens no agent, so the campaign role an
 * accepted invitation grants is what lets them in.
 */
export function buildInvitedParticipantWorld(): EvalWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, { permissions: [PROJECT_READ_PERMISSION] })
  const agent = buildProjectAgent(project)
  const toTest = buildReviewCampaign(agent, organization.id, { status: "active" })
  const toReview = buildReviewCampaign(agent, organization.id, {
    name: "Pricing questions",
    description: "Review how the assistant answers questions about plans and prices.",
    status: "active",
  })
  const invite = (
    campaign: ReviewCampaignDetailOutputDto,
    role: ReviewCampaignRoleDto,
    invitedAt: number,
  ) => ({
    invitation: buildInvitation({
      organizationName: organization.name,
      projectName: project.name,
      targetName: campaign.name,
      role,
      invitedAt,
    }),
    grantsCampaignRole: { campaignId: campaign.id, role },
  })
  return {
    ...emptyCampaignData(),
    organizations: [organization],
    projects: [project],
    agents: [agent],
    campaigns: [toTest, toReview],
    myInvitations: [invite(toTest, "tester", daysAgo(0)), invite(toReview, "reviewer", daysAgo(2))],
  }
}

/**
 * A person who holds no project role: they test one active campaign, where they started two
 * sessions, and review two others, one active and one closed. The campaign roles give them the
 * projects, with no permission that opens their agents.
 */
export function buildParticipantWorld(): EvalWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, {
    permissions: [PROJECT_READ_PERMISSION, TESTER_UI_READ_PERMISSION, REVIEWER_UI_READ_PERMISSION],
  })
  const agent = buildProjectAgent(project)
  const tested = buildReviewCampaign(agent, organization.id, { status: "active" })
  const reviewed = buildReviewCampaign(agent, organization.id, {
    name: "Pricing questions",
    description: "Review how the assistant answers questions about plans and prices.",
    status: "active",
  })
  const closed = buildReviewCampaign(agent, organization.id, {
    name: "Spring review",
    description: "The review of the assistant before its spring release.",
    status: "closed",
  })
  const myReview = buildReviewerReview({ comment: "Correct and to the point.", overallRating: 5 })
  const openSession = buildTesterSession(agent.id, { createdAt: daysAgo(0) })
  const ratedSession = buildTesterSession(agent.id, {
    createdAt: daysAgo(2),
    feedbackStatus: "submitted",
  })
  return {
    ...emptyCampaignData(),
    organizations: [organization],
    projects: [project],
    agents: [agent],
    campaigns: [tested, reviewed, closed],
    // A reviewer reads the report without its answers.
    reports: {
      [reviewed.id]: buildCampaignReport({ showsAnswers: false }),
      [closed.id]: buildCampaignReport({ showsAnswers: false }),
    },
    myCampaignRoles: {
      [tested.id]: ["tester"],
      [reviewed.id]: ["reviewer"],
      [closed.id]: ["reviewer"],
    },
    testerSessions: { [tested.id]: [openSession, ratedSession] },
    testerMessages: {
      [openSession.id]: [
        buildConversationMessage(),
        buildConversationMessage({
          role: "user",
          content: "Which plan should a team of five pick?",
        }),
        buildConversationMessage({
          content:
            "For a team of five, the **Pro** plan fits best:\n\n- shared workspaces\n- five seats included\n\nThe Starter plan stops at one team.",
          toolCalls: [
            buildToolCall(),
            // The documents the reply relied on, as the Desk shows them.
            buildToolCall({
              name: TOOL_NAMES.sources,
              arguments: {
                sources: [
                  {
                    documentId: crypto.randomUUID(),
                    documentTitle: "Pricing guide.pdf",
                    documentSourceType: "project",
                    chunks: [
                      {
                        chunkId: crypto.randomUUID(),
                        partialContent: "The Pro plan covers unlimited teams…",
                      },
                    ],
                  },
                ],
              },
            }),
          ],
        }),
        // A second question, so the conversation offers its navigator, as from the second one on.
        buildConversationMessage({ role: "user", content: "Can we add seats later?" }),
        buildConversationMessage({
          content: "Yes. Each seat added later is billed from the day it is added.",
        }),
      ],
      [ratedSession.id]: [
        buildConversationMessage(),
        buildConversationMessage({ role: "user", content: "Can we switch plan later?" }),
        buildConversationMessage({
          content: "Yes. You can change plan at any time from the billing page.",
        }),
      ],
    },
    testerSurveys: { [tested.id]: null },
    reviewSessions: {
      [reviewed.id]: [
        buildReviewSession({ startedAt: daysAgo(1), otherReviews: [buildReviewerReview()] }),
        buildReviewSession({
          startedAt: daysAgo(2),
          myReview,
          otherReviews: [buildReviewerReview({ overallRating: 3 })],
          formResult: {
            schema: {
              type: "object",
              properties: {
                title: { type: "string", title: "Title" },
                summary: { type: "string", title: "Summary" },
              },
            },
            value: { title: "Plan for a team of five" },
          },
        }),
        buildReviewSession({ startedAt: daysAgo(3), testerFeedback: null, transcript: [] }),
      ],
      [closed.id]: [buildReviewSession({ startedAt: daysAgo(20), myReview })],
    },
  }
}

/**
 * The participant's world, where the campaign they test was closed after they filled its survey:
 * one of their two sessions has their feedback, the other none.
 */
export function buildClosedTesterCampaignWorld(): EvalWorld {
  const world = buildParticipantWorld()
  const campaign = required(
    world.campaigns.find((candidate) => candidate.name === "Support assistant pilot"),
    "the tested campaign",
  )
  campaign.status = "closed"
  world.testerSurveys[campaign.id] = {
    id: crypto.randomUUID(),
    overallRating: 4,
    comment: "Clear answers.",
    answers: [],
  }
  return world
}

/**
 * A person who only tests, on campaigns of two agents: the sidebar's header switches between them,
 * and the command center lists them under Your campaigns.
 */
export function buildSeveralCampaignAgentsWorld(): EvalWorld {
  const world = buildParticipantWorld()
  const [project] = world.projects
  const [organization] = world.organizations
  if (!project || !organization) throw new Error("The participant world has a project")
  const writer = buildProjectAgent(project, { name: "Writing Helper" })
  const writingPilot = buildReviewCampaign(writer, organization.id, {
    name: "Writing pilot",
    description: "Try the helper on the letters you write every week.",
    status: "active",
  })
  return {
    ...world,
    agents: [...world.agents, writer],
    campaigns: [...world.campaigns, writingPilot],
    myCampaignRoles: { ...world.myCampaignRoles, [writingPilot.id]: ["tester"] },
    testerSessions: { ...world.testerSessions, [writingPilot.id]: [] },
    testerSurveys: { ...world.testerSurveys, [writingPilot.id]: null },
  }
}

/**
 * The owner of the main world's project, who also tests a campaign on an agent of a project they
 * hold no role in: the command center gives a tab to their project and one to Your campaigns,
 * which holds the second agent.
 */
export function buildProjectAndCampaignAgentWorld(): EvalWorld {
  const world = buildEvalWorld()
  const [organization] = world.organizations
  if (!organization) throw new Error("The main world has an organization")
  // Not among the person's projects: its agent is theirs through the campaign alone.
  const otherProject = buildMyProject(organization, { permissions: [PROJECT_READ_PERMISSION] })
  const writer = buildProjectAgent(otherProject, { name: "Writing Helper" })
  const writingPilot = buildReviewCampaign(writer, organization.id, {
    name: "Writing pilot",
    description: "Try the helper on the letters you write every week.",
    status: "active",
  })
  return {
    ...world,
    agents: [...world.agents, writer],
    campaigns: [...world.campaigns, writingPilot],
    myCampaignRoles: { ...world.myCampaignRoles, [writingPilot.id]: ["tester"] },
    testerSessions: { ...world.testerSessions, [writingPilot.id]: [] },
    testerSurveys: { ...world.testerSurveys, [writingPilot.id]: null },
  }
}

/**
 * A reviewer of campaigns who also evaluates their project, which has one dataset: they save a
 * reply of a tester's session as a test case.
 */
export function buildReviewerEvaluatorWorld(
  datasetPermissions: string[] = [
    EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
    EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  ],
): EvalWorld {
  const world = buildParticipantWorld()
  for (const project of world.projects) {
    project.permissions.push(EVALUATION_UI_READ_PERMISSION, ...datasetPermissions)
    world.conversationDatasets.push(
      buildConversationDataset(project.id, { name: "Regression set" }, [
        buildConversationDatasetRecord(),
        buildConversationDatasetRecord({ input: "Can we add seats later?" }),
      ]),
    )
  }
  return world
}

/** The main world, for an evaluator who may read the runs of the project but not change them. */
export function buildRunReaderWorld(): EvalWorld {
  const world = buildEvalWorld()
  return {
    ...world,
    projects: world.projects.map((project) => ({
      ...project,
      permissions: project.permissions.filter(
        (permission) => permission !== EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
      ),
    })),
  }
}

/** The main world, whose project's evaluators saved no instructions for the judge yet. */
export function buildNoSavedJudgeInstructionWorld(): EvalWorld {
  const world = buildEvalWorld()
  world.judgeInstructions = []
  return world
}

/** A world whose projects may repeat an evaluation: the form that starts one asks how many times. */
export function withRepeatedRuns(world: EvalWorld): EvalWorld {
  for (const project of world.projects) project.featureFlags.push(EVAL_REPEATED_RUNS_FEATURE_FLAG)
  return world
}

/**
 * The main case, whose project may repeat an evaluation, with a series of three runs over the
 * first two records of its first dataset:
 * `completedRuns` of them are over, all three by default, and the others run.
 */
export function buildConversationRunSeriesWorld({
  completedRuns = 3,
}: {
  completedRuns?: number
} = {}): EvalWorld {
  const world = withRepeatedRuns(buildEvalWorld())
  const [project] = world.projects
  const [agent] = world.agents
  const [dataset] = world.conversationDatasets
  if (!project || !agent || !dataset) throw new Error("The main world has no dataset")
  const { entry, runs } = buildConversationRunSeriesEntry(project.id, agent.id, dataset, {
    completedRuns,
  })
  world.conversationRunSeries.push(entry)
  world.conversationRuns.push(...runs)
  return world
}

/**
 * The extraction case, whose project may repeat an evaluation, with a series of three runs over
 * the first records of its main dataset:
 * `completedRuns` of them are over, all three by default, and the others run.
 */
export function buildExtractionRunSeriesWorld({
  completedRuns = 3,
}: {
  completedRuns?: number
} = {}): EvalWorld {
  const world = withRepeatedRuns(buildExtractionWorld())
  const [project] = world.projects
  const [agent] = world.agents
  const [dataset] = world.extractionDatasets
  if (!project || !agent || !dataset) throw new Error("The extraction world has no dataset")
  const { entry, runs } = buildExtractionRunSeriesEntry(project.id, agent.id, dataset, {
    completedRuns,
  })
  world.extractionRunSeries.push(entry)
  world.extractionRuns.push(...runs)
  return world
}

export function withSchedules(world: EvalWorld) {
  for (const project of world.projects) project.featureFlags.push(EVAL_SCHEDULED_RUNS_FEATURE_FLAG)
  return world
}
