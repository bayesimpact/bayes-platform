import crypto, { randomUUID } from "node:crypto"
import { Factory } from "fishery"
import type { AgentEmbedConfig } from "../agent-embed-configs/agent-embed-config.entity"
import type { PublicAgentSession } from "./public-agent-session.entity"

type PublicAgentSessionTransientParams = {
  embedConfig: AgentEmbedConfig
  /** Plaintext session token — will be hashed and stored in sessionTokenHash */
  sessionToken?: string
}

class PublicAgentSessionFactory extends Factory<
  PublicAgentSession,
  PublicAgentSessionTransientParams
> {}

const now = new Date()

export const publicAgentSessionFactory = PublicAgentSessionFactory.define(
  ({ params, transientParams }) => {
    const sessionToken = transientParams.sessionToken ?? randomUUID()
    const sessionTokenHash = crypto.createHash("sha256").update(sessionToken).digest("hex")
    // A session belongs to the embed or to an App installation, never both.
    const appInstallationId = params.appInstallationId ?? null

    return {
      id: params.id ?? randomUUID(),
      embedConfigId: appInstallationId
        ? null
        : (transientParams.embedConfig?.id ?? params.embedConfigId ?? randomUUID()),
      appInstallationId,
      agentId: transientParams.embedConfig?.agentId ?? params.agentId ?? randomUUID(),
      organizationId:
        transientParams.embedConfig?.organizationId ?? params.organizationId ?? randomUUID(),
      projectId: transientParams.embedConfig?.projectId ?? params.projectId ?? randomUUID(),
      sessionTokenHash: appInstallationId ? null : (params.sessionTokenHash ?? sessionTokenHash),
      externalVisitorId: params.externalVisitorId ?? null,
      variables: (params.variables as Record<string, string> | undefined) ?? null,
      lastActivityAt: params.lastActivityAt ?? now,
      title: params.title ?? null,
      activeAgentId: params.activeAgentId ?? null,
      countersOnly: params.countersOnly ?? false,
      purgedAt: params.purgedAt ?? null,
      sessionCategories: [],
      createdAt: params.createdAt ?? now,
      updatedAt: params.updatedAt ?? now,
      deletedAt: params.deletedAt ?? null,
      embedConfig: transientParams.embedConfig ?? (params.embedConfig as AgentEmbedConfig),
    } satisfies PublicAgentSession
  },
)
