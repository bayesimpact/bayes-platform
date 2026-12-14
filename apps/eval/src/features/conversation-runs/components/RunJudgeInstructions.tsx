import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentParamsDto, ConversationRunOutputDto } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { BookmarkPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { useSaveJudgeInstruction } from "../api/mutations"
import { judgeInstructionsQueryOptions } from "../api/queries"
import { JudgeInstructionAuthor } from "./JudgeInstructionAuthor"

export type RunJudgeInstructionsProps = {
  run: ConversationRunOutputDto
  agentParams: AgentParamsDto
}

/**
 * The instructions a run gave its judge, in its side panel: who saved them, or a button that saves
 * them, so that the next runs can take them.
 */
export function RunJudgeInstructions({ run, agentParams }: RunJudgeInstructionsProps) {
  const { t } = useLingui()
  const { data: savedInstructions } = useSuspenseQuery(judgeInstructionsQueryOptions(agentParams))
  const saveInstruction = useSaveJudgeInstruction(agentParams)
  const content = run.judgeInstructions
  if (content === null) {
    return (
      <p className="text-muted-foreground">
        <Trans comment="A run whose judge got no instructions">None</Trans>
      </p>
    )
  }
  const saved = savedInstructions.find((instruction) => instruction.id === run.judgeInstructionId)
  const handleSave = () =>
    saveInstruction.mutate(run.id, {
      onSuccess: () => toast.success(t`The instructions are saved for the next runs.`),
      onError: () => toast.error(t`The instructions could not be saved. Try again.`),
    })
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="self-stretch rounded-md border bg-muted/40 p-2 whitespace-pre-wrap wrap-anywhere">
        {content}
      </p>
      {run.judgeInstructionId !== null ? (
        // Saved instructions the list does not hold yet were saved elsewhere meanwhile: the list
        // shows them, and their author, once it is read again.
        saved ? (
          <JudgeInstructionAuthor instruction={saved} className="text-xs text-muted-foreground" />
        ) : null
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleSave}
          disabled={saveInstruction.isPending}
        >
          <BookmarkPlusIcon data-icon="inline-start" aria-hidden />
          <Trans>Save these instructions</Trans>
        </Button>
      )}
    </div>
  )
}
