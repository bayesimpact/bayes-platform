import type {
  LanguageModelV3,
  LanguageModelV3Content,
  LanguageModelV3StreamPart,
} from "@ai-sdk/provider"
import { z } from "zod"
import {
  type ModelResult,
  type ModelStreamEvent,
  ObjectSchema,
  StructuredOutputError,
} from "@/external/llm/harness"
import { LEAKED_PSEUDO_CALL } from "@/external/llm/harness/leaked-tool-call.fixtures"
import { AiSdkModelGateway, readJsonObject } from "./ai-sdk-model-gateway"
import { NoRetry } from "./retry-policy"
import { type ScriptedCall, ScriptedLanguageModel } from "./scripted-language-model"

function gatewayFor(script: ScriptedCall[], { strictTools = false } = {}) {
  const model = new ScriptedLanguageModel(script)
  const gateway = new AiSdkModelGateway({
    retryPolicy: new NoRetry({ model, temperature: 0.2 }),
    strictTools,
  })
  return { model, gateway }
}

async function drain(events: AsyncIterable<ModelStreamEvent>) {
  const collected: ModelStreamEvent[] = []
  for await (const event of events) collected.push(event)
  const finish = collected.at(-1)
  if (finish?.type !== "finish") throw new Error("The stream did not finish")
  return { events: collected.slice(0, -1), result: finish.result as ModelResult }
}

const textOf = (events: ModelStreamEvent[]) =>
  events.map((event) => (event.type === "text" ? event.text : "")).join("")

const question = { role: "user" as const, text: "What are your plans?", attachments: [] }

const LEAKED_CALL_TEXT = "Done.\n\n<call:default_api:notify_operator{severity:high}/>"
const LONG_ANSWER =
  "Our plans start at 10 euros a month, with a yearly discount for teams of five or more. "
const NO_USAGE = {
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
}

/** A model that answers with these exact parts, as a provider sends them. */
function rawModel({
  content = [],
  chunks = [],
}: {
  content?: LanguageModelV3Content[]
  chunks?: LanguageModelV3StreamPart[]
}): LanguageModelV3 {
  return {
    specificationVersion: "v3",
    provider: "raw",
    modelId: "raw-model",
    supportedUrls: {},
    doGenerate: async () => ({
      content,
      finishReason: { unified: "stop", raw: undefined },
      usage: NO_USAGE,
      warnings: [],
      request: { body: '{"messages":[]}' },
      response: { id: "response-1", body: { id: "raw-1" } },
    }),
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(chunk)
          controller.close()
        },
      }),
      request: { body: '{"messages":[]}' },
    }),
  }
}

const rawGateway = (model: LanguageModelV3) =>
  new AiSdkModelGateway({ retryPolicy: new NoRetry({ model }) })

/** `text` in deltas of `size` characters, as a provider streams it. */
function textChunks(
  text: string,
  { size = 7, start = true, end = true } = {},
): LanguageModelV3StreamPart[] {
  const deltas: LanguageModelV3StreamPart[] = []
  for (let index = 0; index < text.length; index += size) {
    deltas.push({ type: "text-delta", id: "text-1", delta: text.slice(index, index + size) })
  }
  return [
    ...(start ? [{ type: "text-start" as const, id: "text-1" }] : []),
    ...deltas,
    ...(end ? [{ type: "text-end" as const, id: "text-1" }] : []),
    { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: NO_USAGE },
  ]
}

