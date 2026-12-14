import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import {
  AGENT_NAME_MIN_LENGTH,
  agentDuplicationSourceSchema,
  duplicateAgentInputSchema,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { CopyIcon } from "lucide-react"
import { useId } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { useDuplicateAgent } from "../api/mutations"
import { agentPathParams } from "../find-agent"
import type { StudioAgent } from "../studio-agents"

export type DuplicateAgentDialogProps = {
  agent: StudioAgent
  isOpen: boolean
  onClose: () => void
}

/**
 * Copies an agent, as the Studio of apps/web does: the copy's name, and, for an agent that has
 * both a version in production and a draft, which of the two the copy starts from. The copy
 * starts as a draft, and its page opens with its settings.
 */
export function DuplicateAgentDialog({ agent, isOpen, onClose }: DuplicateAgentDialogProps) {
  const { t, i18n } = useLingui()
  const minLength = new Intl.NumberFormat(i18n.locale).format(AGENT_NAME_MIN_LENGTH)
  const id = useId()
  const navigate = useNavigate()
  const duplicate = useDuplicateAgent(agentPathParams(agent))
  const name = agent.name
  const draftNumber = agent.draftRevision
  const publishedNumber = agent.productionRevision
  // With both, the person picks. The draft comes first: it is what the settings show.
  const hasSourceChoice = draftNumber !== null && publishedNumber !== null
  const form = useForm({
    resolver: zodResolver(duplicateAgentInputSchema),
    defaultValues: {
      name: t`${name} (copy)`,
      source: hasSourceChoice ? ("draft" as const) : ("published" as const),
    },
  })

  const handleDuplicate = form.handleSubmit((values) =>
    duplicate.mutate(values, {
      onSuccess: (copy) => {
        toast.success(t`Agent duplicated as a draft`)
        onClose()
        void navigate({
          to: "/o/$organizationId/p/$projectId/a/$agentId",
          params: { ...agentPathParams(agent), agentId: copy.id },
          search: { settings: true },
        })
      },
      onError: () => toast.error(t`Agent duplication failed`),
    }),
  )

  return (
    <Dialog
      open={isOpen}
      // While the copy is made, the dialog stays: a second copy could start otherwise.
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !duplicate.isPending) onClose()
      }}
    >
      <DialogContent showCloseButton={!duplicate.isPending}>
        <form onSubmit={handleDuplicate}>
          <DialogHeader>
            <DialogTitle>
              <Trans>Duplicate Agent</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                The copy gets the settings, tools, sub-agents and sources of "{name}". It starts as
                a draft: put a version in production from its history when it is ready.
                Conversations, analytics and embed settings are not copied.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-6 py-4">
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
            {hasSourceChoice ? (
              <Controller
                control={form.control}
                name="source"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>
                      <Trans>Settings to copy</Trans>
                    </FieldLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={(value) => {
                        const source = agentDuplicationSourceSchema.safeParse(value)
                        if (source.success) field.onChange(source.data)
                      }}
                    >
                      <div className="flex items-start gap-2">
                        <RadioGroupItem value="draft" id={`${id}-draft`} className="mt-0.5" />
                        <FieldLabel
                          htmlFor={`${id}-draft`}
                          className="flex flex-col items-start gap-1 font-normal"
                        >
                          <span>
                            <Trans>Draft (version {draftNumber})</Trans>
                          </span>
                          <span className="text-xs text-muted-foreground">
                            <Trans>What the editor shows, not in production yet.</Trans>
                          </span>
                        </FieldLabel>
                      </div>
                      <div className="flex items-start gap-2">
                        <RadioGroupItem
                          value="published"
                          id={`${id}-published`}
                          className="mt-0.5"
                        />
                        <FieldLabel
                          htmlFor={`${id}-published`}
                          className="flex flex-col items-start gap-1 font-normal"
                        >
                          <span>
                            <Trans>Production (version {publishedNumber})</Trans>
                          </span>
                          <span className="text-xs text-muted-foreground">
                            <Trans>What users talk to today.</Trans>
                          </span>
                        </FieldLabel>
                      </div>
                    </RadioGroup>
                  </Field>
                )}
              />
            ) : null}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={duplicate.isPending}>
              <CopyIcon aria-hidden />
              <Trans>Duplicate</Trans>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
