export const agentMembersKeys = {
  all: ["agent-members"] as const,
  /** Everything read about the members of one agent. */
  agent: (agentId: string) => [...agentMembersKeys.all, "agent", agentId] as const,
  /** The people who hold a role on the agent. */
  members: (agentId: string) => [...agentMembersKeys.agent(agentId), "members"] as const,
  /** The pending invitations that give the agent. */
  invitations: (agentId: string) => [...agentMembersKeys.agent(agentId), "invitations"] as const,
  /** The roles a member can be given on an agent of the project. */
  assignableRoles: (projectId: string) =>
    [...agentMembersKeys.all, "assignable-roles", projectId] as const,
}
