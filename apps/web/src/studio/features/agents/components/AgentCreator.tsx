import {
  agentCreationTypeSchema,
  type CreateAgentDto,
  createAgentSchema,
} from "@bayes-platform/api-contracts"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/ui/shad/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@bayes-platform/ui/shad/form"
import { Input } from "@bayes-platform/ui/shad/input"
import { cn } from "@bayes-platform/ui/utils"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlusCircleIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { GridCard } from "@/common/components/grid/Grid"
import type { Project } from "@/common/features/projects/projects.models"
import { PlaygroundRoutes } from "@/common/routes/playground-routes"
import { useAppDispatch } from "@/common/store/hooks"
import { toAppHref } from "@/config/runtime-config"
import { createAgent } from "../agents.thunks"

export function AgentCreatorButton({ project }: { project: Project }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <GridCard className="bg-muted/35">
      <GridCard.Body>
        <GridCard.Title>{t("agent:create.title")}</GridCard.Title>
        <GridCard.Description>{t("agent:create.description")}</GridCard.Description>
        <Button size="lg" className="text-base" onClick={() => setOpen(true)}>
          {t("actions:create")}
          <PlusCircleIcon className="ml-2 size-5" />
        </Button>
        <AgentCreatorDialog project={project} open={open} onOpenChange={setOpen} />
      </GridCard.Body>
    </GridCard>
  )
}

export function SidebarAgentCreatorButton({ project }: { project: Project }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <PlusIcon className="size-4 cursor-pointer" onClick={() => setOpen(true)} />
      <AgentCreatorDialog project={project} open={open} onOpenChange={setOpen} />
    </>
  )
}

function AgentCreatorDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const form = useForm<CreateAgentDto>({
    resolver: zodResolver(createAgentSchema),
    defaultValues: { name: "", type: "conversation" },
  })

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) form.reset()
    onOpenChange(nextOpen)
  }

  // The submit stays pending until the agent opens or the creation fails. Enter then a click
  // on the button would otherwise create the agent twice.
  const handleFormSubmit = async (fields: CreateAgentDto) => {
    // `onSuccess` runs once the new agent is listed, after the thunk itself resolved.
    await new Promise<void>((resolve) => {
      dispatch(
        createAgent({
          fields,
          onSuccess: (agent) => {
            resolve()
            handleOpenChange(false)
            window.location.assign(
              toAppHref(
                PlaygroundRoutes.agentEdit.build({
                  organizationId: project.organizationId,
                  projectId: project.id,
                  agentId: agent.id,
                }),
              ),
            )
          },
        }),
      )
        .unwrap()
        .catch(() => resolve())
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("agent:create.title")}</DialogTitle>
          <DialogDescription>{t("agent:create.typeDialog.description")}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form className="space-y-4 pt-2" onSubmit={form.handleSubmit(handleFormSubmit)}>
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("agent:create.typeDialog.title")}</FormLabel>
                  <FormControl>
                    <fieldset
                      aria-label={t("agent:create.typeDialog.title")}
                      className="grid grid-cols-3 gap-2"
                    >
                      {agentCreationTypeSchema.options.map((creationChoice) => (
                        <button
                          key={creationChoice}
                          type="button"
                          className={cn(
                            "border rounded-md px-3 py-2 text-sm text-center",
                            field.value === creationChoice ? "border-primary" : "border-muted",
                          )}
                          aria-pressed={field.value === creationChoice}
                          onClick={() => field.onChange(creationChoice)}
                        >
                          {t(`agent:create.typeDialog.${creationChoice}`)}
                        </button>
                      ))}
                    </fieldset>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("agent:props.name")}</FormLabel>
                  <FormControl>
                    <Input autoFocus placeholder={t("agent:props.placeholders.name")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              {t("actions:create")}
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
