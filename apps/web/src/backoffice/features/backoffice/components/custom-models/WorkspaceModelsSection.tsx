import type {
  CreateBackofficeCustomModelRequestDto,
  UpdateBackofficeCustomModelRequestDto,
  VertexLocation,
} from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import type { CustomModel, CustomModelType, ProjectModel } from "../../backoffice.models"
import { CustomModelsTable } from "./CustomModelsTable"
import { ModelsPanel } from "./ModelsPanel"
import { ProjectModelsTable } from "./ProjectModelsTable"

/**
 * The two lists of models of a workspace, on its backoffice page: the platform models turned
 * on or off, then the custom models it runs on servers of its own.
 */
export function WorkspaceModelsSection({
  models,
  customModels,
  types,
  canUpdate,
  onToggle,
  onLocationsChange,
  onReset,
  onCreate,
  onUpdate,
  onDelete,
}: {
  models: ProjectModel[]
  customModels: CustomModel[]
  types: CustomModelType[]
  canUpdate: boolean
  onToggle: (model: string, enabled: boolean) => void
  onLocationsChange: (model: ProjectModel, locations: VertexLocation[]) => void
  onReset: (model: string) => void
  onCreate: (input: CreateBackofficeCustomModelRequestDto) => Promise<boolean>
  onUpdate: (id: string, input: UpdateBackofficeCustomModelRequestDto) => Promise<boolean>
  onDelete: (id: string) => void
}) {
  const enabledCount = models.filter((model) => model.enabled).length
  return (
    <div className="grid gap-6">
      <ModelsPanel
        title="Platform models"
        count={
          <>
            <Badge variant="outline" className="gap-1.5 bg-background tabular-nums">
              <span className="size-1.5 rounded-full bg-primary" />
              {enabledCount} enabled
            </Badge>
            <span className="text-xs text-muted-foreground tabular-nums">of {models.length}</span>
          </>
        }
        description="The models the platform provides. Turn on the ones the agents of this workspace can choose, and for a Gemini model check the zones they may run it in. Turning a model off does not change the agents that already use it. A call never runs in a zone less protective than its agent picked."
      >
        <ProjectModelsTable
          models={models}
          canUpdate={canUpdate}
          onToggle={onToggle}
          onLocationsChange={onLocationsChange}
          onReset={onReset}
        />
      </ModelsPanel>
      <CustomModelsTable
        customModels={customModels}
        types={types}
        canUpdate={canUpdate}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </div>
  )
}