describe("AiSdkModelGateway", () => {
  describe("streamStep", () => {
    it("streams the text and returns the answer with its usage", async () => {
      const { gateway } = gatewayFor([
        { text: ["Our plans ", "start at 10 euros."], usage: { inputTokens: 12, outputTokens: 6 } },
      ])

      const { events, result } = await drain(
        gateway.streamStep({ system: "Be brief.", messages: [question] }),
      )

      // The text is cleaned as it streams: a short answer comes out in one piece.
      expect(textOf(events)).toBe("Our plans start at 10 euros.")
      expect(result.parts).toEqual([
        { type: "text", text: "Our plans start at 10 euros.", providerMetadata: undefined },
      ])
      expect(result.finishReason).toBe("stop")
      expect(result.usage).toMatchObject({ inputTokens: 12, outputTokens: 6, totalTokens: 18 })
    })

    it("sends the system prompt, the messages, the settings and the tools", async () => {
      const { model, gateway } = gatewayFor([{ text: "Hello" }], { strictTools: true })

      await drain(
        gateway.streamStep({
          system: "Be brief.",
          messages: [question],
          maxOutputTokens: 100,
          tools: [
            {
              name: "searchDocs",
              description: "Searches the documents",
              inputSchema: ObjectSchema.zod(z.object({ query: z.string() })),
            },
          ],
        }),
      )

      const [call] = model.calls
      expect(call?.prompt).toEqual([
        { role: "system", content: "Be brief." },
        { role: "user", content: [{ type: "text", text: "What are your plans?" }] },
      ])
      expect(call?.temperature).toBe(0.2)
      expect(call?.maxOutputTokens).toBe(100)
      expect(call?.toolChoice).toEqual({ type: "auto" })
      expect(call?.tools).toEqual([
        expect.objectContaining({
          type: "function",
          name: "searchDocs",
          strict: true,
          inputSchema: expect.objectContaining({
            type: "object",
            properties: { query: { type: "string" } },
          }),
        }),
      ])
    })

    it("returns the tool calls with their raw arguments", async () => {
      const { gateway } = gatewayFor([
        { toolCalls: [{ toolName: "searchDocs", input: { query: "plans" } }] },
      ])

      const { events, result } = await drain(gateway.streamStep({ messages: [question] }))

      expect(events).toEqual([
        {
          type: "tool-call",
          callId: "call-1",
          toolName: "searchDocs",
          rawInput: '{"query":"plans"}',
        },
      ])
      expect(result.finishReason).toBe("tool-calls")
      expect(result.parts).toEqual([
        expect.objectContaining({ type: "tool-call", callId: "call-1", toolName: "searchDocs" }),
      ])
    })

    it("cleans a leaked tool call and keeps the original text in the raw exchange", async () => {
      const answer = "Here is the summary you asked for. "
      const { gateway } = gatewayFor([{ text: [answer, LEAKED_PSEUDO_CALL] }])

      const { events, result } = await drain(gateway.streamStep({ messages: [question] }))

      expect(textOf(events)).not.toContain("default_api")
      expect(result.raw.strippedResponse).not.toContain("default_api")
      expect(result.raw.response).toContain("default_api")
      expect(result.leakedToolCalls).toHaveLength(1)
    })

    it("cleans a verbalized tool call split across many deltas", async () => {
      const gateway = rawGateway(
        rawModel({ chunks: textChunks(`${LONG_ANSWER}${LEAKED_CALL_TEXT}`) }),
      )

      const { events, result } = await drain(gateway.streamStep({ messages: [question] }))

      expect(textOf(events)).toContain("Our plans start at 10 euros a month")
      expect(textOf(events)).not.toContain("<call:")
      expect(result.leakedToolCalls.map((leakedCall) => leakedCall.name)).toEqual([
        "notify_operator",
      ])
      expect(JSON.parse(result.raw.response)).toEqual([
        { type: "text-stream-collapsed", id: "text-1", text: `${LONG_ANSWER}${LEAKED_CALL_TEXT}` },
        { type: "finish", finishReason: { unified: "stop" }, usage: NO_USAGE },
      ])
      expect(result.raw.strippedResponse).not.toContain("<call:")
    })

    it("cleans deltas that arrive without a text-start", async () => {
      const gateway = rawGateway(
        rawModel({ chunks: textChunks(`${LONG_ANSWER}${LEAKED_CALL_TEXT}`, { start: false }) }),
      )

      const { events } = await drain(gateway.streamStep({ messages: [question] }))

      expect(textOf(events)).toContain("Our plans start at 10 euros a month")
      expect(textOf(events)).not.toContain("<call:")
    })

    it("releases the text held back when the stream ends without a text-end", async () => {
      const gateway = rawGateway(
        rawModel({ chunks: textChunks(`${LONG_ANSWER}Thanks.`, { start: false, end: false }) }),
      )

      const { events } = await drain(gateway.streamStep({ messages: [question] }))

      expect(textOf(events)).toBe(`${LONG_ANSWER}Thanks.`)
    })

    it("emits a tool call the provider dropped for malformed arguments", async () => {
      const gateway = rawGateway(
        rawModel({
          chunks: [
            { type: "tool-input-start", id: "call-1", toolName: "record_answer" },
            { type: "tool-input-delta", id: "call-1", delta: '{"answer": "Yes"Yes"}' },
            {
              type: "finish",
              finishReason: { unified: "tool-calls", raw: undefined },
              usage: NO_USAGE,
            },
          ],
        }),
      )

      const { events, result } = await drain(gateway.streamStep({ messages: [question] }))

      expect(events).toEqual([
        {
          type: "tool-call",
          callId: "call-1",
          toolName: "record_answer",
          rawInput: '{"answer": "Yes"Yes"}',
        },
      ])
      expect(result.recoveredUnfinishedToolCalls).toEqual(["record_answer"])
    })

    it("keeps the request the model sent", async () => {
      const { gateway } = gatewayFor([{ text: "Hello" }])

      const { result } = await drain(gateway.streamStep({ messages: [question] }))

      expect(JSON.parse(result.raw.request ?? "{}").prompt).toHaveLength(1)
    })

    it("fails with the error the model failed with", async () => {
      const { gateway } = gatewayFor([new Error("Service unavailable")])

      await expect(drain(gateway.streamStep({ messages: [question] }))).rejects.toThrow(
        "Service unavailable",
      )
    })
  })

  describe("generate", () => {
    it("returns the answer and its reasoning", async () => {
      const { gateway } = gatewayFor([
        { reasoning: "The user asks for prices.", text: "From 10 euros." },
      ])

      const result = await gateway.generate({ messages: [question] })

      expect(result.parts.map((part) => part.type)).toEqual(["reasoning", "text"])
      expect(result.leakedToolCalls).toEqual([])
    })

    it("cleans the text the model wrote and keeps the other parts", async () => {
      const gateway = rawGateway(
        rawModel({
          content: [
            {
              type: "text",
              text: "<|channel>thought Plan the answer<channel|>Our plans start at 10.",
            },
            { type: "tool-call", toolCallId: "call-1", toolName: "lookup", input: "{}" },
          ],
        }),
      )

      const result = await gateway.generate({ messages: [question] })

      expect(result.parts).toEqual([
        { type: "text", text: "Our plans start at 10." },
        expect.objectContaining({ type: "tool-call", callId: "call-1", rawInput: "{}" }),
      ])
      expect(result.raw).toEqual({
        request: '{"messages":[]}',
        response: '{"id":"raw-1"}',
        strippedResponse: "Our plans start at 10.",
      })
    })

    it("keeps no cleaned text when there was nothing to clean", async () => {
      const gateway = rawGateway(rawModel({ content: [{ type: "text", text: "Hello" }] }))

      const result = await gateway.generate({ messages: [question] })

      expect(result.raw.strippedResponse).toBeUndefined()
    })

    it("finds the tool calls the model verbalized in its text", async () => {
      const gateway = rawGateway(rawModel({ content: [{ type: "text", text: LEAKED_CALL_TEXT }] }))

      const result = await gateway.generate({ messages: [question] })

      expect(result.leakedToolCalls.map((leakedCall) => leakedCall.name)).toEqual([
        "notify_operator",
      ])
      expect(JSON.stringify(result.parts)).not.toContain("<call:")
    })
  })

  describe("generateObject", () => {
    const schema = ObjectSchema.zod(z.object({ title: z.string(), summary: z.string() }))

    it("asks for JSON and returns the parsed object", async () => {
      const { model, gateway } = gatewayFor([
        { text: '{"title":"Plans","summary":"From 10 euros."}' },
      ])

      const result = await gateway.generateObject({ messages: [question], schema })

      expect(result.object).toEqual({ title: "Plans", summary: "From 10 euros." })
      expect(model.calls[0]?.responseFormat).toEqual({
        type: "json",
        schema: expect.objectContaining({ type: "object" }),
      })
    })

    it("fails with invalid_json when the model writes no JSON", async () => {
      const { gateway } = gatewayFor([{ text: "Sorry, I cannot." }])

      await expect(gateway.generateObject({ messages: [question], schema })).rejects.toMatchObject({
        name: "StructuredOutputError",
        reason: "invalid_json",
        text: "Sorry, I cannot.",
      })
    })

    it("reads an object the model wrapped in a code fence", async () => {
      const { gateway } = gatewayFor([
        { text: '```json\n{"title":"Plans","summary":"From 10 euros."}\n```' },
      ])

      const result = await gateway.generateObject({ messages: [question], schema })

      expect(result.object).toEqual({ title: "Plans", summary: "From 10 euros." })
    })

    it("fails with schema_mismatch when the object does not fit", async () => {
      const { gateway } = gatewayFor([{ text: '{"title":"Plans"}' }])

      const failure = gateway.generateObject({ messages: [question], schema })

      await expect(failure).rejects.toBeInstanceOf(StructuredOutputError)
      await expect(failure).rejects.toMatchObject({ reason: "schema_mismatch" })
    })
  })
})

describe("readJsonObject", () => {
  it("parses a bare JSON object", () => {
    expect(readJsonObject('{"title":"Plans"}')).toEqual({ title: "Plans" })
  })

  it("parses an object surrounded by a sentence", () => {
    expect(readJsonObject('Here it is: {"title":"Plans"} Hope it helps.')).toEqual({
      title: "Plans",
    })
  })

  it("fails with invalid_json when the braces hold no valid JSON", () => {
    expect(() => readJsonObject("{title: Plans}")).toThrow(StructuredOutputError)
  })
})
