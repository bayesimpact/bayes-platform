import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import {
  AGENT_NAME_MIN_LENGTH,
  type AgentCreationTypeDto,
  agentCreationTypeSchema,
  createAgentInputSchema,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { useId } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { useCreateAgent } from "../api/mutations"
import type { StudioProject } from "../studio-projects"

export type CreateAgentDialogProps = {
  /** The project the agent is created in. */
  project: StudioProject
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** What a new agent starts as, in the words of its choice. */
const TYPE_LABELS = {
  conversation: msg({ message: "Conversation", comment: "A type of agent to create" }),
  extraction: msg({ message: "Extraction", comment: "A type of agent to create" }),
  form: msg({ message: "Form", comment: "A type of agent to create" }),
} satisfies Record<AgentCreationTypeDto, MessageDescriptor>

/** The type the dialog opens on. */
const DEFAULT_AGENT_TYPE: AgentCreationTypeDto = "conversation"

/**
 * Creates an agent in a project, as the Studio of apps/web does: what it starts as, then its
 * name. The API sets everything else from the type, and the agent's settings start as a draft:
 * its page opens with its settings, where the person writes them.
 */
export function CreateAgentDialog({ project, isOpen, onOpenChange }: CreateAgentDialogProps) {
  const { t, i18n } = useLingui()
  const minLength = new Intl.NumberFormat(i18n.locale).format(AGENT_NAME_MIN_LENGTH)
  const id = useId()
  const navigate = useNavigate()
  const projectParams = { organizationId: project.organization.id, projectId: project.id }
  const create = useCreateAgent(projectParams)
  const form = useForm({
    resolver: zodResolver(createAgentInputSchema),
    defaultValues: { name: "", type: DEFAULT_AGENT_TYPE },
  })

  const handleOpenChange = (isNowOpen: boolean) => {
    // A creation on its way keeps the dialog: its answer says what happened, and opens the page.
    if (!isNowOpen && create.isPending) return
    if (!isNowOpen) form.reset()
    onOpenChange(isNowOpen)
  }

  const handleCreate = form.handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: (agent) => {
        toast.success(t`Agent created as a draft`)
        form.reset()
        onOpenChange(false)
        void navigate({
          to: "/o/$organizationId/p/$projectId/a/$agentId",
          params: { ...projectParams, agentId: agent.id },
          search: { settings: true },
        })
      },
      onError: () => toast.error(t`Agent creation failed`),
    }),
  )

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!create.isPending}>
        <DialogHeader>
          <DialogTitle>
            <Trans>New Agent</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Choose the type before configuring your agent.</Trans>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreate} className="flex flex-col gap-4 pt-2">
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => (
              <Field>
                <FieldLabel>
                  <Trans>Agent type</Trans>
                </FieldLabel>
                <div className="grid grid-cols-3 gap-2">
                  {agentCreationTypeSchema.options.map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={field.value === type}
                      className={cn(
                        "rounded-md border px-3 py-2 text-center text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        field.value === type ? "border-primary" : "border-muted",
                      )}
                      onClick={() => field.onChange(type)}
                    >
                      {i18n._(TYPE_LABELS[type])}
                    </button>
                  ))}
                </div>
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${id}-name`}>
                  <Trans>Name</Trans>
                </FieldLabel>
                <Input
                  {...field}
                  id={`${id}-name`}
                  autoFocus
                  aria-invalid={fieldState.invalid}
                  placeholder={t`Enter agent name`}
                />
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>Name must be at least {minLength} characters</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          {/* The button waits until the agent's page opens: a second click would create a second agent. */}
          <Button type="submit" className="w-full" disabled={create.isPending}>
            <Trans comment="Creates the agent the dialog describes">Create</Trans>
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
