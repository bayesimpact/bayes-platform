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
  createProjectInputSchema,
  type MyOrganizationOutputDto,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { useId } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { useCreateProject } from "../api/mutations"

export type CreateWorkspaceDialogProps = {
  /** The organization the project is created in. */
  organization: MyOrganizationOutputDto
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/**
 * Creates a project in an organization, as the Studio of apps/web does: its name, and the API
 * sets everything else. Its creator owns it, and its page opens, which offers to create its
 * first agent. The interface calls a project a workspace.
 */
export function CreateWorkspaceDialog({
  organization,
  isOpen,
  onOpenChange,
}: CreateWorkspaceDialogProps) {
  const { t } = useLingui()
  const id = useId()
  const navigate = useNavigate()
  const create = useCreateProject(organization.id)
  const form = useForm({
    resolver: zodResolver(createProjectInputSchema),
    defaultValues: { name: "" },
  })
  const organizationName = organization.name

  const handleOpenChange = (isNowOpen: boolean) => {
    // A creation on its way keeps the dialog: its answer says what happened, and opens the page.
    if (!isNowOpen && create.isPending) return
    if (!isNowOpen) form.reset()
    onOpenChange(isNowOpen)
  }

  const handleCreate = form.handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: (project) => {
        toast.success(t`Workspace created`)
        form.reset()
        onOpenChange(false)
        void navigate({
          to: "/o/$organizationId/p/$projectId",
          params: { organizationId: organization.id, projectId: project.id },
        })
      },
      onError: () => toast.error(t`Workspace creation failed`),
    }),
  )

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!create.isPending}>
        <DialogHeader>
          <DialogTitle>
            <Trans>Create workspace</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Create a new workspace for {organizationName}</Trans>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreate} className="flex flex-col gap-4 pt-2">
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
                  placeholder={t`Enter workspace name`}
                />
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>Workspace name is required</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          {/* The button waits until the page of the workspace opens: a second click would create a second one. */}
          <Button type="submit" className="w-full" disabled={create.isPending}>
            <Trans comment="Creates the workspace the dialog describes">Create</Trans>
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
