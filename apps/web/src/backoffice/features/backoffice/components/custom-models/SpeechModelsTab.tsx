import type {
  CreateBackofficeCustomModelRequestDto,
  SpeechTask,
  UpdateBackofficeCustomModelRequestDto,
} from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { useMemo } from "react"
import type { CustomModel, CustomModelType, ProjectSpeechModel } from "../../backoffice.models"
import { CustomModelsTable } from "./CustomModelsTable"
import { ModelsPanel } from "./ModelsPanel"
import { SpeechModelsTable } from "./SpeechModelsTable"

const TASKS: {
  task: `${SpeechTask}`
  title: string
  description: string
  noModel: string
  onlyAddedModels: string
}[] = [
  {
    task: "transcription",
    title: "Transcription",
    description:
      "Turns what a person says into text, for the dictation of a message. Without a model on, the agents of this workspace offer no microphone.",
    noModel:
      "The platform offers no transcription model yet. Add one that runs on a server of this workspace below.",
    onlyAddedModels:
      "The platform offers no transcription model yet. This workspace transcribes with the models it added below.",
  },
  {
    task: "synthesis",
    title: "Speech synthesis",
    description:
      "Reads the agent's replies aloud. Without a model on, the replies show no listen button.",
    noModel:
      "The platform offers no speech synthesis model yet. Add one that runs on a server of this workspace below.",
    onlyAddedModels:
      "The platform offers no speech synthesis model yet. This workspace reads aloud with the models it added below.",
  },
]

/**
 * The speech tab on the models page of a workspace: one list per task, since a workspace may
 * dictate without reading aloud, then the speech models it runs on its own servers. A task is on
 * when a model the platform runs is turned on, or when the workspace added a model for it.
 */
export function SpeechModelsTab({
  speechModels,
  customModels,
  types,
  canUpdate,
  onToggle,
  onReset,
  onCreate,
  onUpdate,
  onDelete,
}: {
  speechModels: ProjectSpeechModel[]
  /** The speech models the workspace added. */
  customModels: CustomModel[]
  /** The speech models of the platform a model the workspace adds can run. */
  types: CustomModelType[]
  canUpdate: boolean
  onToggle: (model: string, enabled: boolean) => void
  onReset: (model: string) => void
  onCreate: (input: CreateBackofficeCustomModelRequestDto) => Promise<boolean>
  onUpdate: (id: string, input: UpdateBackofficeCustomModelRequestDto) => Promise<boolean>
  onDelete: (id: string) => void
}) {
  // One stable array per task: TanStack Table resets its state on a new array at each render.
  const tasks = useMemo(
    () =>
      TASKS.map((entry) => ({
        ...entry,
        models: speechModels.filter((model) => model.task === entry.task),
        addedCount: customModels.filter((customModel) => customModel.task === entry.task).length,
      })),
    [speechModels, customModels],
  )

  return (
    <div className="grid gap-6">
      {tasks.map(({ task, title, description, noModel, onlyAddedModels, models, addedCount }) => {
        const isOn =
          addedCount > 0 || models.some((model) => model.enabled && model.hasPlatformServer)
        return (
          <ModelsPanel
            key={task}
            title={title}
            count={
              <Badge variant={isOn ? "outline" : "secondary"} className="gap-1.5 bg-background">
                <span
                  className={
                    isOn
                      ? "size-1.5 rounded-full bg-primary"
                      : "size-1.5 rounded-full bg-muted-foreground"
                  }
                />
                {isOn ? "On" : "Off for every agent"}
              </Badge>
            }
            description={description}
          >
            {models.length > 0 ? (
              <SpeechModelsTable
                models={models}
                canUpdate={canUpdate}
                onToggle={onToggle}
                onReset={onReset}
              />
            ) : (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                {addedCount > 0 ? onlyAddedModels : noModel}
              </p>
            )}
          </ModelsPanel>
        )
      })}
      <CustomModelsTable
        kind="speech"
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
