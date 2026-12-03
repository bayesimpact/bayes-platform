import {
  type CreateProjectAgentSessionCategoryDto,
  createProjectAgentSessionCategorySchema,
} from "@bayes-platform/api-contracts"
import { Button } from "@bayes-platform/ui/shad/button"
import { Checkbox } from "@bayes-platform/ui/shad/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/ui/shad/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel } from "@bayes-platform/ui/shad/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useAppDispatch } from "@/common/store/hooks"
import { addProjectAgentSessionCategory } from "@/studio/features/projects/projects.thunks"
import { AgentSessionCategoryDescriptionField } from "./AgentSessionCategoryDescriptionField"
import {
  AgentSessionCategoryNameField,
  buildCategoryNameError,
} from "./AgentSessionCategoryNameField"

export function CreateAgentSessionCategoryDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const form = useForm<CreateProjectAgentSessionCategoryDto>({
    resolver: zodResolver(createProjectAgentSessionCategorySchema, {
      error: buildCategoryNameError(t),
    }),
    defaultValues: { name: "", description: "", assignToAllConversationalAgents: false },
  })

  const handleCreate = async (values: CreateProjectAgentSessionCategoryDto) => {
    const { name, description, assignToAllConversationalAgents } =
      createProjectAgentSessionCategorySchema.parse(values)
    const result = await dispatch(
      addProjectAgentSessionCategory({
        name,
        description: description ?? null,
        assignToAllConversationalAgents,
      }),
    )
    // A failure shows a notification and keeps the dialog, with what the person typed.
    if (addProjectAgentSessionCategory.fulfilled.match(result)) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("projectAdmin:agentSessionCategories.addDialogTitle")}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleCreate)} className="flex flex-col gap-4">
            <AgentSessionCategoryNameField autoFocus />
            <AgentSessionCategoryDescriptionField />
            <FormField
              control={form.control}
              name="assignToAllConversationalAgents"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => field.onChange(checked === true)}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">
                    {t("projectAdmin:agentSessionCategories.assignToAllConversationalAgents")}
                  </FormLabel>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("actions:cancel")}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {t("actions:add")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
