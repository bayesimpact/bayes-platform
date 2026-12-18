import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
  AGENT_ROLE_PERMISSIONS,
  APP_GRANTABLE_PERMISSIONS,
  ORGANIZATION_ROLE_PERMISSIONS,
  PROJECT_PERMISSIONS_FROM_REVIEW_CAMPAIGN,
  PROJECT_ROLE_PERMISSIONS,
  REVIEW_CAMPAIGN_ROLE_PERMISSIONS,
  REVIEW_CAMPAIGN_STATUSES_GIVING_PROJECT_PERMISSIONS,
} from "./rbac.constants"

/**
 * `docs/rbac-permission-matrix.md` says it mirrors the RBAC catalog. This spec reads the tables
 * of that document and compares them with the constants, so a role, a grant or a campaign status
 * that changes on one side only fails here. It reads no database. The prose of the document stays
 * with the `check-permission-matrix` skill.
 */
const MATRIX_PATH = resolve(__dirname, "../../../../../docs/rbac-permission-matrix.md")

const GRANTED = "✅"
const NOT_GRANTED = "—"

/** Every role of the catalog, with the permissions it holds. */
const CATALOG_GRANTS: Record<string, readonly string[]> = {
  ...ORGANIZATION_ROLE_PERMISSIONS,
  ...PROJECT_ROLE_PERMISSIONS,
  ...AGENT_ROLE_PERMISSIONS,
  ...REVIEW_CAMPAIGN_ROLE_PERMISSIONS,
}

const CATALOG_ROLES = Object.keys(CATALOG_GRANTS)

/** The campaign statuses under which a campaign role gives its project keys. */
const CAMPAIGN_STATUSES: Record<string, readonly string[] | undefined> =
  REVIEW_CAMPAIGN_STATUSES_GIVING_PROJECT_PERMISSIONS

const PROJECT_KEYS_FROM_CAMPAIGN: readonly string[] = PROJECT_PERMISSIONS_FROM_REVIEW_CAMPAIGN

/** One role cell of a table: the role of its column, the permission of its row, and its text. */
type MatrixCell = { role: string; permission: string; text: string }

/**
 * Every role cell of every table of the document. A table starts with a header row whose first
 * column is `Permission` and whose other columns each name a role. A row that does not start with
 * a permission key in backticks, or that has another number of columns, fails the read.
 */
function readMatrixCells(markdown: string): MatrixCell[] {
  const cells: MatrixCell[] = []
  let roles: string[] = []
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.startsWith("|")) {
      roles = []
      continue
    }
    const columns = line.split("|").slice(1, -1)
    const [firstColumn = "", ...otherColumns] = columns.map((column) => column.trim())
    if (firstColumn === "Permission") {
      roles = otherColumns.map((column) => column.replaceAll("`", ""))
      continue
    }
    if (/^-+$/.test(firstColumn)) continue
    const permission = /^`([^`]+)`/.exec(firstColumn)?.[1]
    if (permission === undefined || otherColumns.length !== roles.length) {
      throw new Error(`Unreadable row in ${MATRIX_PATH}: ${line}`)
    }
    for (const [index, text] of otherColumns.entries()) {
      cells.push({ role: roles[index] ?? "", permission, text })
    }
  }
  return cells
}

const isGranted = (cell: MatrixCell) => cell.text.startsWith(GRANTED)

/** The campaign statuses a cell names, as "active, closed", or "" for a grant with no condition. */
function documentedStatuses(cell: MatrixCell): string {
  const statuses = cell.text.match(/draft|active|closed/g) ?? []
  return [...statuses].sort().join(", ")
}

/** The campaign statuses the catalog puts on that grant, in the same form. */
function catalogStatuses(cell: MatrixCell): string {
  const statuses = CAMPAIGN_STATUSES[cell.role]
  if (statuses === undefined || !PROJECT_KEYS_FROM_CAMPAIGN.includes(cell.permission)) return ""
  return [...statuses].sort().join(", ")
}

describe("docs/rbac-permission-matrix.md", () => {
  let markdown: string
  let cells: MatrixCell[]

  beforeAll(() => {
    markdown = readFileSync(MATRIX_PATH, "utf8")
    cells = readMatrixCells(markdown)
  })

  it("has one column per role of the catalog", () => {
    const documentedRoles = [...new Set(cells.map((cell) => cell.role))]
    expect(documentedRoles.sort()).toEqual([...CATALOG_ROLES].sort())
  })

  it("marks every cell as granted or not granted", () => {
    const unreadableCells = cells.filter((cell) => !isGranted(cell) && cell.text !== NOT_GRANTED)
    expect(unreadableCells).toEqual([])
  })

  it.each(CATALOG_ROLES)("gives %s the permissions the catalog grants", (role) => {
    const cellsOfRole = cells.filter((cell) => cell.role === role && isGranted(cell))
    const documentedPermissions = cellsOfRole.map((cell) => cell.permission)
    expect(documentedPermissions.sort()).toEqual([...new Set(CATALOG_GRANTS[role])].sort())
  })

  it("names the campaign statuses on the project keys of a campaign role only", () => {
    const mismatches = cells.filter(
      (cell) => isGranted(cell) && documentedStatuses(cell) !== catalogStatuses(cell),
    )
    expect(mismatches).toEqual([])
  })

  it("names every permission an App can be granted", () => {
    const sectionStart = markdown.indexOf("## App grantable permissions")
    expect(sectionStart).toBeGreaterThan(-1)
    const section = markdown.slice(sectionStart)
    const missingPermissions = APP_GRANTABLE_PERMISSIONS.filter(
      (permission) => !section.includes(`\`${permission}\``),
    )
    expect(missingPermissions).toEqual([])
  })
})
