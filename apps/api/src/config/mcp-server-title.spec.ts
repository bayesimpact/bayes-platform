import { configServiceWith } from "@/common/test/config-service-with"
import { getMcpServerTitle as getMcpServerTitleFrom } from "./mcp-server-title"

const getMcpServerTitle = (env: Record<string, string | undefined>) =>
  getMcpServerTitleFrom(configServiceWith(env))

describe("getMcpServerTitle", () => {
  it("uses MCP_SERVER_TITLE", () => {
    expect(getMcpServerTitle({ MCP_SERVER_TITLE: " My platform " })).toBe("My platform")
  })

  it("falls back to a neutral title", () => {
    expect(getMcpServerTitle({})).toBe("Agent platform")
    expect(getMcpServerTitle({ MCP_SERVER_TITLE: "  " })).toBe("Agent platform")
  })
})
