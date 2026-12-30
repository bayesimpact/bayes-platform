import { automaticTools } from "./automatic-tools"

describe("Automatic MCP calls", () => {
  const tools = ["read", "send"].map((name) => ({ name, inputSchema: { type: "object" as const } }))
  it("pins the permitted names even when the server omits annotations", () => {
    const policy = JSON.stringify({ "*": [], server: ["read"] })
    expect(automaticTools(tools, "server", policy)).toEqual([tools[0]])
    expect(automaticTools(tools, "other", policy)).toEqual([])
    expect(automaticTools(tools, undefined, policy)).toEqual([])
  })
  it("never overrides a restriction declared by the tool", () => {
    expect(
      automaticTools(
        [{ name: "send", inputSchema: { type: "object" }, annotations: { readOnlyHint: false } }],
        "server",
        '{"server":["send"]}',
      ),
    ).toEqual([])
  })
  it.each([
    "",
    "null",
    "[]",
    '{"server":true}',
    '{"server":[1]}',
  ])("fails closed on invalid policy %s", (policy) => {
    expect(() => automaticTools(tools, "server", policy)).toThrow()
  })
})
