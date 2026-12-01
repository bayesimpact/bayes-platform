import { RelativeTime } from "@bayes-platform/app-ui/compositions/RelativeTime"
import type { AgentMemberOutputDto, MemberRoleOutputDto } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { memberNameOf } from "../agent-members"
import { MemberNameCell } from "./MemberNameCell"
import { MemberRolesCell } from "./MemberRolesCell"
import { MemberSelectCheckbox } from "./MemberSelectCheckbox"
import { SelectAllMembersCheckbox } from "./SelectAllMembersCheckbox"

const columnHelper = createColumnHelper<AgentMemberOutputDto>()

/** The texts of the headers, which the table translates. */
const memberColumnLabels = {
  member: msg({
    message: "Member",
    context: "column",
    comment: "The header of the column of the members' names, in the list of an agent's members",
  }),
  roles: msg({ message: "Roles", comment: "The header of the column of a member's roles" }),
  joined: msg({ message: "Joined", comment: "The header of the column of when a member joined" }),
} satisfies Record<string, MessageDescriptor>

/**
 * The columns of an agent's members: who they are, their roles and when they joined. A person
 * who may change roles or remove members gets a first column of boxes, to pick the members, and
 * one who may change roles removes each role of another member on its own.
 */
export function memberColumnsOf({
  currentUserId,
  canSelect,
  onRemoveRole,
  now,
  translate,
}: {
  /** The signed-in person, whose row is marked, and whose own roles stay as they are. */
  currentUserId: string
  canSelect: boolean
  /** Asks to take one role from a member; none for a person who may not change roles. */
  onRemoveRole: ((member: AgentMemberOutputDto, role: MemberRoleOutputDto) => void) | null
  /** The moment the dates are told from, as "5 minutes ago". */
  now: number
  translate: (descriptor: MessageDescriptor) => string
}): ColumnDef<AgentMemberOutputDto, unknown>[] {
  // Safe: each helper call types its own value, and the list holds them as columns of any value.
  const columns = [
    columnHelper.accessor(memberNameOf, {
      id: "member",
      header: translate(memberColumnLabels.member),
      // Named, since the table would guess a sort that puts every capital before the small
      // letters: an email would come after every name.
      sortingFn: "text",
      cell: (context) => (
        <MemberNameCell
          member={context.row.original}
          isCurrentUser={context.row.original.userId === currentUserId}
        />
      ),
    }),
    columnHelper.display({
      id: "roles",
      header: translate(memberColumnLabels.roles),
      cell: (context) => {
        const member = context.row.original
        return (
          <MemberRolesCell
            roles={member.roles}
            // Nobody changes their own roles: the API refuses it too.
            onRemoveRole={
              onRemoveRole && member.userId !== currentUserId
                ? (role) => onRemoveRole(member, role)
                : null
            }
          />
        )
      },
    }),
    columnHelper.accessor("createdAt", {
      id: "joined",
      header: translate(memberColumnLabels.joined),
      cell: (context) => <RelativeTime moment={context.getValue()} now={now} className="text-sm" />,
    }),
  ] as ColumnDef<AgentMemberOutputDto, unknown>[]
  if (!canSelect) return columns
  return [
    columnHelper.display({
      id: "select",
      header: (context) => <SelectAllMembersCheckbox table={context.table} />,
      cell: (context) => <MemberSelectCheckbox row={context.row} />,
      meta: { headerClassName: "w-10", cellClassName: "w-10" },
    }),
    ...columns,
  ]
}
