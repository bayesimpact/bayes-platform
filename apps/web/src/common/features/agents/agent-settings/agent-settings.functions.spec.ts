import { describe, expect, it } from "vitest"
import { agentFactory } from "@/common/features/agents/agent.factory"
import { organizationFactory } from "@/common/features/organizations/organization.factory"
import { projectFactory } from "@/common/features/projects/projects.factory"
import { agentSettingsFactory } from "./agent-settings.factory"
import {
  findDraftVersion,
  findLatestSavedVersion,
  findProductionVersion,
  findVersion,
} from "./agent-settings.functions"

const project = projectFactory.transient({ organization: organizationFactory.build() }).build()
const agent = agentFactory.transient({ project }).build()

/** Revisions newest first, as the history endpoint returns them. */
const buildVersions = (
  ...revisions: { revision: number; isDraft?: boolean; isProduction?: boolean }[]
) =>
  revisions.map(({ revision, isDraft, isProduction }) =>
    agentSettingsFactory
      .transient({ agent })
      .build({ id: "agent-id", revision, isDraft, isProduction }),
  )

describe("findProductionVersion", () => {
  it("returns the production version, even when newer versions are saved", () => {
    const versions = buildVersions(
      { revision: 5, isDraft: true },
      { revision: 4 },
      { revision: 3, isProduction: true },
    )

    expect(findProductionVersion(versions)?.revision).toBe(3)
  })

  it("returns undefined when nothing was ever saved", () => {
    expect(findProductionVersion(buildVersions({ revision: 1, isDraft: true }))).toBeUndefined()
  })
})

describe("findLatestSavedVersion", () => {
  it("returns the newest saved version, even when an older one is in production", () => {
    const versions = buildVersions(
      { revision: 5, isDraft: true },
      { revision: 4 },
      { revision: 3, isProduction: true },
    )

    expect(findLatestSavedVersion(versions)?.revision).toBe(4)
  })

  it("returns undefined when nothing was ever saved", () => {
    expect(findLatestSavedVersion(buildVersions({ revision: 1, isDraft: true }))).toBeUndefined()
  })
})

describe("findVersion", () => {
  it("returns the version matching the revision", () => {
    const versions = buildVersions({ revision: 4 }, { revision: 3 })

    expect(findVersion(versions, 3)?.revision).toBe(3)
  })

  it("returns undefined for a revision missing from the list", () => {
    expect(findVersion(buildVersions({ revision: 4 }), 2)).toBeUndefined()
  })
})

describe("findDraftVersion", () => {
  it("returns the draft version", () => {
    const versions = buildVersions({ revision: 5, isDraft: true }, { revision: 4 })

    expect(findDraftVersion(versions)?.revision).toBe(5)
  })

  it("returns undefined when every version is published", () => {
    expect(findDraftVersion(buildVersions({ revision: 4 }, { revision: 3 }))).toBeUndefined()
  })
})
