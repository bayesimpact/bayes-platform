import { randomUUID } from "node:crypto"
import { test as base } from "@playwright/test"
import { openApi } from "./api.ts"
import type { Target } from "./target.ts"

export { expect } from "@playwright/test"

/** Reused by every run: the API has no route to delete an organization. */
const ORGANIZATION_NAME = "E2E"
const AGENT_NAME = "Helpful Assistant"

export type TargetOptions = { target: Target }

type JourneyFixtures = {
  /** A published conversation agent on the test model, in a workspace of its own. */
  agent: { url: string; name: string }
}

export const test = base.extend<TargetOptions & JourneyFixtures>({
  target: [{ baseUrl: "", issuerUrl: "", userEmail: "" }, { option: true }],
  agent: async ({ request, target }, use) => {
    const api = await openApi(request, target)
    await api.acceptTerms()
    const organizationId = await api.ensureOrganization(ORGANIZATION_NAME)
    const projectId = await api.createWorkspace(organizationId, `Journey ${randomUUID()}`)
    try {
      const agentId = await api.createPublishedAgent(organizationId, projectId, AGENT_NAME)
      await use({
        url: `/app/o/${organizationId}/p/${projectId}/a/${agentId}`,
        name: AGENT_NAME,
      })
    } finally {
      await api.deleteWorkspace(organizationId, projectId)
    }
  },
})
