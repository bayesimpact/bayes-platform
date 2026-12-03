import { describe, expect, it } from "vitest"
import { playgroundAgentUrl } from "./playground-url"

const ids = {
  organizationId: crypto.randomUUID(),
  projectId: crypto.randomUUID(),
  agentId: crypto.randomUUID(),
}

describe("playgroundAgentUrl", () => {
  it("gives the agent's page under the playground's base", () => {
    expect(playgroundAgentUrl(ids, "/playground/")).toBe(
      `/playground/o/${ids.organizationId}/p/${ids.projectId}/a/${ids.agentId}`,
    )
  })

  it("keeps a full URL", () => {
    expect(playgroundAgentUrl(ids, "https://example.org/playground")).toBe(
      `https://example.org/playground/o/${ids.organizationId}/p/${ids.projectId}/a/${ids.agentId}`,
    )
  })

  it("gives none when the install sets no playground", () => {
    expect(playgroundAgentUrl(ids, undefined)).toBeUndefined()
    expect(playgroundAgentUrl(ids, " ")).toBeUndefined()
  })
})
