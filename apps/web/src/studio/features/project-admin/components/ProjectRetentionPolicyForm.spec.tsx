import type { ConversationStorageDto } from "@bayes-platform/api-contracts"
import { configureStore } from "@reduxjs/toolkit"
import { renderToStaticMarkup } from "react-dom/server"
import { Provider } from "react-redux"
import { describe, expect, it } from "vitest"
import { organizationFactory } from "@/common/features/organizations/organization.factory"
import { projectFactory } from "@/common/features/projects/projects.factory"
import { ProjectRetentionPolicyForm } from "./ProjectRetentionPolicyForm"

function renderForm(conversationStorage: ConversationStorageDto) {
  const project = projectFactory
    .transient({ organization: organizationFactory.build() })
    .build({ conversationStorage })
  return renderToStaticMarkup(
    <Provider store={configureStore({ reducer: () => ({}) })}>
      <ProjectRetentionPolicyForm project={project} />
    </Provider>,
  )
}

describe("ProjectRetentionPolicyForm", () => {
  it("says what changes with counters only, and leaves the erasure unticked", () => {
    const form = renderForm("counters_only")

    for (const limit of ["review", "resume", "traces", "outside"]) {
      expect(form).toContain(`retention.limits.${limit}`)
    }
    expect(form).toContain("retention.eraseKept")
    expect(form).toMatch(/role="checkbox"[^>]*aria-checked="false"/)
  })

  it("offers no erasure to a workspace that keeps its conversations", () => {
    const form = renderForm("keep")

    expect(form).toContain("retention.countersOnly")
    expect(form).not.toContain("retention.limits")
    expect(form).not.toContain("retention.eraseKept")
  })
})
