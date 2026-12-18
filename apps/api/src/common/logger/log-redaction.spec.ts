import { redactUrl } from "./log-redaction"

describe("redactUrl", () => {
  it("hides the message of the public chat v1 GET stream", () => {
    expect(
      redactUrl(
        "/public/v1/agents/token-1/sessions/session-1/messages/stream?q=%7B%22payload%22%7D",
      ),
    ).toBe("/public/v1/agents/token-1/sessions/session-1/messages/stream?q=[redacted]")
  })

  it("hides credentials and keeps the other parameters", () => {
    expect(redactUrl("/oauth/callback?code=one-time-code&state=abc")).toBe(
      "/oauth/callback?code=[redacted]&state=abc",
    )
  })

  it("leaves a URL without a query string as it is", () => {
    expect(redactUrl("/api/agents")).toBe("/api/agents")
  })

  // The fields whose value must never reach the logs. Taking one out of the list fails here.
  const redactedFields = [
    "access_token",
    "client_secret",
    "code",
    "code_verifier",
    "password",
    "q",
    "refresh_token",
    "token",
  ]

  it.each(redactedFields)("hides the value of %s", (field) => {
    const url = `/api/example?state=abc&${field}=fictitious-value`
    expect(redactUrl(url)).toBe(`/api/example?state=abc&${field}=[redacted]`)
  })

  it("hides a field whose name is percent-encoded", () => {
    expect(redactUrl("/api/example?%71=fictitious-value")).toBe("/api/example?%71=[redacted]")
  })

  it("keeps a parameter whose name cannot be decoded, and still hides the others", () => {
    expect(redactUrl("/api/example?%E0%A4%A=abc&token=fictitious-value")).toBe(
      "/api/example?%E0%A4%A=abc&token=[redacted]",
    )
  })
})
