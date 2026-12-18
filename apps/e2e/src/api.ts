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
  /** Turns the agent's embed on and returns the token a partner page loads the launcher with. */
  enableEmbed: (organizationId: string, projectId: string, agentId: string) => Promise<string>
  deleteWorkspace: (organizationId: string, projectId: string) => Promise<void>
  /** Invites a person into the workspace as a member. */
  inviteToWorkspace: (organizationId: string, projectId: string, email: string) => Promise<void>
  /** Accepts, as the person who signs in, their pending invitation into the workspace. */
  joinWorkspace: (projectId: string) => Promise<void>
  /** Gives roles on the workspace to one of its members. */
  addWorkspaceRoles: (
    organizationId: string,
    projectId: string,
    email: string,
    roleKeys: string[],
  ) => Promise<void>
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

    async enableEmbed(organizationId, projectId, agentId) {
      const embedConfig = `organizations/${organizationId}/projects/${projectId}/agents/${agentId}/embed-config`
      // Reading the config creates it, with a token of its own and the embed off.
      const { embedToken } = await call<{ embedToken: string }>("GET", embedConfig)
      await call("PATCH", embedConfig, { isEnabled: true })
      return embedToken
    },

    async inviteToWorkspace(organizationId, projectId, email) {
      await call("POST", `organizations/${organizationId}/projects/${projectId}/invitations`, {
        emails: [email],
        role: "member",
      })
    },

    async joinWorkspace(projectId) {
      const { invitations } = await call<{
        invitations: { id: string; targetType: string; projectId: string }[]
      }>("GET", "me/invitations")
      const invitation = invitations.find(
        (candidate) => candidate.targetType === "project" && candidate.projectId === projectId,
      )
      if (!invitation) throw new Error(`No pending invitation into the workspace ${projectId}`)
      await call("POST", `me/invitations/${invitation.id}/accept`)
    },

    async addWorkspaceRoles(organizationId, projectId, email, roleKeys) {
      const users = `organizations/${organizationId}/projects/${projectId}/users`
      const members = await call<{ userId: string; userEmail: string }[]>("GET", users)
      const member = members.find((candidate) => candidate.userEmail === email)
      if (!member) throw new Error(`${email} is not a member of the workspace ${projectId}`)
      await call("POST", `${users}/roles`, { userIds: [member.userId], roleKeys })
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
