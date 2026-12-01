import {
  AGENT_MEMBER_DELETE_PERMISSION,
  AGENT_MEMBER_READ_PERMISSION,
  AGENT_UPDATE_PERMISSION,
  StudioAgentMembersRoutes,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildMe } from "@/test/factories/account.factory"
import {
  AGENT_ROLES,
  buildAgentInvitation,
  buildAgentMember,
} from "@/test/factories/agent-members.factory"
import { buildStudioWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf } from "@/test/studio-urls"

const me = buildMe()

const agentIdOf = (world: StudioWorld) => required(world.agents[0], "the agent").id

/** The agent's members: the signed-in person, who owns it, a member and an admin never seen. */
function addMembers(world: StudioWorld) {
  world.agentMembers[agentIdOf(world)] = [
    buildAgentMember({
      userId: me.user.id,
      userName: me.user.name,
      userEmail: me.user.email,
      roles: [AGENT_ROLES.owner],
    }),
    buildAgentMember(),
    buildAgentMember({
      userName: null,
      userEmail: "robin@example.org",
      userHasSignedIn: false,
      roles: [AGENT_ROLES.admin],
    }),
  ]
}

/** The row of the table that names a member. */
const rowOf = (name: string) =>
  required(within(screen.getByRole("table")).getByText(name).closest("tr"), `the row of ${name}`)

