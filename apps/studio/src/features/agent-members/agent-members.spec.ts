import type { MessageDescriptor } from "@lingui/core"
import { describe, expect, it } from "vitest"
import {
  filterMembers,
  filterRolesOf,
  invitationLinkOf,
  invitationRoleLabelOf,
  isAgentOwner,
  memberNameOf,
  roleLabelOf,
} from "./agent-members"

const OWNER = { key: "agent_owner", name: "Agent owner" }
const ADMIN = { key: "agent_admin", name: "Agent admin" }
const MEMBER = { key: "agent_member", name: "Agent member" }

const member = (overrides: {
  userName?: string | null
  userEmail?: string
  roles?: { key: string; name: string }[]
}) => ({
  userId: crypto.randomUUID(),
  userName: "Sam Sample",
  userEmail: "sam@example.org",
  userHasSignedIn: true,
  roles: [MEMBER],
  createdAt: 0,
  ...overrides,
})

/** The English source of a message, as a catalog with no translation reads it. */
const translate = (descriptor: MessageDescriptor) => descriptor.message ?? ""

describe("roleLabelOf", () => {
  it("names a role the app has a text for, and keeps the catalog's name for another", () => {
    expect(roleLabelOf(ADMIN, translate)).toBe("Admin")
    expect(roleLabelOf({ key: "agent_auditor", name: "Auditor" }, translate)).toBe("Auditor")
    // A key an object inherits is no role.
    expect(roleLabelOf({ key: "constructor", name: "Constructor" }, translate)).toBe("Constructor")
  })
})

describe("invitationRoleLabelOf", () => {
  it("reads the role with the kind of what the invitation gives", () => {
    expect(invitationRoleLabelOf({ targetType: "agent", role: "member" }, translate)).toBe("Member")
    expect(invitationRoleLabelOf({ targetType: "project", role: "admin" }, translate)).toBe("Admin")
    expect(invitationRoleLabelOf({ targetType: "agent", role: "guest" }, translate)).toBe("guest")
  })
})

describe("memberNameOf and isAgentOwner", () => {
  it("falls back to the email of a member with no name", () => {
    expect(memberNameOf(member({ userName: null, userEmail: "robin@example.org" }))).toBe(
      "robin@example.org",
    )
  })

  it("tells an owner from the others", () => {
    expect(isAgentOwner(member({ roles: [MEMBER, OWNER] }))).toBe(true)
    expect(isAgentOwner(member({ roles: [ADMIN] }))).toBe(false)
  })
})

describe("filterMembers", () => {
  const sam = member({})
  const robin = member({ userName: null, userEmail: "robin@example.org", roles: [ADMIN] })
  const members = [sam, robin]

  it("keeps everyone without a search or a role", () => {
    expect(filterMembers(members, { search: "  ", roleKeys: [] })).toEqual(members)
  })

  it("searches the names and the emails, whatever the case", () => {
    expect(filterMembers(members, { search: "SAMPLE", roleKeys: [] })).toEqual([sam])
    expect(filterMembers(members, { search: "robin@", roleKeys: [] })).toEqual([robin])
  })

  it("keeps the members who hold one of the roles picked", () => {
    expect(filterMembers(members, { search: "", roleKeys: ["agent_admin"] })).toEqual([robin])
    expect(
      filterMembers(members, { search: "", roleKeys: ["agent_admin", "agent_member"] }),
    ).toEqual(members)
    expect(filterMembers(members, { search: "sam", roleKeys: ["agent_admin"] })).toEqual([])
  })
})

describe("filterRolesOf", () => {
  it("offers the roles members hold but nobody is given, then the ones given", () => {
    const members = [member({ roles: [OWNER] }), member({ roles: [OWNER, MEMBER] })]
    expect(filterRolesOf(members, [ADMIN, MEMBER])).toEqual([OWNER, ADMIN, MEMBER])
  })
})

describe("invitationLinkOf", () => {
  it("encodes the email, a plus sign included", () => {
    expect(invitationLinkOf("first.last+team@example.com", "https://app.example.com")).toBe(
      "https://app.example.com/?login_hint=first.last%2Bteam%40example.com",
    )
  })
})
