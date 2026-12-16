import { Button } from "@bayes-platform/app-ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import {
  type CampaignSessionParamsDto,
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { FlaskConicalIcon } from "lucide-react"
import { useState } from "react"
import { type EvaluationProject, hasProjectPermission } from "@/features/agents"
import { projectConversationDatasetsQueryOptions } from "@/features/conversation-datasets"
import type { TestCaseReply } from "../test-cases"
import { SaveAsTestCaseDialog } from "./SaveAsTestCaseDialog"

export type SaveAsTestCaseProps = {
  /** The tester's session the reply belongs to, in its campaign. */
  session: CampaignSessionParamsDto
  /** The project, for a person who evaluates it: a reviewer alone has none. */
  project: EvaluationProject | undefined
  reply: TestCaseReply
}

/**
 * Saves a reply of a tester's session as a test case. It shows only to a reviewer who may also
 * change the project's datasets, when there is a dataset to pick or the right to create one.
 */
export function SaveAsTestCase({ session, project, reply }: SaveAsTestCaseProps) {
  const { t } = useLingui()
  const [isOpen, setIsOpen] = useState(false)
  const can = (permission: string) =>
    project !== undefined && hasProjectPermission(project, permission)
  const canSave = can(EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION)
  const canCreateDataset = can(EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION)
  // useQuery: optional data, which turns the button on once known and never holds the transcript.
  const { data: datasets } = useQuery({
    ...projectConversationDatasetsQueryOptions(session),
    enabled: canSave,
  })
  const isOffered = canSave && (datasets?.length !== 0 || canCreateDataset)
  // A right or the last dataset can go while the dialog is open: it stays, with what was typed.
  if (!isOffered && !isOpen) return null
  return (
    <>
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
      {isOpen && datasets ? (
        <SaveAsTestCaseDialog
          session={session}
          reply={reply}
          datasets={datasets}
          canCreateDataset={canCreateDataset}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </>
  )
}
