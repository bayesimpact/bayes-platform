import {
  AGENT_CREATE_PERMISSION,
  PROJECT_CREATE_PERMISSION,
  PROJECT_READ_PERMISSION,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { describe, expect, it } from "vitest"
import {
  canCreateProject,
  chooseProjectToStartIn,
  findStudioProject,
  listStudioProjects,
} from "./studio-projects"

const blue = {
  id: crypto.randomUUID(),
  name: "Blue organization",
  permissions: [PROJECT_CREATE_PERMISSION],
}
const amber = { id: crypto.randomUUID(), name: "Amber organization", permissions: [] }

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

describe("canCreateProject", () => {
  it("follows the permission the person holds on the organization", () => {
    expect(canCreateProject(blue)).toBe(true)
    expect(canCreateProject(amber)).toBe(false)
  })
})

describe("findStudioProject", () => {
  const [pricing] = listStudioProjects([project("Pricing", blue.id)], [blue, amber])

  it("finds the project of a URL in its organization", () => {
    expect(
      findStudioProject(pricing ? [pricing] : [], {
        organizationId: blue.id,
        projectId: pricing?.id ?? "",
      }),
    ).toBe(pricing)
  })

  it("finds nothing under another organization, or for a project the app does not hold", () => {
    const projects = pricing ? [pricing] : []
    expect(
      findStudioProject(projects, { organizationId: amber.id, projectId: pricing?.id ?? "" }),
    ).toBeNull()
    expect(
      findStudioProject(projects, { organizationId: blue.id, projectId: crypto.randomUUID() }),
    ).toBeNull()
  })
})

describe("chooseProjectToStartIn", () => {
  it("prefers the first project the person may create an agent in", () => {
    const studioProjects = listStudioProjects(
      [
        project("Pricing", blue.id),
        project("Reports", blue.id, [STUDIO_UI_READ_PERMISSION, AGENT_CREATE_PERMISSION]),
      ],
      [blue],
    )

    expect(chooseProjectToStartIn(studioProjects)?.name).toBe("Reports")
  })

  it("takes the first project when the person may create an agent in none, and none without a project", () => {
    const studioProjects = listStudioProjects(
      [project("Reports", blue.id), project("Pricing", blue.id)],
      [blue],
    )

    expect(chooseProjectToStartIn(studioProjects)?.name).toBe("Pricing")
    expect(chooseProjectToStartIn([])).toBeNull()
  })
})
