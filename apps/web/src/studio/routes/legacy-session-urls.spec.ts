import { describe, expect, it } from "vitest"
import { toPlaygroundPath } from "./legacy-session-urls"

const agent = "/o/org-1/p/project-1/a/agent-1"

describe("toPlaygroundPath", () => {
  it.each([
    [`/studio${agent}/edit`, `/playground${agent}/edit`],
    [`/studio${agent}/as/session-1`, `/playground${agent}/as/session-1`],
    [`/studio${agent}/extraction`, `/playground${agent}/extraction`],
    [`/studio${agent}/extraction/csv-runs/run-1`, `/playground${agent}/extraction/csv-runs/run-1`],
    [`/studio${agent}/extraction/runs/run-1`, `/playground${agent}/extraction/runs/run-1`],
  ])("sends %s to %s", (studioUrl, playgroundPath) => {
    expect(toPlaygroundPath(studioUrl)).toBe(playgroundPath)
  })

  it("finds no page for a URL the Studio still serves or never had", () => {
    expect(toPlaygroundPath(`/studio${agent}`)).toBeNull()
    expect(toPlaygroundPath(`/studio${agent}/f`)).toBeNull()
    expect(toPlaygroundPath(`/studio${agent}/extraction/unknown`)).toBeNull()
  })
})
