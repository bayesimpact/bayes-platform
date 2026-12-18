import { useState } from "react"
import { useMount } from "@/common/hooks/use-mount"
import { useValue } from "@/common/hooks/use-value"
import { AsyncRoute } from "@/common/routes/AsyncRoute"
import { useAppDispatch, useAppSelector } from "@/common/store/hooks"
import type { AgentRevisionLosingZone } from "../../backoffice.models"
import {
  selectBackofficeProjectDetail,
  selectCustomModels,
  selectProjectModels,
} from "../../backoffice.selectors"
import { backofficeActions } from "../../backoffice.slice"
import { WorkspaceModelsSection } from "./WorkspaceModelsSection"
import { ZoneConflictDialog } from "./ZoneConflictDialog"

/** A change of zones the API refused until confirmed, with the versions that would lose theirs. */
type ZoneConflict = {
  modelName: string
  revisions: AgentRevisionLosingZone[]
  /** Sends the change again with `confirm`. */
  confirm: () => Promise<unknown>
}

/**
 * The models of the workspace on its backoffice page. Rendered once the project detail is loaded:
 * the mount listener reads the project id from it.
 */
export function ProjectWorkspaceModels() {
  const projectModels = useAppSelector(selectProjectModels)
  const customModels = useAppSelector(selectCustomModels)

  useMount({
    actions: {
      mount: backofficeActions.workspaceModelsMount,
      unmount: backofficeActions.workspaceModelsUnmount,
    },
  })

  return (
    <AsyncRoute data={[projectModels, customModels]}>
      <WithData />
    </AsyncRoute>
  )
}

function WithData() {
  const dispatch = useAppDispatch()
  const project = useValue(selectBackofficeProjectDetail)
  const { models, speechModels } = useValue(selectProjectModels)
  const { customModels, types } = useValue(selectCustomModels)
  const projectId = project.id
  const [zoneConflict, setZoneConflict] = useState<ZoneConflict | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)

  const nameOf = (model: string) =>
    [...models, ...speechModels].find((candidate) => candidate.model === model)?.name ?? model

  const confirmZoneChange = async () => {
    if (!zoneConflict) return
    setIsConfirming(true)
    await zoneConflict.confirm()
    setIsConfirming(false)
    setZoneConflict(null)
  }

  return (
    <>
      <WorkspaceModelsSection
        models={models}
        speechModels={speechModels}
        customModels={customModels}
        types={types}
        canUpdate
        onToggle={(model, enabled) =>
          void dispatch(backofficeActions.setProjectModel({ projectId, model, enabled }))
        }
        onLocationsChange={async (model, locations) => {
          const change = { projectId, model: model.model, enabled: model.enabled, locations }
          const result = await dispatch(backofficeActions.setProjectModel(change))
          if (backofficeActions.setProjectModel.rejected.match(result) && result.payload)
            setZoneConflict({
              modelName: model.name,
              revisions: result.payload.revisionsLosingZone,
              confirm: () =>
                dispatch(backofficeActions.setProjectModel({ ...change, confirm: true })),
            })
        }}
        onReset={async (model) => {
          const result = await dispatch(backofficeActions.resetProjectModel({ projectId, model }))
          if (backofficeActions.resetProjectModel.rejected.match(result) && result.payload)
            setZoneConflict({
              modelName: nameOf(model),
              revisions: result.payload.revisionsLosingZone,
              confirm: () =>
                dispatch(backofficeActions.resetProjectModel({ projectId, model, confirm: true })),
            })
        }}
        onCreate={async (input) => {
          const result = await dispatch(backofficeActions.createCustomModel({ projectId, input }))
          return backofficeActions.createCustomModel.fulfilled.match(result)
        }}
        onUpdate={async (customModelId, input) => {
          const result = await dispatch(
            backofficeActions.updateCustomModel({ projectId, customModelId, input }),
          )
          return backofficeActions.updateCustomModel.fulfilled.match(result)
        }}
        onDelete={(customModelId) =>
          void dispatch(backofficeActions.deleteCustomModel({ projectId, customModelId }))
        }
      />
      <ZoneConflictDialog
        modelName={zoneConflict?.modelName ?? ""}
        revisions={zoneConflict?.revisions ?? []}
        isConfirming={isConfirming}
        onConfirm={() => void confirmZoneChange()}
        onCancel={() => setZoneConflict(null)}
      />
    </>
  )
}
