import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { agentRevisionLosingZoneFactory } from "@/backoffice/features/backoffice/backoffice.factory"
import { ZoneConflictDialog } from "@/backoffice/features/backoffice/components/custom-models/ZoneConflictDialog"

const meta = {
  title: "workspace-models/ZoneConflictDialog",
  component: ZoneConflictDialog,
  parameters: { layout: "centered" },
  args: {
    modelName: "Gemini 3.5 Flash",
    revisions: [
      agentRevisionLosingZoneFactory.build({
        agentName: "Helpful Assistant",
        revision: 3,
        revisionName: "Spring launch",
        isProduction: true,
      }),
      agentRevisionLosingZoneFactory.build({
        agentName: "Helpful Assistant",
        revision: 4,
        isDraft: true,
        location: "us",
      }),
      agentRevisionLosingZoneFactory.build({
        agentName: "Product guide",
        revision: 1,
        isArchived: true,
      }),
    ],
    onConfirm: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof ZoneConflictDialog>

export default meta
type Story = StoryObj<typeof meta>

/** A change of zones that leaves a version in production, a draft and an archive with no zone. */
export const VersionsLosingTheirZone: Story = {}

/** While the confirmed change is saved. */
export const Saving: Story = { args: { isConfirming: true } }
