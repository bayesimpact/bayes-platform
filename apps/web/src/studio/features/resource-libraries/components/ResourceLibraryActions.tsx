import { Button } from "@bayes-platform/ui/shad/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@bayes-platform/ui/shad/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/ui/shad/dropdown-menu"
import { MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ConfirmDialog } from "@/common/components/ConfirmDialog"
import { useAppDispatch } from "@/common/store/hooks"
import type { ResourceLibrary } from "../resource-libraries.models"
import { deleteResourceLibrary, updateResourceLibrary } from "../resource-libraries.thunks"
import { ResourceLibraryTitleForm } from "./ResourceLibraryTitleForm"

/**
 * The actions on a library itself, in the header of its page: rename it, delete it. They stay out
 * of the page's body, which lists the resources.
 */
export function ResourceLibraryActions({
  resourceLibrary,
  onDeleted,
}: {
  resourceLibrary: ResourceLibrary
  onDeleted: () => void
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const [openDialog, setOpenDialog] = useState<"rename" | "delete" | null>(null)
  const close = () => setOpenDialog(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="icon" aria-label={t("actions:more")}>
            <MoreHorizontalIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpenDialog("rename")}>
            <PencilIcon className="size-4" />
            {t("actions:rename")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setOpenDialog("delete")}>
            <Trash2Icon className="size-4" />
            {t("actions:delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={openDialog === "rename"} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("resourceLibrary:rename.title")}</DialogTitle>
          </DialogHeader>
          <ResourceLibraryTitleForm
            defaultTitle={resourceLibrary.title}
            isLoading={false}
            submitLabel={t("actions:save")}
            onSubmit={(title) =>
              dispatch(
                updateResourceLibrary({
                  resourceLibraryId: resourceLibrary.id,
                  fields: { title },
                  onSuccess: close,
                }),
              )
            }
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={openDialog === "delete"}
        title={t("resourceLibrary:delete.title")}
        description={t("resourceLibrary:delete.description", { title: resourceLibrary.title })}
        onCancel={close}
        onConfirm={() => {
          dispatch(
            deleteResourceLibrary({
              resourceLibraryId: resourceLibrary.id,
              onSuccess: () => {
                close()
                onDeleted()
              },
            }),
          )
        }}
      />
    </>
  )
}
