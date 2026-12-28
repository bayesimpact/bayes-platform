import assert from "node:assert/strict"
import test from "node:test"
import { inspectPage, inspectTab } from "./inspect.mjs"

const profile = {
  origin: "https://example.org",
  path: "/appointments",
  signals: [["date", "choose a date"]],
}
test("requires a grant on the active tab and the exact origin", async () => {
  for (const tab of [
    { id: 1 },
    { id: 2, url: profile.origin },
    { id: 1, url: `${profile.origin}.example.net` },
  ]) {
    assert.equal(
      (await inspectTab({ tabs: { query: async () => [tab] } }, 1, profile)).state,
      "outside",
    )
  }
})
test("keeps content local and only points at the requested time", () => {
  globalThis.window = {}
  window.top = window
  globalThis.location = { origin: profile.origin, pathname: "/appointments-evil" }
  assert.equal(inspectPage(profile).state, "outside")
  location.pathname = profile.path
  let shown = 0
  const button = {
    innerText: "Choose a date 21/09/2027 9h15",
    closest: () => false,
    matches: (s) => s.startsWith("button"),
    getClientRects: () => [1],
    checkVisibility: () => true,
    getAttribute: () => null,
    scrollIntoView: () => shown++,
    animate: () => {},
  }
  globalThis.document = {
    querySelectorAll: () => [
      button,
      { ...button, innerText: "private 12:00", checkVisibility: () => false },
    ],
  }
  const result = inspectPage(profile)
  assert.deepEqual(result, {
    state: "ready",
    signals: ["date"],
    controls: [{ index: 0, kind: "time", time: "09:15", date: "21/09/2027" }],
    partial: false,
  })
  const [target] = result.controls
  assert.equal(inspectPage(profile, target).state, "shown")
  button.innerText = "10:45"
  assert.equal(inspectPage(profile, target).state, "stale")
  assert.equal(shown, 1)
})
