import { inviteAgentMembersInputSchema } from "@bayes-platform/studio-contracts"
import { z } from "zod"

/**
 * What the members' page shows, as its URL keeps it: the search, the roles the list is narrowed
 * to and its page. A value that does not fit falls back to none.
 */
export const agentMembersSearchSchema = z.object({
  /** What the person searches the names and emails for. */
  q: z.string().default("").catch(""),
  /** The keys of the roles the list keeps: none for every role. */
  roles: z.array(z.string()).default([]).catch([]),
  /** The page of the list, from 1. */
  page: z.number().int().min(1).default(1).catch(1),
})

export type AgentMembersSearch = z.output<typeof agentMembersSearchSchema>

/** The form that invites people: the emails picked, as the API takes them. */
export const inviteMembersFormSchema = inviteAgentMembersInputSchema.pick({ emails: true })

/** One email the person types before adding it to the list. */
export const invitedEmailSchema = z.email()
