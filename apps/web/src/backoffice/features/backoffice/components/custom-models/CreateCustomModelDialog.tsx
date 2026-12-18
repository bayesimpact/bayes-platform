import type { CreateBackofficeCustomModelRequestDto } from "@bayes-platform/api-contracts"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/ui/shad/dialog"
import type { CustomModelType } from "../../backoffice.models"
import { CustomModelForm } from "./CustomModelForm"
import type { CustomModelKind } from "./CustomModelsTable"

export function CreateCustomModelDialog({
  kind,
  types,
  onCreate,
  onClose,
}: {
  kind: CustomModelKind
  types: CustomModelType[]
  /** Resolves to true once saved, so the dialog closes. */
  onCreate: (input: CreateBackofficeCustomModelRequestDto) => Promise<boolean>
  onClose: () => void
}) {
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{kind === "speech" ? "Add a speech model" : "Add a model"}</DialogTitle>
          <DialogDescription>
            {kind === "speech"
              ? "It appears next to the platform speech models in the settings of this workspace's agents. Its server receives the recordings to transcribe and the replies to read aloud."
              : "It appears next to the platform models in the model list of this workspace's agents. Its server receives their conversations."}
          </DialogDescription>
        </DialogHeader>
        <CustomModelForm
          kind={kind}
          types={types}
          defaultValues={{
            name: "",
            baseModel: types[0]?.model ?? "",
            baseUrl: "",
            apiKey: undefined,
            servedModelName: null,
          }}
          typeLocked={false}
          hasStoredKey={false}
          submitLabel="Add"
          onSubmit={async (values) => {
            if (await onCreate(values)) onClose()
          }}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  )
}
