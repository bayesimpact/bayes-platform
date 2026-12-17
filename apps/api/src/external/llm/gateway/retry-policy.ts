import { APICallError } from "@ai-sdk/provider"
import { context, trace } from "@opentelemetry/api"
import type { ModelTarget } from "./model-target"

/** How long to wait, in milliseconds. Replaced in the tests. */
export type Wait = (ms: number) => Promise<void>

const defaultWait: Wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Calls the model, and calls it again when an attempt fails and the policy allows it. */
export interface RetryPolicy {
  run<T>(attempt: (target: ModelTarget) => Promise<T>): Promise<T>
}

/** All the attempts of a call failed. The last error is the cause. */
export class RetriesExhaustedError extends Error {
  readonly name = "RetriesExhaustedError"

  constructor(readonly errors: readonly unknown[]) {
    const lastError = errors.at(-1)
    super(
      `Failed after ${errors.length} attempts. Last error: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`,
      { cause: lastError },
    )
  }
}

/** Every error reachable from `error` through `cause` and `errors`. */
export function flattenErrorGraph(error: unknown, seen = new Set<unknown>()): unknown[] {
  if (error === null || typeof error !== "object" || seen.has(error)) return []
  seen.add(error)
  const reachable: unknown[] = [error]
  const { errors, cause } = error as { errors?: unknown; cause?: unknown }
  if (Array.isArray(errors)) {
    for (const nestedError of errors) reachable.push(...flattenErrorGraph(nestedError, seen))
  }
  reachable.push(...flattenErrorGraph(cause, seen))
  return reachable
}

/** One attempt, no retry. */
export class NoRetry implements RetryPolicy {
  constructor(private readonly target: ModelTarget) {}

  run<T>(attempt: (target: ModelTarget) => Promise<T>): Promise<T> {
    return attempt(this.target)
  }
}

/** The wait the provider asks for (`retry-after-ms`, `retry-after`), when it is reasonable. */
function retryDelayMs(error: unknown, exponentialDelayMs: number): number {
  const headers = APICallError.isInstance(error)
    ? error.responseHeaders
    : APICallError.isInstance((error as { cause?: unknown })?.cause)
      ? ((error as { cause: APICallError }).cause.responseHeaders ?? undefined)
      : undefined
  if (!headers) return exponentialDelayMs
  let ms: number | undefined
  const retryAfterMs = headers["retry-after-ms"]
  if (retryAfterMs) {
    const parsed = Number.parseFloat(retryAfterMs)
    if (!Number.isNaN(parsed)) ms = parsed
  }
  const retryAfter = headers["retry-after"]
  if (retryAfter && ms === undefined) {
    const seconds = Number.parseFloat(retryAfter)
    ms = Number.isNaN(seconds) ? Date.parse(retryAfter) - Date.now() : seconds * 1000
  }
  if (ms !== undefined && !Number.isNaN(ms) && ms >= 0 && (ms < 60_000 || ms < exponentialDelayMs))
    return ms
  return exponentialDelayMs
}

/**
 * Retries the errors the provider marks as retryable (a 5xx, a 429), waiting
 * twice as long each time, or as long as the provider asks. It is what the
 * AI SDK did by default, with the same numbers: 2 retries, 2 s then 4 s.
 */
export class BackoffRetry implements RetryPolicy {
  private readonly maxRetries: number
  private readonly initialDelayMs: number
  private readonly wait: Wait

  constructor(
    private readonly target: ModelTarget,
    {
      maxRetries = 2,
      initialDelayMs = 2000,
      wait = defaultWait,
    }: { maxRetries?: number; initialDelayMs?: number; wait?: Wait } = {},
  ) {
    this.maxRetries = maxRetries
    this.initialDelayMs = initialDelayMs
    this.wait = wait
  }

  async run<T>(attempt: (target: ModelTarget) => Promise<T>): Promise<T> {
    const errors: unknown[] = []
    let delayMs = this.initialDelayMs
    for (;;) {
      try {
        return await attempt(this.target)
      } catch (error) {
        if (this.maxRetries === 0) throw error
        errors.push(error)
        const retryable = APICallError.isInstance(error) && error.isRetryable
        if (!retryable || errors.length > this.maxRetries) {
          if (errors.length === 1) throw error
          throw new RetriesExhaustedError(errors)
        }
        await this.wait(retryDelayMs(error, delayMs))
        delayMs *= 2
      }
    }
  }
}

