import { randomUUID } from "node:crypto"
import { AgentAnalyticsRoutes } from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import { AgentSessionCategory } from "@/domains/agents/session-categories/agent-session-category.entity"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../../test/request"
import { AgentsAnalyticsModule } from "../agents-analytics.module"

describe("Agents Analytics - getCategoryChanges", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let agentId: string
  let authSubject = `oidc|${randomUUID()}`

  const beforePeriod = new Date("2025-12-20T10:00:00.000Z")
  const periodStart = new Date("2026-01-01T00:00:00.000Z")
  const day2 = new Date("2026-01-02T09:30:00.000Z")
  const day3 = new Date("2026-01-03T15:00:00.000Z")
  const periodEnd = new Date("2026-01-04T23:59:59.999Z")
  const afterPeriod = new Date("2026-01-10T10:00:00.000Z")

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [AgentsAnalyticsModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A project category with the given revisions, used by the agent. Returns the agent category id. */
  const createCategory = async (
    revisions: { name: string; description: string | null; createdAt: Date }[],
    { usedByAgent = true }: { usedByAgent?: boolean } = {},
  ) => {
    const current = revisions[revisions.length - 1]!
    const projectCategory = await repositories.projectAgentSessionCategoryRepository.save({
      projectId,
      name: current.name,
      description: current.description,
      revision: revisions.length,
    })
    await repositories.projectAgentSessionCategoryRevisionRepository.save(
      revisions.map((revision, index) => ({
        projectAgentSessionCategoryId: projectCategory.id,
        revision: index + 1,
        ...revision,
      })),
    )
    if (!usedByAgent) return null
    const agentCategory = await setup.getRepository(AgentSessionCategory).save({
      agentId,
      projectAgentSessionCategoryId: projectCategory.id,
      name: current.name,
    })
    return agentCategory.id
  }

  const createContext = async () => {
    const { organization, project, agent } = await createOrganizationWithAgent(repositories, {
      user: { authSubject },
    })
    organizationId = organization.id
    projectId = project.id
    agentId = agent.id
  }

  const subject = async () =>
    request({
      route: AgentAnalyticsRoutes.getCategoryChanges,
      pathParams: removeNullish({ organizationId, projectId, agentId }),
      token: "token",
      query: {
        startAt: String(periodStart.getTime()),
        endAt: String(periodEnd.getTime()),
      },
    })

  it("returns the changes of the period, the oldest first, without the creation", async () => {
    await createContext()
    const billingId = await createCategory([
      { name: "billing", description: null, createdAt: beforePeriod },
      { name: "billing", description: "Invoices and payments", createdAt: day3 },
    ])
    const supportId = await createCategory([
      { name: "support", description: "Help", createdAt: beforePeriod },
      { name: "help desk", description: "Help", createdAt: day2 },
      { name: "help center", description: "Help with the product", createdAt: afterPeriod },
    ])
    // Created during the period and never changed: a creation is not a change.
    await createCategory([{ name: "pricing", description: null, createdAt: day2 }])
    // Changed during the period, but the agent does not use it.
    await createCategory(
      [
        { name: "legal", description: null, createdAt: beforePeriod },
        { name: "legal", description: "Contracts", createdAt: day2 },
      ],
      { usedByAgent: false },
    )

    const response = await subject()

    expectResponse(response, 200)
    expect(response.body.data).toEqual([
      {
        categoryId: supportId,
        date: "2026-01-02",
        changedAt: day2.getTime(),
        revision: 2,
        nameChanged: true,
        descriptionChanged: false,
      },
      {
        categoryId: billingId,
        date: "2026-01-03",
        changedAt: day3.getTime(),
        revision: 2,
        nameChanged: false,
        descriptionChanged: true,
      },
    ])
  })

  it("returns nothing when no category changed during the period", async () => {
    await createContext()
    await createCategory([{ name: "billing", description: null, createdAt: beforePeriod }])

    const response = await subject()

    expectResponse(response, 200)
    expect(response.body.data).toEqual([])
  })
})