describe("the members of an agent", () => {
  it("opens from the sidebar, and lists the members with their roles", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    server.use(...worldHandlers(world, me))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "Members" }))
    expect(await screen.findByRole("heading", { name: "Members" })).toBeInTheDocument()
    expect(
      screen.getByText("Everyone who can use this agent, and the roles they hold on it."),
    ).toBeInTheDocument()

    const mine = rowOf(me.user.name)
    expect(within(mine).getByText("You")).toBeInTheDocument()
    expect(within(mine).getByText("Owner")).toBeInTheDocument()
    // Nobody changes their own roles or removes themselves from here.
    expect(within(mine).getByRole("checkbox", { name: `Select ${me.user.name}` })).toHaveAttribute(
      "aria-disabled",
      "true",
    )

    const sam = rowOf("Sam Sample")
    expect(within(sam).getByText("sam@example.org")).toBeInTheDocument()
    expect(within(sam).getByText("Member")).toBeInTheDocument()

    const robin = rowOf("robin@example.org")
    expect(within(robin).getByText("Never signed in")).toBeInTheDocument()
    expect(within(robin).getByText("Admin")).toBeInTheDocument()
    // By name, whatever the case: an email sorts among the names.
    const names = within(screen.getByRole("table"))
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1]?.textContent)
    expect(names).toEqual([
      expect.stringContaining(me.user.name),
      expect.stringContaining("robin@example.org"),
      expect.stringContaining("Sam Sample"),
    ])
    // Nobody waits for an answer: the pending invitations do not show.
    expect(screen.queryByRole("heading", { name: "Pending invitations" })).not.toBeInTheDocument()
  })

  it("searches the names and emails, filters by role, and says when nobody matches", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    const search = await screen.findByRole("searchbox", { name: "Search by name or email…" })
    await userEvent.type(search, "ROBIN")
    await waitFor(() => expect(screen.queryByText("Sam Sample")).not.toBeInTheDocument())
    expect(screen.getByText("robin@example.org")).toBeInTheDocument()

    await userEvent.type(search, "zzz")
    expect(await screen.findByText("No member matches")).toBeInTheDocument()
    const [clear] = screen.getAllByRole("button", { name: "Clear filters" })
    await userEvent.click(required(clear, "the button that clears the filters"))
    expect(await screen.findByText("Sam Sample")).toBeInTheDocument()
    expect(search).toHaveValue("")

    // The filter offers the owner's role too, which nobody is given here.
    await userEvent.click(screen.getByRole("button", { name: "All roles" }))
    await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Owner" }))
    await waitFor(() => expect(screen.queryByText("Sam Sample")).not.toBeInTheDocument())
    expect(rowOf(me.user.name)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Member" }))
    expect(await screen.findByText("Sam Sample")).toBeInTheDocument()
    expect(screen.queryByText("robin@example.org")).not.toBeInTheDocument()
  })

  it("adds roles to the members picked, once a role is chosen", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Sam Sample" }))
    expect(screen.getByText("1 member selected")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Add roles" }))

    const dialog = await screen.findByRole("dialog", { name: "Add roles to 1 member" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Add roles" }))
    expect(await within(dialog).findByText("Pick at least one role.")).toBeInTheDocument()
    // The owner's role is given nowhere.
    expect(within(dialog).queryByRole("checkbox", { name: "Owner" })).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Admin" }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Add roles" }))

    expect(await screen.findByText("Roles added to 1 member")).toBeInTheDocument()
    await waitFor(() => expect(within(rowOf("Sam Sample")).getByText("Admin")).toBeInTheDocument())
    expect(screen.queryByText("1 member selected")).not.toBeInTheDocument()
  })

  it("removes the members picked, but never an owner", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    required(world.agentMembers[agentIdOf(world)], "the members").push(
      buildAgentMember({
        userName: "Jo Owner",
        userEmail: "jo@example.org",
        roles: [AGENT_ROLES.owner],
      }),
    )
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Jo Owner" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Sam Sample" }))
    expect(screen.getByText("2 members selected")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Remove" })).toHaveAttribute("aria-disabled", "true")

    await userEvent.click(screen.getByRole("checkbox", { name: "Select Jo Owner" }))
    await userEvent.click(screen.getByRole("button", { name: "Remove" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Remove Sam Sample?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))

    expect(await screen.findByText("1 member removed")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText("Sam Sample")).not.toBeInTheDocument())
    expect(screen.getByText("Jo Owner")).toBeInTheDocument()
  })

  it("takes one role from a member, who keeps the others", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    const agent = required(world.agents[0], "the agent")
    required(world.agentMembers[agent.id], "the members").push(
      buildAgentMember({
        userName: "Dana Double",
        userEmail: "dana@example.org",
        roles: [AGENT_ROLES.admin, AGENT_ROLES.member],
      }),
    )
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    await screen.findByText("Dana Double")
    await userEvent.click(
      within(rowOf("Dana Double")).getByRole("button", { name: "Remove Admin" }),
    )
    const title = `Remove Admin on ${agent.name}?`
    // Giving up changes nothing.
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: title })).getByRole("button", {
        name: "Cancel",
      }),
    )
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(within(rowOf("Dana Double")).getByText("Admin")).toBeInTheDocument()

    await userEvent.click(
      within(rowOf("Dana Double")).getByRole("button", { name: "Remove Admin" }),
    )
    const dialog = await screen.findByRole("alertdialog", { name: title })
    // The table has many rows: the dialog names whose role goes.
    expect(within(dialog).getByText("Dana Double")).toBeInTheDocument()
    expect(
      within(dialog).getByText("Their permissions on this agent change right away."),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))

    expect(await screen.findByText("Role removed")).toBeInTheDocument()
    await waitFor(() =>
      expect(within(rowOf("Dana Double")).queryByText("Admin")).not.toBeInTheDocument(),
    )
    expect(within(rowOf("Dana Double")).getByText("Member")).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    // The others keep theirs.
    expect(within(rowOf("robin@example.org")).getByText("Admin")).toBeInTheDocument()
  })

  it("takes a member's last role, and they leave the list", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    await screen.findByText("Sam Sample")
    await userEvent.click(
      within(rowOf("Sam Sample")).getByRole("button", { name: "Remove Member" }),
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))

    expect(await screen.findByText("Role removed")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText("Sam Sample")).not.toBeInTheDocument())
    expect(screen.getByText("robin@example.org")).toBeInTheDocument()
  })

  it("removes neither the person's own roles nor an owner's role", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    const members = required(world.agentMembers[agentIdOf(world)], "the members")
    // The signed-in person holds a role anyone else would lose here.
    required(members[0], "the person's own row").roles.push(AGENT_ROLES.admin)
    members.push(
      buildAgentMember({
        userName: "Jo Owner",
        userEmail: "jo@example.org",
        roles: [AGENT_ROLES.owner, AGENT_ROLES.admin],
      }),
    )
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    await screen.findByText("Jo Owner")
    // Nobody changes their own roles: the person's row offers nothing.
    const mine = rowOf(me.user.name)
    expect(within(mine).getByText("Admin")).toBeInTheDocument()
    expect(within(mine).queryByRole("button")).not.toBeInTheDocument()

    // An owner's role stays, and says so; their other roles go as anyone's.
    const jo = rowOf("Jo Owner")
    const locked = within(jo).getByRole("button", { name: "Owner cannot be removed" })
    expect(locked).toHaveAttribute("aria-disabled", "true")
    await userEvent.click(locked)
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(within(jo).getByRole("button", { name: "Remove Admin" })).toBeInTheDocument()
  })

  it("says so when a role could not be removed, and keeps it", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    server.use(
      mockRoute(StudioAgentMembersRoutes.removeRole, () => apiError(500)),
      ...worldHandlers(world, me),
    )
    renderApp(`${agentUrlOf(world)}/members`)

    await screen.findByText("Sam Sample")
    await userEvent.click(
      within(rowOf("Sam Sample")).getByRole("button", { name: "Remove Member" }),
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))

    expect(await screen.findByText("The role could not be removed. Try again.")).toBeInTheDocument()
    // The dialog stays, for another try.
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }),
    )
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(within(rowOf("Sam Sample")).getByText("Member")).toBeInTheDocument()
  })

  it("leaves the roles as they are for a person who may remove members but not change roles", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    required(world.agents[0], "the agent").permissions = [
      AGENT_UPDATE_PERMISSION,
      AGENT_MEMBER_READ_PERMISSION,
      AGENT_MEMBER_DELETE_PERMISSION,
    ]
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    expect(await screen.findByRole("checkbox", { name: "Select Sam Sample" })).toBeInTheDocument()
    expect(within(rowOf("Sam Sample")).queryByRole("button")).not.toBeInTheDocument()
  })

  it("invites people by email, and lists them among the pending invitations", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    await userEvent.click(await screen.findByRole("button", { name: "Invite" }))
    const dialog = await screen.findByRole("dialog", { name: "Invite users" })
    const invite = within(dialog).getByRole("button", { name: "Invite" })
    expect(invite).toBeDisabled()

    const email = within(dialog).getByRole("textbox", { name: "Email address" })
    await userEvent.type(email, "not-an-email{Enter}")
    expect(await within(dialog).findByText("Invalid email address")).toBeInTheDocument()
    await userEvent.clear(email)
    await userEvent.type(email, "Newcomer@Example.org{Enter}")
    await userEvent.type(email, "newcomer@example.org")
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }))
    expect(await within(dialog).findByText("Email already added")).toBeInTheDocument()
    await userEvent.clear(email)
    await userEvent.type(email, "second@example.org{Enter}")
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove second@example.org" }))
    await userEvent.click(invite)

    expect(await screen.findByText("People invited")).toBeInTheDocument()
    expect(world.sentInvitations).toEqual([{ emails: ["newcomer@example.org"], language: "en" }])
    const pending = await screen.findByRole("region", { name: "Pending invitations" })
    expect(within(pending).getByText("newcomer@example.org")).toBeInTheDocument()
    expect(within(pending).getByText("Member")).toBeInTheDocument()
  })

  it("deletes a pending invitation, and takes only the agent out of one to its project", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    const agentId = agentIdOf(world)
    world.agentInvitations[agentId] = [
      buildAgentInvitation(),
      buildAgentInvitation({
        targetType: "project",
        invitedEmail: "colleague@example.org",
        role: "member",
        agents: [
          { id: agentId, name: "Helpful Assistant" },
          { id: crypto.randomUUID(), name: "Pricing Assistant" },
        ],
      }),
      buildAgentInvitation({
        targetType: "project",
        invitedEmail: "lead@example.org",
        role: "admin",
      }),
    ]
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    const pending = await screen.findByRole("region", { name: "Pending invitations" })
    expect(within(pending).getByText("Helpful Assistant, Pricing Assistant")).toBeInTheDocument()
    expect(within(pending).getByText("Every agent")).toBeInTheDocument()
    expect(
      within(pending).getAllByRole("button", { name: "Remove this agent from the invitation" }),
    ).toHaveLength(2)

    await userEvent.click(within(pending).getByRole("button", { name: "Delete invitation" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete invitation?" })
    expect(
      within(dialog).getByText(
        "newcomer@example.org will no longer be able to accept this invitation.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Confirm" }))
    await waitFor(() =>
      expect(within(pending).queryByText("newcomer@example.org")).not.toBeInTheDocument(),
    )
    expect(within(pending).getByText("colleague@example.org")).toBeInTheDocument()
  })

  it("pages a long list of members", async () => {
    const world = buildStudioWorld()
    world.agentMembers[agentIdOf(world)] = Array.from({ length: 12 }, (_, index) =>
      buildAgentMember({
        userName: `Member ${String(index + 1).padStart(2, "0")}`,
        userEmail: `member${index + 1}@example.org`,
      }),
    )
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    expect(await screen.findByText("Rows 1–10 of 12")).toBeInTheDocument()
    expect(screen.getByText("Member 01")).toBeInTheDocument()
    expect(screen.queryByText("Member 11")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Next page" }))
    expect(await screen.findByText("Rows 11–12 of 12")).toBeInTheDocument()
    expect(screen.getByText("Member 11")).toBeInTheDocument()
  })

  it("only reads the members for a person who may neither invite nor change them", async () => {
    const world = buildStudioWorld()
    addMembers(world)
    const agent = required(world.agents[0], "the agent")
    agent.permissions = [AGENT_UPDATE_PERMISSION, "agent.member.read"]
    world.agentInvitations[agent.id] = [buildAgentInvitation()]
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    expect(await screen.findByText("Sam Sample")).toBeInTheDocument()
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Invite" })).not.toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Pending invitations" })).not.toBeInTheDocument()
  })

  it("is not found for a person who may not read the agent's members", async () => {
    const world = buildStudioWorld()
    required(world.agents[0], "the agent").permissions = [AGENT_UPDATE_PERMISSION]
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/members`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Members" })).not.toBeInTheDocument()
  })
})
