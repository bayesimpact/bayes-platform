import type { APIRequestContext, APIResponse } from "@playwright/test"
import type { Target } from "./target.ts"

/** The API's test model: it calls no provider and always streams the same reply. */
const TEST_MODEL = "mock-language-model-v3"

type Method = "GET" | "POST" | "PATCH" | "DELETE"

export type Api = {
  acceptTerms: () => Promise<void>
  ensureOrganization: (name: string) => Promise<string>
  createWorkspace: (organizationId: string, name: string) => Promise<string>
  createPublishedAgent: (organizationId: string, projectId: string, name: string) => Promise<string>
  deleteWorkspace: (organizationId: string, projectId: string) => Promise<void>
}

/** The existing routes of the API that prepare a journey's data, called as the person who signs in. */
export async function openApi(request: APIRequestContext, target: Target): Promise<Api> {
  const token = await fetchToken(request, target)

  async function call<Data>(method: Method, path: string, payload?: unknown): Promise<Data> {
    const url = `${target.baseUrl}/api/${path}`
    const response = await answerOf(
      request.fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        ...(payload === undefined ? {} : { data: { payload } }),
      }),
      `No answer from ${target.baseUrl}. Start the app, or set E2E_BASE_URL.`,
    )
    await requireSuccess(response, `${method} ${url}`)
    const body: { data: Data } = await response.json()
    return body.data
  }

  return {
    async acceptTerms() {
      const { user } = await call<{ user: { termsAccepted: boolean } }>("GET", "desk/me")
      if (user.termsAccepted) return
      await call("POST", "desk/me/terms-acceptances", { aiUsagePolicyAccepted: false })
    },

    async ensureOrganization(name) {
      const organizations = await call<{ id: string; name: string }[]>("GET", "organizations/mine")
      const existing = organizations.find((organization) => organization.name === name)
      if (existing) return existing.id
      const created = await call<{ id: string }>("POST", "organizations", { name })
      return created.id
    },

    async createWorkspace(organizationId, name) {
      const project = await call<{ id: string }>(
        "POST",
        `organizations/${organizationId}/projects`,
        { name },
      )
      return project.id
    },

    async createPublishedAgent(organizationId, projectId, name) {
      const agents = `organizations/${organizationId}/projects/${projectId}/agents`
      const agent = await call<{ id: string; draftRevision?: { number: number } }>("POST", agents, {
        name,
        type: "conversation",
      })
      if (!agent.draftRevision) throw new Error(`The new agent ${agent.id} has no draft to publish`)
      await call("PATCH", `${agents}/${agent.id}/update-settings`, { model: TEST_MODEL })
      await call("POST", `${agents}/${agent.id}/settings/${agent.draftRevision.number}/createOne`, {
        setAsProduction: true,
      })
      return agent.id
    },

    async deleteWorkspace(organizationId, projectId) {
      await call("DELETE", `organizations/${organizationId}/projects/${projectId}`)
    },
  }
}

/** The local sign-in page has no password: it gives a token for an email it knows. */
async function fetchToken(request: APIRequestContext, target: Target): Promise<string> {
  const url = `${target.issuerUrl}/token`
  const response = await answerOf(
    request.post(url, {
      form: {
        grant_type: "password",
        client_id: "platform-web",
        username: target.userEmail,
        password: "unused",
        scope: "openid profile email offline_access",
      },
    }),
    `No answer from ${target.issuerUrl}. Start the sign-in page, or set E2E_OIDC_ISSUER_URL.`,
  )
  await requireSuccess(response, `POST ${url}`)
  const { access_token: token }: { access_token: string } = await response.json()
  return token
}

/** What a router answers in place of an app that does not run. */
const NOT_RUNNING_STATUSES = [502, 503, 504]

async function answerOf(call: Promise<APIResponse>, message: string): Promise<APIResponse> {
  let response: APIResponse
  try {
    response = await call
  } catch (error) {
    throw new Error(message, { cause: error })
  }
  if (NOT_RUNNING_STATUSES.includes(response.status())) {
    throw new Error(message, { cause: `${response.url()} answered ${response.status()}` })
  }
  return response
}

async function requireSuccess(response: APIResponse, what: string): Promise<void> {
  if (response.ok()) return
  throw new Error(`${what} answered ${response.status()}: ${await response.text()}`)
}
