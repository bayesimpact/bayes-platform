import { Button } from "@bayes-platform/app-ui/components/button"
import { RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, useNow } from "@bayes-platform/frontend-lib"
import type {
  AgentMemberOutputDto,
  AgentParamsDto,
  MemberRoleOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type RowSelectionState,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table"
import { useMemo, useState } from "react"
import { DataTable } from "@/components/shared/DataTable"
import { TablePagination } from "@/components/shared/TablePagination"
import { filterMembers, filterRolesOf, MEMBERS_PAGE_SIZE } from "../agent-members"
import type { AgentMembersSearch } from "../schemas"
import { MembersSelectionActions } from "./MembersSelectionActions"
import { MembersToolbar } from "./MembersToolbar"
import { memberColumnsOf } from "./member-columns"
import { RemoveRoleDialog } from "./RemoveRoleDialog"

export type MembersTableProps = {
  agent: AgentParamsDto
  /** The agent's name, which the dialog that removes a role says. */
  agentName: string
  members: AgentMemberOutputDto[]
  /** The roles a member can be given on the agent. An owner's role is never given here. */
  roles: MemberRoleOutputDto[]
  /** The signed-in person, who changes neither their own roles nor their own access here. */
  currentUserId: string
  canUpdateRoles: boolean
  canRemoveMembers: boolean
  /** The search, the roles kept and the page, as the URL holds them. */
  search: AgentMembersSearch
  onSearchChange: (changes: Partial<AgentMembersSearch>) => void
}

/**
 * The members of an agent, as the Studio of apps/web lists them: a search on their names and
 * emails, a filter on their roles, and, for a person who may, boxes that pick members to give
 * them roles or to remove them. A person who may change roles also takes one role from a member
 * and leaves them the others, which apps/web does on the page of a member. The list is loaded
 * whole: it sorts, filters and pages here.
 */
export function MembersTable({
  agent,
  agentName,
  members,
  roles,
  currentUserId,
  canUpdateRoles,
  canRemoveMembers,
  search,
  onSearchChange,
}: MembersTableProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { i18n } = useLingui()
  const now = useNow(RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, true)
  const [sorting, setSorting] = useState<SortingState>([{ id: "member", desc: false }])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  // The role the person asked to take from a member, until they confirm or give up.
  const [roleRemoval, setRoleRemoval] = useState<{
    member: AgentMemberOutputDto
    role: MemberRoleOutputDto
  } | null>(null)
  // What the person types, kept here: the URL follows a moment later, and a field that read it
  // back would drop the letters typed meanwhile.
  const [searchText, setSearchText] = useState(search.q)
  const canSelect = canUpdateRoles || canRemoveMembers
  const filteredMembers = useMemo(
    () => filterMembers(members, { search: search.q, roleKeys: search.roles }),
    [members, search.q, search.roles],
  )
  // A page the filters emptied falls back to the last one that holds members.
  const pageCount = Math.max(1, Math.ceil(filteredMembers.length / MEMBERS_PAGE_SIZE))
  const pageIndex = Math.min(search.page, pageCount) - 1
  const table = useReactTable({
    data: filteredMembers,
    columns: memberColumnsOf({
      currentUserId,
      canSelect,
      onRemoveRole: canUpdateRoles ? (member, role) => setRoleRemoval({ member, role }) : null,
      now,
      translate: (descriptor) => i18n._(descriptor),
    }),
    state: { sorting, rowSelection, pagination: { pageIndex, pageSize: MEMBERS_PAGE_SIZE } },
    getRowId: (member) => member.userId,
    // Nobody changes their own roles or removes themselves from here.
    enableRowSelection: (row) => canSelect && row.original.userId !== currentUserId,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })
  const clearFilters = () => {
    setSearchText("")
    onSearchChange({ q: "", roles: [], page: 1 })
  }
  return (
    <div className="flex flex-col gap-3">
      <MembersToolbar
        search={searchText}
        onSearchChange={(q) => {
          setSearchText(q)
          onSearchChange({ q, page: 1 })
        }}
        roles={filterRolesOf(members, roles)}
        roleKeys={search.roles}
        onRoleKeysChange={(roleKeys) => onSearchChange({ roles: roleKeys, page: 1 })}
        onClearFilters={clearFilters}
      />
      <MembersSelectionActions
        agent={agent}
        selectedMembers={members.filter((member) => rowSelection[member.userId])}
        roles={roles}
        canUpdateRoles={canUpdateRoles}
        canRemoveMembers={canRemoveMembers}
        onClearSelection={() => setRowSelection({})}
      />
      <DataTable
        table={table}
        empty={
          <div className="flex flex-col items-center gap-2 py-4">
            <span className="font-medium text-foreground">
              <Trans>No member matches</Trans>
            </span>
            <span>
              <Trans>Try another search or remove a filter.</Trans>
            </span>
            <Button variant="outline" size="sm" onClick={clearFilters}>
              <Trans>Clear filters</Trans>
            </Button>
          </div>
        }
      />
      <TablePagination
        page={pageIndex}
        pageSize={MEMBERS_PAGE_SIZE}
        total={filteredMembers.length}
        onPageChange={(page) => onSearchChange({ page: page + 1 })}
      />
      {roleRemoval ? (
        <RemoveRoleDialog
          agent={agent}
          agentName={agentName}
          member={roleRemoval.member}
          role={roleRemoval.role}
          onClose={() => setRoleRemoval(null)}
        />
      ) : null}
    </div>
  )
}
