import { Agent, fetch as undiciFetch } from "undici"
import type { LLMConfig } from "@/common/interfaces/llm-provider.interface"

// Default network timeouts (ms) of the extended-timeout fetch when the
// corresponding env vars are unset. Sized for long-running calls such as
// extraction agent runs.
const DEFAULT_HEADERS_TIMEOUT_MS = 30 * 60 * 1000 // 30 minutes
const DEFAULT_BODY_TIMEOUT_MS = 30 * 60 * 1000 // 30 minutes
const DEFAULT_CONNECT_TIMEOUT_MS = 30 * 1000 // 30 seconds

function readTimeoutMs(value: string | undefined, defaultMs: number): number {
  if (!value) return defaultMs
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? defaultMs : parsed
}

/** The three network timeouts of a long call, configurable through env vars. */
export function extendedTimeoutsOptions(): {
  headersTimeout: number
  bodyTimeout: number
  connectTimeout: number
} {
  return {
    headersTimeout: readTimeoutMs(
      process.env.LLM_FETCH_HEADERS_TIMEOUT_MS,
      DEFAULT_HEADERS_TIMEOUT_MS,
    ),
    bodyTimeout: readTimeoutMs(process.env.LLM_FETCH_BODY_TIMEOUT_MS, DEFAULT_BODY_TIMEOUT_MS),
    connectTimeout: readTimeoutMs(
      process.env.LLM_FETCH_CONNECT_TIMEOUT_MS,
      DEFAULT_CONNECT_TIMEOUT_MS,
    ),
  }
}

/**
 * The fetch a call reaches its model through: the global one, or one with
 * extended network timeouts for the long-running calls that opt in with
 * `config.useExtendedTimeouts` (e.g. extraction agent runs). Every profile
 * hands one of them to the client it builds, so none of them keeps the
 * default timeouts on a long call.
 */
export class ProviderFetch {
  private extendedTimeoutsDispatcher?: Agent

  /** The global fetch, read at call time so a fetch replaced later (a test spy) is the one used. */
  readonly default: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init)

  /** The fetch with extended network timeouts, through one dispatcher for the profile's lifetime. */
  readonly extendedTimeouts: typeof globalThis.fetch = (input, init) =>
    undiciFetch(input as Parameters<typeof undiciFetch>[0], {
      ...(init as Parameters<typeof undiciFetch>[1]),
      dispatcher: this.getExtendedTimeoutsDispatcher(),
    }) as unknown as Promise<Response>

  /** The fetch for this call: with extended timeouts when it opts in. */
  for(config: LLMConfig): typeof globalThis.fetch {
    return config.useExtendedTimeouts ? this.extendedTimeouts : this.default
  }

  /** Created on first use, so a profile that never runs a long call does not hold one. */
  private getExtendedTimeoutsDispatcher(): Agent {
    this.extendedTimeoutsDispatcher ??= new Agent(extendedTimeoutsOptions())
    return this.extendedTimeoutsDispatcher
  }
}
