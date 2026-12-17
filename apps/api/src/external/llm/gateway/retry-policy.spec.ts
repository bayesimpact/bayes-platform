import { APICallError } from "@ai-sdk/provider"
import {
  BackoffRetry,
  flattenErrorGraph,
  NoRetry,
  RetriesExhaustedError,
  SpecificErrorsRetry,
} from "./retry-policy"
import { ScriptedLanguageModel } from "./scripted-language-model"

const target = { model: new ScriptedLanguageModel([]) }
const fallback = { model: new ScriptedLanguageModel([], "fallback-model") }

function apiError(statusCode: number, responseHeaders?: Record<string, string>) {
  return new APICallError({
    message: `HTTP ${statusCode}`,
    url: "https://model.test",
    requestBodyValues: {},
    statusCode,
    responseHeaders,
  })
}

function withCode(code: string) {
  return Object.assign(new Error(code), { code })
}

/** An attempt that fails with `errors` in turn, then answers "ok". */
function failingWith(...errors: unknown[]) {
  const targets: unknown[] = []
  const attempt = jest.fn(async (attemptTarget: unknown) => {
    targets.push(attemptTarget)
    const error = errors.shift()
    if (error) throw error
    return "ok"
  })
  return { attempt, targets }
}

describe("NoRetry", () => {
  it("runs once on its target", async () => {
    const { attempt } = failingWith(apiError(503))
    await expect(new NoRetry(target).run(attempt)).rejects.toThrow("HTTP 503")
    expect(attempt).toHaveBeenCalledTimes(1)
  })
})

describe("BackoffRetry", () => {
  it("retries a retryable error twice, waiting 2 s then 4 s", async () => {
    const wait = jest.fn(async () => {})
    const { attempt } = failingWith(apiError(503), apiError(503))

    await expect(new BackoffRetry(target, { wait }).run(attempt)).resolves.toBe("ok")

    expect(wait.mock.calls).toEqual([[2000], [4000]])
  })

  it("waits as long as the provider asks", async () => {
    const wait = jest.fn(async () => {})
    const { attempt } = failingWith(apiError(429, { "retry-after": "3" }))

    await new BackoffRetry(target, { wait }).run(attempt)

    expect(wait).toHaveBeenCalledWith(3000)
  })

  it("rethrows an error that is not retryable at once", async () => {
    const { attempt } = failingWith(apiError(400))
    await expect(new BackoffRetry(target, { wait: async () => {} }).run(attempt)).rejects.toThrow(
      "HTTP 400",
    )
    expect(attempt).toHaveBeenCalledTimes(1)
  })

  it("gives up after the retries, with every error", async () => {
    const { attempt } = failingWith(apiError(503), apiError(503), apiError(503))

    const failure = new BackoffRetry(target, { wait: async () => {} }).run(attempt)

    await expect(failure).rejects.toBeInstanceOf(RetriesExhaustedError)
    await expect(failure).rejects.toMatchObject({ errors: expect.any(Array) })
    expect(attempt).toHaveBeenCalledTimes(3)
  })

  it("rethrows the error itself when it has no retries", async () => {
    const { attempt } = failingWith(apiError(503))
    await expect(new BackoffRetry(target, { maxRetries: 0 }).run(attempt)).rejects.toThrow(
      "HTTP 503",
    )
  })
})

describe("SpecificErrorsRetry", () => {
  const options = { target, retries: 2, label: "test", wait: async () => {}, random: () => 0 }

  it.each([
    ["a connection timeout", withCode("UND_ERR_CONNECT_TIMEOUT")],
    [
      "a response timeout",
      new Error("fetch failed", { cause: withCode("UND_ERR_HEADERS_TIMEOUT") }),
    ],
    ["a 429", apiError(429)],
  ])("retries %s", async (_name, error) => {
    const { attempt } = failingWith(error)
    await expect(new SpecificErrorsRetry(options).run(attempt)).resolves.toBe("ok")
    expect(attempt).toHaveBeenCalledTimes(2)
  })

  it("does not retry another error", async () => {
    const { attempt } = failingWith(apiError(503))
    await expect(new SpecificErrorsRetry(options).run(attempt)).rejects.toThrow("HTTP 503")
    expect(attempt).toHaveBeenCalledTimes(1)
  })

  it("rethrows the last error after the retries", async () => {
    const { attempt } = failingWith(apiError(429), apiError(429), apiError(429))
    await expect(new SpecificErrorsRetry(options).run(attempt)).rejects.toThrow("HTTP 429")
    expect(attempt).toHaveBeenCalledTimes(3)
  })

  it("runs a flex call once on the standard tier when flex has no capacity", async () => {
    const { attempt, targets } = failingWith(apiError(429), apiError(429), apiError(429))

    await expect(
      new SpecificErrorsRetry({ ...options, flex: { fallback } }).run(attempt),
    ).resolves.toBe("ok")

    expect(targets).toEqual([target, target, target, fallback])
  })

  it("fails a flex call with no fallback", async () => {
    const { attempt } = failingWith(apiError(429), apiError(429), apiError(429))
    await expect(new SpecificErrorsRetry({ ...options, flex: {} }).run(attempt)).rejects.toThrow(
      "HTTP 429",
    )
  })
})

describe("flattenErrorGraph", () => {
  it("follows causes and grouped errors, once each", () => {
    const root = withCode("ROOT")
    const nested = withCode("NESTED")
    const wrapper = new AggregateError([root, nested], "many", { cause: root })

    expect(flattenErrorGraph(wrapper)).toEqual([wrapper, root, nested])
  })
})
