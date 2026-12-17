import { groupStreamChunksForReadability } from "./raw-stream-chunks"

describe("groupStreamChunksForReadability", () => {
  it("collapses each run of text deltas into one chunk", () => {
    expect(
      groupStreamChunksForReadability([
        { type: "text-start", id: "text-1" },
        { type: "text-delta", id: "text-1", delta: "Our plans " },
        { type: "text-delta", id: "text-1", delta: "start at 10 euros." },
        { type: "text-end", id: "text-1" },
      ]),
    ).toEqual([
      { type: "text-stream-collapsed", id: "text-1", text: "Our plans start at 10 euros." },
    ])
  })

  it("collapses tool input and reasoning deltas, keeping the extra fields of the start chunk", () => {
    expect(
      groupStreamChunksForReadability([
        { type: "reasoning-start", id: "reasoning-1" },
        { type: "reasoning-delta", id: "reasoning-1", delta: "The user asks " },
        { type: "reasoning-delta", id: "reasoning-1", delta: "for prices." },
        { type: "reasoning-end", id: "reasoning-1" },
        { type: "tool-input-start", id: "call-1", toolName: "lookup_knowledge_base" },
        { type: "tool-input-delta", id: "call-1", delta: '{"query":' },
        { type: "tool-input-delta", id: "call-1", delta: '"pricing"}' },
        { type: "tool-input-end", id: "call-1" },
      ]),
    ).toEqual([
      {
        type: "reasoning-stream-collapsed",
        id: "reasoning-1",
        text: "The user asks for prices.",
      },
      {
        type: "tool-input-stream-collapsed",
        id: "call-1",
        toolName: "lookup_knowledge_base",
        input: '{"query":"pricing"}',
      },
    ])
  })

  it("keeps the other chunks as they are, closing the run in progress first", () => {
    const finish = { type: "finish", finishReason: { unified: "stop", raw: "stop" } }
    expect(
      groupStreamChunksForReadability([
        { type: "text-start", id: "text-1" },
        { type: "text-delta", id: "text-1", delta: "Hello" },
        finish,
      ]),
    ).toEqual([{ type: "text-stream-collapsed", id: "text-1", text: "Hello" }, finish])
  })

  it("closes a run left open at the end of the chunks", () => {
    expect(
      groupStreamChunksForReadability([
        { type: "text-start", id: "text-1" },
        { type: "text-delta", id: "text-1", delta: "Hello" },
      ]),
    ).toEqual([{ type: "text-stream-collapsed", id: "text-1", text: "Hello" }])
  })

  it("starts a run for deltas that arrive without a start chunk", () => {
    expect(
      groupStreamChunksForReadability([
        { type: "text-delta", id: "text-1", delta: "Hel" },
        { type: "text-delta", id: "text-1", delta: "lo" },
      ]),
    ).toEqual([{ type: "text-stream-collapsed", id: "text-1", text: "Hello" }])
  })
})
