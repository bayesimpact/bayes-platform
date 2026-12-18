import { InputGroupButton } from "@bayes-platform/app-ui/components/input-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { useNow } from "@bayes-platform/frontend-lib"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { LoaderCircleIcon, MicIcon, SquareIcon } from "lucide-react"
import { useState } from "react"
import type { DictationStatus } from "../hooks/use-dictation"

/** How often the time of a recording moves on. */
const SECOND_IN_MILLISECONDS = 1000

export type DictationButtonProps = {
  status: DictationStatus
  onToggle: () => void
}

/**
 * The microphone of the message box: it starts recording, then stops, and waits while the
 * platform turns the recording into text. A recording shows its time.
 */
export function DictationButton({ status, onToggle }: DictationButtonProps) {
  const { t } = useLingui()
  const labels: Record<DictationStatus, string> = {
    idle: t`Dictate your message`,
    recording: t`Stop the dictation`,
    transcribing: t`Writing what you said`,
  }
  const label = labels[status]
  const isRecording = status === "recording"
  return (
    <div className="flex items-center gap-1">
      {isRecording ? <RecordingTime /> : null}
      <Tooltip>
        <TooltipTrigger
          render={
            <InputGroupButton
              size="icon-sm"
              variant={isRecording ? "default" : "ghost"}
              aria-label={label}
              aria-pressed={isRecording}
              aria-busy={status === "transcribing"}
              disabled={status === "transcribing"}
              onClick={onToggle}
              className={cn(
                "size-8 rounded-full transition-colors duration-200",
                !isRecording && "text-muted-foreground hover:text-foreground",
              )}
            />
          }
        >
          {status === "idle" ? <MicIcon aria-hidden /> : null}
          {isRecording ? (
            <SquareIcon
              aria-hidden
              className="animate-pulse fill-current motion-reduce:animate-none"
            />
          ) : null}
          {status === "transcribing" ? (
            <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </div>
  )
}

/** The time of the recording, from its start: `0:07`. */
function RecordingTime() {
  const [startedAt] = useState(() => Date.now())
  const now = useNow(SECOND_IN_MILLISECONDS, true)
  const seconds = Math.max(0, Math.floor((now - startedAt) / SECOND_IN_MILLISECONDS))
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
  return (
    <span className="text-xs tabular-nums text-muted-foreground" role="timer">
      {time}
    </span>
  )
}
