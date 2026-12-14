import {
  type UpdateProjectAgentSessionCategoryDto,
  updateProjectAgentSessionCategorySchema,
} from "@bayes-platform/api-contracts"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/ui/shad/dialog"
import { Form } from "@bayes-platform/ui/shad/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { ProjectAgentSessionCategory } from "@/common/features/projects/projects.models"
import { useAppDispatch } from "@/common/store/hooks"
import {
  CATEGORY_NAME_TAKEN,
  updateProjectAgentSessionCategory,
} from "@/studio/features/projects/projects.thunks"
import { AgentSessionCategoryDescriptionField } from "./AgentSessionCategoryDescriptionField"
import {
  AgentSessionCategoryNameField,
  buildCategoryNameError,
} from "./AgentSessionCategoryNameField"

/**
 * Changes the name and the description of a category. A change makes a new revision of the
 * category: the classification reads it from the next turn on, and the conversations already
 * classified keep the revision they were classified with.
 */
export function UpdateAgentSessionCategoryDialog({
  category,
  onClose,
}: {
  category: ProjectAgentSessionCategory
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const form = useForm<UpdateProjectAgentSessionCategoryDto>({
    resolver: zodResolver(updateProjectAgentSessionCategorySchema, {
      error: buildCategoryNameError(t),
    }),
    defaultValues: { name: category.name, description: category.description ?? "" },
  })

  const handleUpdate = async (values: UpdateProjectAgentSessionCategoryDto) => {
    const { name, description } = updateProjectAgentSessionCategorySchema.parse(values)
    const result = await dispatch(
      updateProjectAgentSessionCategory({ categoryId: category.id, name, description }),
    )
    if (updateProjectAgentSessionCategory.fulfilled.match(result)) {
      onClose()
    } else if (result.payload === CATEGORY_NAME_TAKEN) {
      form.setError("name", { message: t("projectAdmin:agentSessionCategories.nameTaken") })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {t("projectAdmin:agentSessionCategories.editDialogTitle", { name: category.name })}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleUpdate)} className="flex flex-col gap-4">
            <AgentSessionCategoryNameField
              help={t("projectAdmin:agentSessionCategories.renameHelp")}
            />
            <AgentSessionCategoryDescriptionField autoFocus />
            {category.isUsedInConversation && (
              <p className="text-sm text-muted-foreground">
                {t("projectAdmin:agentSessionCategories.changeAppliesToNext")}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("actions:cancel")}
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
              >
                {t("actions:save")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
