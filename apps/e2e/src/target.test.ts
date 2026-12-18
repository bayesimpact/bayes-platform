import assert from "node:assert/strict"
import { test } from "node:test"
import { resolveTarget } from "./target.ts"

const worktreeEnv = {
  WT_ORIGIN: "http://demo.connect.localhost:8800",
  WT_AGENT_WIDGET_ORIGIN: "http://demo-agent-widget.connect.localhost:8800",
  WT_AUTH_ISSUER: "http://demo-auth.connect.localhost:8800",
}

test("uses the main checkout by default", () => {
  assert.deepEqual(resolveTarget({}, {}), {
    baseUrl: "https://connect.localhost:5177",
    widgetUrl: "https://connect.localhost:5175",
    issuerUrl: "http://localhost:5556",
    userEmail: "admin@example.org",
    testerEmail: "member@example.org",
    secondReviewerEmail: "reviewer@example.org",
  })
})

test("uses the worktree's environment", () => {
  assert.deepEqual(resolveTarget({}, worktreeEnv), {
    baseUrl: "http://demo.connect.localhost:8800",
    widgetUrl: "http://demo-agent-widget.connect.localhost:8800",
    issuerUrl: "http://demo-auth.connect.localhost:8800",
    userEmail: "admin@example.org",
    testerEmail: "member@example.org",
    secondReviewerEmail: "reviewer@example.org",
  })
})

test("lets a variable win", () => {
  const env = {
    E2E_BASE_URL: "http://localhost:3100",
    E2E_WIDGET_URL: "http://localhost:3101",
    E2E_OIDC_ISSUER_URL: "http://localhost:5656",
    E2E_USER_EMAIL: "owner@example.org",
    E2E_TESTER_EMAIL: "tester@example.org",
    E2E_SECOND_REVIEWER_EMAIL: "other-reviewer@example.org",
  }
  assert.deepEqual(resolveTarget(env, worktreeEnv), {
    baseUrl: "http://localhost:3100",
    widgetUrl: "http://localhost:3101",
    issuerUrl: "http://localhost:5656",
    userEmail: "owner@example.org",
    testerEmail: "tester@example.org",
    secondReviewerEmail: "other-reviewer@example.org",
  })
})

test("drops a trailing slash", () => {
  const target = resolveTarget(
    { E2E_BASE_URL: "http://localhost:3100/", E2E_WIDGET_URL: "http://localhost:3101/" },
    {},
  )
  assert.equal(target.baseUrl, "http://localhost:3100")
  assert.equal(target.widgetUrl, "http://localhost:3101")
})
