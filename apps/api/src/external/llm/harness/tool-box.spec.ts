import { ObjectSchema } from "./object-schema"
import type { Tool, ToolRole } from "./tool"
import { ToolBox } from "./tool-box"

const tool = (name: string, role: ToolRole = "roundTrip"): Tool => ({
  name,
  role,
  description: `The ${name} tool`,
  inputSchema: ObjectSchema.json({ type: "object" }),
  execute: async () => "done",
})

describe("ToolBox", () => {
  it("finds a tool by name", () => {
    const lookup = tool("lookup")
    const toolBox = new ToolBox([lookup, tool("sources", "fireAndForget")])
    expect(toolBox.find("lookup")).toBe(lookup)
    expect(toolBox.find("missing")).toBeUndefined()
    expect(toolBox.names).toEqual(["lookup", "sources"])
    expect(toolBox.isEmpty).toBe(false)
    expect(new ToolBox().isEmpty).toBe(true)
  })

  it("lists the names of the tools of a role", () => {
    const toolBox = new ToolBox([
      tool("lookup"),
      tool("sources", "fireAndForget"),
      tool("surfaceResources", "fireAndForget"),
      tool("handOver", "terminal"),
    ])
    expect(toolBox.namesWithRole("fireAndForget")).toEqual(["sources", "surfaceResources"])
    expect(toolBox.namesWithRole("terminal")).toEqual(["handOver"])
  })

  it("refuses two tools with the same name", () => {
    expect(() => new ToolBox([tool("lookup"), tool("lookup")])).toThrow(
      'Two tools are named "lookup"',
    )
  })
})
