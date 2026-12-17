import { Button } from "@bayes-platform/app-ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import {
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  type ProjectParamsDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { FlaskConicalIcon } from "lucide-react"
import { useState } from "react"
import { testCaseDatasetsQueryOptions } from "../api/queries"
import type { TestCaseSource } from "../test-cases"
import { SaveAsTestCaseDialog } from "./SaveAsTestCaseDialog"

export type SaveAsTestCaseProps = {
  project: ProjectParamsDto
  /** What the person may do on the project. */
  projectPermissions: string[]
  source: TestCaseSource
  /** A button with its name, as on a feedback, where an icon alone suits the foot of a reply. */
  hasLabel?: boolean
}

/**
 * Saves a reply of an agent as a test case. It shows only to people who may change the project's
 * datasets, and only when there is a dataset to pick or the right to create one. The button
 * waits until the datasets are known.
 */
export function SaveAsTestCase({
  project,
  projectPermissions,
  source,
  hasLabel = false,
}: SaveAsTestCaseProps) {
  const { t } = useLingui()
  const [isOpen, setIsOpen] = useState(false)
  const canSave = projectPermissions.includes(EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION)
  const canCreateDataset = projectPermissions.includes(
    EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  )
  // useQuery: optional data, which turns the button on once known and holds no page back.
  const { data: datasets } = useQuery({
    ...testCaseDatasetsQueryOptions(project),
    enabled: canSave,
  })
  const isOffered = canSave && (datasets?.length !== 0 || canCreateDataset)
  // A right or the last dataset can go while the dialog is open: it stays, with what was typed.
  if (!isOffered && !isOpen) return null
  return (
    <>
      {hasLabel ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={!datasets}
          onClick={() => setIsOpen(true)}
        >
          <FlaskConicalIcon aria-hidden />
          <Trans>Save as test case</Trans>
        </Button>
      ) : (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                aria-label={t`Save as test case`}
                disabled={!datasets}
                onClick={() => setIsOpen(true)}
              />
            }
          >
            <FlaskConicalIcon aria-hidden />
          </TooltipTrigger>
          <TooltipContent>
            <Trans>Save as test case</Trans>
          </TooltipContent>
        </Tooltip>
      )}
      {isOpen && datasets ? (
        <SaveAsTestCaseDialog
          project={project}
          source={source}
          datasets={datasets}
          canCreateDataset={canCreateDataset}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </>
  )
}
