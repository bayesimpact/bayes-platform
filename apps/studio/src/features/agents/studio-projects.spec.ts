import {
  PROJECT_READ_PERMISSION,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { describe, expect, it } from "vitest"
import { listStudioProjects } from "./studio-projects"

const blue = { id: crypto.randomUUID(), name: "Blue organization" }
const amber = { id: crypto.randomUUID(), name: "Amber organization" }

const project = (
  name: string,
  organizationId: string,
  permissions: string[] = [PROJECT_READ_PERMISSION, STUDIO_UI_READ_PERMISSION],
) => ({ id: crypto.randomUUID(), name, organizationId, featureFlags: [], permissions })

describe("listStudioProjects", () => {
  it("keeps the projects that grant studio.ui.read, sorted by organization then project", () => {
    const projects = [
      project("Reports", blue.id),
      project("Support", amber.id),
      project("Pricing", blue.id),
      project("Billing", blue.id, [PROJECT_READ_PERMISSION]),
    ]

    const studioProjects = listStudioProjects(projects, [blue, amber])

    expect(
      studioProjects.map((studioProject) => [studioProject.organization.name, studioProject.name]),
    ).toEqual([
      ["Amber organization", "Support"],
      ["Blue organization", "Pricing"],
      ["Blue organization", "Reports"],
    ])
  })

  it("leaves out a project whose organization the person cannot read", () => {
    expect(listStudioProjects([project("Pricing", crypto.randomUUID())], [blue])).toEqual([])
  })
})