const CLIENT_TIMEOUT_ERROR_CODES = ["UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]
const CONNECT_TIMEOUT_ERROR_CODES = ["UND_ERR_CONNECT_TIMEOUT"]

type RetryDecision =
  | { retry: true; reason: "CONNECT_TIMEOUT" | "CLIENT_TIMEOUT" | "ERROR_429"; delayMs: number }
  | { retry: false }

function hasErrorCode(error: unknown, codes: string[]): boolean {
  const { code } = (error ?? {}) as { code?: unknown }
  return typeof code === "string" && codes.includes(code)
}

/**
 * The errors worth retrying: a connection or a response that timed out, and a
 * 429 (the provider has no capacity left, which is how a flex call fails on
 * both Vertex AI and OpenAI). Anything else (a 400, an invalid output) would
 * fail the same way again.
 */
function decideRetry(error: unknown, random: () => number): RetryDecision {
  const randomDelay = (minMs: number, maxMs: number) =>
    Math.floor(random() * (maxMs - minMs)) + minMs
  const allErrors = flattenErrorGraph(error)
  if (allErrors.some((nested) => hasErrorCode(nested, CONNECT_TIMEOUT_ERROR_CODES)))
    return { retry: true, reason: "CONNECT_TIMEOUT", delayMs: randomDelay(2000, 10000) }
  if (allErrors.some((nested) => hasErrorCode(nested, CLIENT_TIMEOUT_ERROR_CODES)))
    return { retry: true, reason: "CLIENT_TIMEOUT", delayMs: randomDelay(200, 5000) }
  if (allErrors.some((nested) => APICallError.isInstance(nested) && nested.statusCode === 429))
    return { retry: true, reason: "ERROR_429", delayMs: randomDelay(2000, 10000) }
  return { retry: false }
}

/**
 * Retries only the errors worth retrying (see {@link decideRetry}), with a
 * random wait between attempts, for the calls that ask for it. A flex call
 * with no capacity left after its retries runs once on the standard tier when
 * it has a fallback. Each retry is an event on the active span.
 */
export class SpecificErrorsRetry implements RetryPolicy {
  private readonly wait: Wait
  private readonly random: () => number

  constructor(
    private readonly options: {
      target: ModelTarget
      retries: number
      /** Set on a flex call. `fallback` is the same call on the standard tier, when allowed. */
      flex?: { fallback?: ModelTarget }
      /** Names the call in the span events: its origin, model and service tier. */
      label: string
      wait?: Wait
      random?: () => number
    },
  ) {
    this.wait = options.wait ?? defaultWait
    this.random = options.random ?? Math.random
  }

  async run<T>(attempt: (target: ModelTarget) => Promise<T>): Promise<T> {
    const { target, retries, flex, label } = this.options
    const maxAttempts = 1 + retries
    let lastError: unknown
    for (let attemptNumber = 1; attemptNumber <= maxAttempts; attemptNumber++) {
      try {
        return await attempt(target)
      } catch (error) {
        const decision = decideRetry(error, this.random)
        if (!decision.retry) throw error
        lastError = error
        const isLastAttempt = attemptNumber === maxAttempts
        this.addEvent("retry", {
          "retry.reason": decision.reason,
          "retry.attempt": `current attempt ${attemptNumber}/${maxAttempts}`,
          "retry.message": `${label} : ${isLastAttempt ? "retry limit reached, finishing process" : "retrying"}`,
        })
        if (!isLastAttempt) await this.wait(decision.delayMs)
      }
    }

    if (flex) {
      if (!flex.fallback) {
        this.addEvent("retry-info", {
          "retry-info.message": `${label} : no fallback to standard-tier set, returning error after ${maxAttempts} attempt(s)`,
        })
        throw lastError
      }
      this.addEvent("retry-info", {
        "retry-info.message": `${label} : no flex capacity after ${maxAttempts} attempt(s), falling back to the standard tier with no retry`,
      })
      await this.wait(Math.floor(this.random() * 4000) + 1000)
      return attempt(flex.fallback)
    }
    this.addEvent("retry-info", {
      "retry-info.message": `${label} : returning error after ${maxAttempts} attempt(s)`,
    })
    throw lastError
  }

  private addEvent(name: string, attributes: Record<string, string>): void {
    trace.getSpan(context.active())?.addEvent(name, attributes)
  }
}
