import { z } from "zod"
import {
  type ModelResult,
  type ModelStreamEvent,
  ObjectSchema,
  StructuredOutputError,
} from "@/external/llm/harness"
import { LEAKED_PSEUDO_CALL } from "@/external/llm/harness/leaked-tool-call.fixtures"
import { AiSdkModelGateway } from "./ai-sdk-model-gateway"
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

    it("fails with schema_mismatch when the object does not fit", async () => {
      const { gateway } = gatewayFor([{ text: '{"title":"Plans"}' }])

      const failure = gateway.generateObject({ messages: [question], schema })

      await expect(failure).rejects.toBeInstanceOf(StructuredOutputError)
      await expect(failure).rejects.toMatchObject({ reason: "schema_mismatch" })
    })
  })
})
