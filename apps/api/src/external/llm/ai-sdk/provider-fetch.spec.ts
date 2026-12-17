import { AgentModel } from "@bayes-platform/api-contracts"
import { Agent, fetch as undiciFetch } from "undici"
import type { LLMConfig } from "@/common/interfaces/llm-provider.interface"
import { ProviderFetch } from "@/external/llm/ai-sdk/provider-fetch"

jest.mock("undici", () => ({
  Agent: jest.fn(),
  fetch: jest.fn().mockResolvedValue(new Response("{}")),
}))

const config: LLMConfig = {
  model: AgentModel._Mock,
  modelOptions: { temperature: 0 },
  serviceTier: undefined,
}
const extendedConfig: LLMConfig = { ...config, useExtendedTimeouts: true }

const TIMEOUT_ENV_KEYS = [
  "LLM_FETCH_HEADERS_TIMEOUT_MS",
  "LLM_FETCH_BODY_TIMEOUT_MS",
  "LLM_FETCH_CONNECT_TIMEOUT_MS",
]

describe("ProviderFetch", () => {
  const savedEnv = Object.fromEntries(TIMEOUT_ENV_KEYS.map((key) => [key, process.env[key]]))

  beforeEach(() => {
    for (const key of TIMEOUT_ENV_KEYS) delete process.env[key]
    jest.mocked(Agent).mockClear()
    jest.mocked(undiciFetch).mockClear()
  })

  afterEach(() => {
    for (const key of TIMEOUT_ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key]
      else process.env[key] = savedEnv[key]
    }
    jest.restoreAllMocks()
  })

  it("goes through the global fetch when the call does not opt in", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"))

    await new ProviderFetch().for(config)("https://model.test", { method: "POST" })

    expect(fetchSpy).toHaveBeenCalledWith("https://model.test", { method: "POST" })
    expect(undiciFetch).not.toHaveBeenCalled()
    expect(Agent).not.toHaveBeenCalled()
  })

  it("goes through the extended-timeout dispatcher when the call opts in", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch")

    await new ProviderFetch().for(extendedConfig)("https://model.test", {
      method: "POST",
    })

    const dispatcher = jest.mocked(Agent).mock.instances[0]
    expect(undiciFetch).toHaveBeenCalledWith("https://model.test", {
      method: "POST",
      dispatcher,
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("applies the default timeouts, or the ones the env sets", async () => {
    process.env.LLM_FETCH_HEADERS_TIMEOUT_MS = "60000"
    process.env.LLM_FETCH_CONNECT_TIMEOUT_MS = "not-a-number"

    await new ProviderFetch().for(extendedConfig)("https://model.test")

    expect(Agent).toHaveBeenCalledWith({
      headersTimeout: 60_000,
      bodyTimeout: 30 * 60 * 1000,
      connectTimeout: 30 * 1000,
    })
  })

  it("creates one dispatcher for its lifetime", async () => {
    const providerFetch = new ProviderFetch()

    await providerFetch.for(extendedConfig)("https://model.test")
    await providerFetch.for(extendedConfig)("https://model.test")

    expect(Agent).toHaveBeenCalledTimes(1)
  })
})
