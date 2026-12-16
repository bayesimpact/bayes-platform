import { randomUUID } from "node:crypto"
import { test as base, type Page } from "@playwright/test"
import { openApi } from "./api.ts"
import type { Target } from "./target.ts"

export { expect } from "@playwright/test"

/** Reused by every run: the API has no route to delete an organization. */
const ORGANIZATION_NAME = "E2E"
const AGENT_NAME = "Helpful Assistant"

export type TargetOptions = { target: Target }

type JourneyFixtures = {
  /** A published conversation agent on the test model, in a workspace of its own. */
  agent: { url: string; evaluationUrl: string; name: string }
  /** The page of `target.testerEmail`, who accepted the terms, in a browser session of its own. */
  testerPage: Page
}

export const test = base.extend<TargetOptions & JourneyFixtures>({
  target: [{ baseUrl: "", issuerUrl: "", userEmail: "", testerEmail: "" }, { option: true }],
  agent: async ({ request, target }, use) => {
    const api = await openApi(request, target)
    await api.acceptTerms()
    const organizationId = await api.ensureOrganization(ORGANIZATION_NAME)
    const projectId = await api.createWorkspace(organizationId, `Journey ${randomUUID()}`)
    try {
      const agentId = await api.createPublishedAgent(organizationId, projectId, AGENT_NAME)
      const agentPath = `o/${organizationId}/p/${projectId}/a/${agentId}`
      await use({
        url: `/app/${agentPath}`,
        evaluationUrl: `/eval/${agentPath}`,
        name: AGENT_NAME,
      })
    } finally {
      await api.deleteWorkspace(organizationId, projectId)
    }
  },
  testerPage: async ({ browser, request, target }, use) => {
    const api = await openApi(request, { ...target, userEmail: target.testerEmail })
    await api.acceptTerms()
    const context = await browser.newContext()
    await use(await context.newPage())
    await context.close()
  },
})
