import { Badge } from "@bayes-platform/ui/shad/badge"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/ui/shad/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@bayes-platform/ui/shad/field"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@bayes-platform/ui/shad/item"
import { HistoryIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import type {
  ProjectAgentSessionCategory,
  ProjectAgentSessionCategoryRevision,
} from "@/common/features/projects/projects.models"
import { useAppDispatch } from "@/common/store/hooks"
import {
  deleteProjectAgentSessionCategory,
  listProjectAgentSessionCategoryRevisions,
} from "@/studio/features/projects/projects.thunks"
import { AgentSessionCategoryHistorySheet } from "./AgentSessionCategoryHistorySheet"
import { CreateAgentSessionCategoryDialog } from "./CreateAgentSessionCategoryDialog"
import { UpdateAgentSessionCategoryDialog } from "./UpdateAgentSessionCategoryDialog"

/** The dialog open over the list. One at a time. */
type OpenDialog =
  | { type: "add" }
  | { type: "edit"; category: ProjectAgentSessionCategory }
  | { type: "remove"; category: ProjectAgentSessionCategory }
  | {
      type: "history"
      category: ProjectAgentSessionCategory
      revisions: ProjectAgentSessionCategoryRevision[]
    }

export function ProjectAgentSessionCategoriesForm({
  categories,
  canReadRevisions,
}: {
  categories: ProjectAgentSessionCategory[]
  /** Shows the history button of the categories that changed. */
  canReadRevisions: boolean
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null)
  const closeDialog = () => setOpenDialog(null)
  const categoryToRemove = openDialog?.type === "remove" ? openDialog.category : null

  const handleRemoveCategory = async (categoryToDelete: ProjectAgentSessionCategory) => {
    await dispatch(deleteProjectAgentSessionCategory({ categoryId: categoryToDelete.id }))
    closeDialog()
  }

  // The panel opens once its revisions are there. A failure shows a notification.
  const showHistory = async (category: ProjectAgentSessionCategory) => {
    const result = await dispatch(
      listProjectAgentSessionCategoryRevisions({ categoryId: category.id }),
    )
    if (listProjectAgentSessionCategoryRevisions.fulfilled.match(result)) {
      setOpenDialog({ type: "history", category, revisions: result.payload })
    }
  }

  return (
    <FieldGroup>
      <Field>
        <FieldLabel>{t("projectAdmin:agentSessionCategories.title")}</FieldLabel>
        <FieldDescription>{t("projectAdmin:agentSessionCategories.description")}</FieldDescription>

        {categories.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {t("projectAdmin:agentSessionCategories.empty")}
          </p>
        ) : (
          <ItemGroup className="mt-2 max-w-2xl gap-2">
            {categories.map((category) => (
              <Item key={category.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>
                    {category.name}
                    {category.revision > 1 && (
                      <Badge variant="outline" className="font-normal text-muted-foreground">
                        {t("projectAdmin:agentSessionCategories.revisionBadge", {
                          revision: category.revision,
                        })}
                      </Badge>
                    )}
                  </ItemTitle>
                  <ItemDescription
                    className={category.description ? "line-clamp-none text-wrap" : "italic"}
                  >
                    {category.description ?? t("projectAdmin:agentSessionCategories.noDescription")}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  {/* A category at its first revision has no change to show. */}
                  {canReadRevisions && category.revision > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => showHistory(category)}
                      aria-label={t("projectAdmin:agentSessionCategories.showHistory", {
                        name: category.name,
                      })}
                    >
                      <HistoryIcon />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setOpenDialog({ type: "edit", category })}
                    aria-label={t("projectAdmin:agentSessionCategories.editCategory", {
                      name: category.name,
                    })}
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setOpenDialog({ type: "remove", category })}
                    aria-label={t("projectAdmin:agentSessionCategories.removeCategory", {
                      name: category.name,
                    })}
                  >
                    <XIcon />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </Field>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => setOpenDialog({ type: "add" })}
      >
        <PlusIcon className="mr-2 h-4 w-4" />
        {t("projectAdmin:agentSessionCategories.addCategory")}
      </Button>

      {openDialog?.type === "add" && <CreateAgentSessionCategoryDialog onClose={closeDialog} />}

      {openDialog?.type === "edit" && (
        <UpdateAgentSessionCategoryDialog category={openDialog.category} onClose={closeDialog} />
      )}

      {openDialog?.type === "history" && (
        <AgentSessionCategoryHistorySheet
          category={openDialog.category}
          revisions={openDialog.revisions}
          onClose={closeDialog}
        />
      )}

      <Dialog open={categoryToRemove !== null} onOpenChange={closeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("projectAdmin:agentSessionCategories.removeDialogTitle")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("projectAdmin:agentSessionCategories.removeDialogDescription", {
              name: categoryToRemove?.name,
            })}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDialog}>
              {t("actions:cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => categoryToRemove && handleRemoveCategory(categoryToRemove)}
            >
              {t("actions:remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FieldGroup>
  )
}
