import { mcpAppFailureCauseOf } from "./mcp-app-failure-cause"

describe("mcpAppFailureCauseOf", () => {
  it.each([
    [{ step: "configuration", isOnline: true }, "configuration"],
    [{ step: "app", isOnline: true }, "app_failure"],
    // An app that fails once the sandbox runs is the app's, whatever the network says since.
    [{ step: "app", isOnline: false }, "app_failure"],
    [{ step: "sandbox", isOnline: false, probe: "no_answer" }, "offline"],
    [{ step: "sandbox", isOnline: true, probe: "other_answer" }, "proxy_interception"],
    [{ step: "sandbox", isOnline: true, probe: "no_answer" }, "domain_unreachable"],
    [{ step: "sandbox", isOnline: true, probe: "sandbox_page" }, "unknown"],
    [{ step: "sandbox", isOnline: true }, "unknown"],
  ] as const)("reads %j as %s", (signals, cause) => {
    expect(mcpAppFailureCauseOf(signals)).toBe(cause)
  })
})
