import { PromptConverter } from "./prompt-converter"
import { ScriptedLanguageModel } from "./scripted-language-model"
import { detectImageMediaType, type UrlDownloader } from "./url-downloader"

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])
const imageUrl = new URL("https://files.test/chart")

function converterWith(downloaded = { data: PNG_BYTES, mediaType: "application/octet-stream" }) {
  const download = jest.fn(async () => downloaded)
  return { converter: new PromptConverter({ download } as unknown as UrlDownloader), download }
}

/** A model that reads image URLs on its own host only. */
const modelReadingOwnUrls = new ScriptedLanguageModel([], "scripted-model", {
  "image/*": [/^https:\/\/storage\.test\//],
})

describe("PromptConverter", () => {
  it("puts the system prompt first and the user text in a text part", async () => {
    const { converter } = converterWith()

    const prompt = await converter.convert({
      system: "Be brief.",
      messages: [{ role: "user", text: "Hello", attachments: [] }],
      model: modelReadingOwnUrls,
    })

    expect(prompt).toEqual([
      { role: "system", content: "Be brief." },
      { role: "user", content: [{ type: "text", text: "Hello" }] },
    ])
  })

  it("keeps a URL the model reads itself", async () => {
    const { converter, download } = converterWith()
    const url = new URL("https://storage.test/chart.png")

    const prompt = await converter.convert({
      messages: [
        { role: "user", text: "Describe it", attachments: [{ type: "image", data: url }] },
      ],
      model: modelReadingOwnUrls,
    })

    expect(download).not.toHaveBeenCalled()
    expect(prompt[0]?.content).toEqual([
      { type: "text", text: "Describe it" },
      { type: "file", mediaType: "image/*", filename: undefined, data: url },
    ])
  })

  it("downloads any other URL once, and reads an image's type from its bytes", async () => {
    const { converter, download } = converterWith()
    const message = {
      role: "user" as const,
      text: "",
      attachments: [{ type: "image" as const, data: imageUrl }],
    }

    const prompt = await converter.convert({
      messages: [message, message],
      model: modelReadingOwnUrls,
    })

    expect(download).toHaveBeenCalledTimes(1)
    expect(prompt[0]?.content).toEqual([
      { type: "file", mediaType: "image/png", filename: undefined, data: PNG_BYTES },
    ])
  })

  it("replays the assistant's parts with what the provider attached to them", async () => {
    const { converter } = converterWith()
    const signature = { vertex: { thoughtSignature: "sig" } }

    const prompt = await converter.convert({
      messages: [
        {
          role: "assistant",
          parts: [
            { type: "text", text: "", providerMetadata: undefined },
            { type: "reasoning", text: "Look it up.", providerMetadata: signature },
            {
              type: "tool-call",
              call: { id: "call-1", toolName: "searchDocs", input: { query: "plans" } },
            },
          ],
        },
      ],
      model: modelReadingOwnUrls,
    })

    expect(prompt[0]).toEqual({
      role: "assistant",
      content: [
        { type: "reasoning", text: "Look it up.", providerOptions: signature },
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "searchDocs",
          input: { query: "plans" },
          providerOptions: undefined,
        },
      ],
    })
  })

  it("sends the tool results of one step in one message, as text, JSON or error", async () => {
    const { converter } = converterWith()

    const prompt = await converter.convert({
      messages: [
        {
          role: "tool",
          results: [{ callId: "1", toolName: "a", output: "found", isError: false }],
        },
        {
          role: "tool",
          results: [
            { callId: "2", toolName: "b", output: { count: 2 }, isError: false },
            { callId: "3", toolName: "c", output: new Error("Timed out"), isError: true },
          ],
        },
      ],
      model: modelReadingOwnUrls,
    })

    expect(prompt).toHaveLength(1)
    expect(prompt[0]?.content).toEqual([
      {
        type: "tool-result",
        toolCallId: "1",
        toolName: "a",
        output: { type: "text", value: "found" },
      },
      {
        type: "tool-result",
        toolCallId: "2",
        toolName: "b",
        output: { type: "json", value: { count: 2 } },
      },
      {
        type: "tool-result",
        toolCallId: "3",
        toolName: "c",
        output: { type: "error-text", value: "Timed out" },
      },
    ])
  })
})

describe("PromptConverter with bytes", () => {
  it("sends the bytes of an attachment as they are, with the type read from them", async () => {
    const { converter, download } = converterWith()

    const prompt = await converter.convert({
      messages: [
        { role: "user", text: "Read it", attachments: [{ type: "image", data: PNG_BYTES }] },
      ],
      model: modelReadingOwnUrls,
    })

    expect(download).not.toHaveBeenCalled()
    expect(prompt[0]?.content).toEqual([
      { type: "text", text: "Read it" },
      { type: "file", mediaType: "image/png", filename: undefined, data: PNG_BYTES },
    ])
  })

  it("sends the output a tool shaped for the model", async () => {
    const { converter } = converterWith()
    const modelOutput = { type: "content" as const, value: [{ type: "text" as const, text: "42" }] }

    const prompt = await converter.convert({
      messages: [
        {
          role: "tool",
          results: [
            { callId: "1", toolName: "a", output: { raw: true }, isError: false, modelOutput },
          ],
        },
      ],
      model: modelReadingOwnUrls,
    })

    expect(prompt[0]?.content).toEqual([
      { type: "tool-result", toolCallId: "1", toolName: "a", output: modelOutput },
    ])
  })
})

describe("detectImageMediaType", () => {
  it.each([
    ["image/png", [0x89, 0x50, 0x4e, 0x47]],
    ["image/jpeg", [0xff, 0xd8, 0xff]],
    ["image/gif", [0x47, 0x49, 0x46, 0x38]],
    ["image/webp", [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]],
  ])("reads %s", (mediaType, bytes) => {
    expect(detectImageMediaType(new Uint8Array(bytes))).toBe(mediaType)
  })

  it("knows no other format", () => {
    expect(detectImageMediaType(new Uint8Array([1, 2, 3]))).toBeUndefined()
  })
})
