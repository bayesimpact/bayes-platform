import type {
  CreateBackofficeCustomModelRequestDto,
  UpdateBackofficeCustomModelRequestDto,
  VertexLocation,
} from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bayes-platform/ui/shad/tabs"
import { AudioLinesIcon, MessageSquareTextIcon } from "lucide-react"
import { useMemo } from "react"
import {
  type CustomModel,
  type CustomModelType,
  filterCustomModels,
  type ProjectModel,
  type ProjectSpeechModel,
} from "../../backoffice.models"
import { CustomModelsTable } from "./CustomModelsTable"
import { ModelsPanel } from "./ModelsPanel"
import { ProjectModelsTable } from "./ProjectModelsTable"
import { SpeechModelsTab } from "./SpeechModelsTab"

type WorkspaceModelsSectionProps = {
  models: ProjectModel[]
  speechModels: ProjectSpeechModel[]
  /** Every model the workspace added, for text and for speech: each tab keeps its own. */
  customModels: CustomModel[]
  /** Every type a model the workspace adds can run, for text and for speech. */
  types: CustomModelType[]
  canUpdate: boolean
  onToggle: (model: string, enabled: boolean) => void
  onLocationsChange: (model: ProjectModel, locations: VertexLocation[]) => void
  onReset: (model: string) => void
  onCreate: (input: CreateBackofficeCustomModelRequestDto) => Promise<boolean>
  onUpdate: (id: string, input: UpdateBackofficeCustomModelRequestDto) => Promise<boolean>
  onDelete: (id: string) => void
}

/**
 * The models of a workspace, on its backoffice page. Two tabs keep the kinds apart: the models
 * that write the replies, and the models that hear and speak. Each tab lists the platform models
 * turned on or off, then the models the workspace runs on servers of its own.
 */
export function WorkspaceModelsSection({
  speechModels,
  customModels,
  types,
  ...props
}: WorkspaceModelsSectionProps) {
  const text = useMemo(
    () => filterCustomModels({ customModels, types }, "text"),
    [customModels, types],
  )
  const speech = useMemo(
    () => filterCustomModels({ customModels, types }, "speech"),
    [customModels, types],
  )
  const enabledTextCount = props.models.filter((model) => model.enabled).length
  const enabledSpeechCount = speechModels.filter((model) => model.enabled).length
  return (
    <Tabs defaultValue="text">
      <TabsList>
        <TabsTrigger value="text" className="px-3">
          <MessageSquareTextIcon aria-hidden />
          Text generation
          <Badge variant="secondary" className="tabular-nums">
            {enabledTextCount}
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="speech" className="px-3">
          <AudioLinesIcon aria-hidden />
          Speech
          <Badge variant="secondary" className="tabular-nums">
            {enabledSpeechCount}
          </Badge>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="text">
        <WorkspaceTextModels {...props} customModels={text.customModels} types={text.types} />
      </TabsContent>
      <TabsContent value="speech">
        <SpeechModelsTab
          speechModels={speechModels}
          customModels={speech.customModels}
          types={speech.types}
          canUpdate={props.canUpdate}
          onToggle={props.onToggle}
          onReset={props.onReset}
          onCreate={props.onCreate}
          onUpdate={props.onUpdate}
          onDelete={props.onDelete}
        />
      </TabsContent>
    </Tabs>
  )
}

type WorkspaceTextModelsProps = Omit<WorkspaceModelsSectionProps, "speechModels">

/** The models that write the replies: the platform's, then the workspace's own. */
function WorkspaceTextModels({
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
}: WorkspaceTextModelsProps) {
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
        description="The models the platform provides. Turn on the ones the agents of this workspace can choose, and for a Gemini model the zones they may run it in. Turning a model off does not change the agents that already use it. A call never runs in a zone less protective than its agent picked."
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
        kind="text"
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
