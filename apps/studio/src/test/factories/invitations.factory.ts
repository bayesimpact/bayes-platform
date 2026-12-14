import { type InvitationOutputDto, invitationOutputSchema } from "@bayes-platform/studio-contracts"

const DAY = 24 * 60 * 60 * 1000

/** A moment some days ago, as the API dates what it returns. */
export const daysAgo = (days: number): number => Date.now() - days * DAY

/**
 * A pending invitation the person received, to an agent of another project by default, checked
 * against the contract.
 */
export function buildInvitation(overrides: Partial<InvitationOutputDto> = {}): InvitationOutputDto {
  return invitationOutputSchema.parse({
    id: crypto.randomUUID(),
    organizationName: "Product",
    projectName: "Support",
    targetType: "agent",
    targetName: "Support Assistant",
    role: "admin",
    status: "pending",
    invitedAt: daysAgo(1),
    ...overrides,
  })
}
