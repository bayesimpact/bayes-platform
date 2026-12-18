import { randomUUID } from "node:crypto"
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  test as base,
  type Page,
} from "@playwright/test"
import { openApi } from "./api.ts"
import type { Target } from "./target.ts"

export { expect } from "@playwright/test"

/** Reused by every run: the API has no route to delete an organization. */
const ORGANIZATION_NAME = "E2E"
const AGENT_NAME = "Helpful Assistant"

export type TargetOptions = { target: Target }

type JourneyFixtures = {
  /** A published conversation agent on the test model, in a workspace of its own, its embed on. */
  agent: {
    url: string
    evaluationUrl: string
    /** The token a partner page loads the launcher script with. */
    embedToken: string
    name: string
    organizationId: string
    projectId: string
  }
  /** The page of `target.testerEmail`, who accepted the terms, in a browser session of its own. */
  testerPage: Page
  /** The same, for `target.secondReviewerEmail`. */
  secondReviewerPage: Page
}

export const test = base.extend<TargetOptions & JourneyFixtures>({
  target: [
    {
      baseUrl: "",
      widgetUrl: "",
      issuerUrl: "",
      userEmail: "",
      testerEmail: "",
      secondReviewerEmail: "",
    },
    { option: true },
  ],
  agent: async ({ request, target }, use) => {
    const api = await openApi(request, target)
    await api.acceptTerms()
    const organizationId = await api.ensureOrganization(ORGANIZATION_NAME)
    const projectId = await api.createWorkspace(organizationId, `Journey ${randomUUID()}`)
    try {
      const agentId = await api.createPublishedAgent(organizationId, projectId, AGENT_NAME)
      const embedToken = await api.enableEmbed(organizationId, projectId, agentId)
      const agentPath = `o/${organizationId}/p/${projectId}/a/${agentId}`
      await use({
        url: `/app/${agentPath}`,
        evaluationUrl: `/eval/${agentPath}`,
        embedToken,
        name: AGENT_NAME,
        organizationId,
        projectId,
      })
    } finally {
      await api.deleteWorkspace(organizationId, projectId)
    }
  },
  testerPage: async ({ browser, request, target }, use) => {
    const context = await openContextOf(target.testerEmail, { browser, request, target })
    await use(await context.newPage())
    await context.close()
  },
  secondReviewerPage: async ({ browser, request, target }, use) => {
    const context = await openContextOf(target.secondReviewerEmail, { browser, request, target })
    await use(await context.newPage())
    await context.close()
  },
})

/** A browser session of its own for another person, who accepted the terms. */
async function openContextOf(
  email: string,
  { browser, request, target }: { browser: Browser; request: APIRequestContext; target: Target },
): Promise<BrowserContext> {
  const api = await openApi(request, { ...target, userEmail: email })
  await api.acceptTerms()
  return browser.newContext()
}
