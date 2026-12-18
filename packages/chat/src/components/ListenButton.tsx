import { Button } from "@bayes-platform/app-ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import type { ConversationParamsDto } from "@bayes-platform/chat-contracts"
import { useLingui } from "@lingui/react/macro"
import { LoaderCircleIcon, PauseIcon, Volume2Icon } from "lucide-react"
import { toast } from "sonner"
import { useReplySpeechUrl } from "../api/mutations"
import { useAudioPlayback } from "../hooks/use-audio-playback"
import { useSpeechAvailability } from "../hooks/use-speech-availability"

export type ListenButtonProps = {
  conversation: ConversationParamsDto
  agentMessageId: string
}

/**
 * Reads one of the agent's replies aloud: the first click asks the platform for its audio, then
 * the button pauses and resumes it. One reply plays at a time. Hidden when the platform does
 * not read aloud.
 */
export function ListenButton({ conversation, agentMessageId }: ListenButtonProps) {
  const { organizationId, projectId, agentId } = conversation
  const speech = useSpeechAvailability({ organizationId, projectId, agentId })
  if (!speech.readAloud) return null
  return <ListenButtonShown conversation={conversation} agentMessageId={agentMessageId} />
}

function ListenButtonShown({ conversation, agentMessageId }: ListenButtonProps) {
  const { t } = useLingui()
  const speechUrl = useReplySpeechUrl(conversation)
  const playback = useAudioPlayback()
  const isLoading = speechUrl.isPending
  const label = playback.isPlaying ? t`Pause the reading` : t`Listen to the reply`

  const handleFailure = (error: unknown) => {
    console.error("The reply could not be read aloud:", error)
    toast.error(t`The reply could not be read aloud. Try again.`)
  }

  const handleClick = () => {
    if (playback.isPlaying) {
      playback.pause()
      return
    }
    if (playback.hasAudio) {
      playback.resume().catch(handleFailure)
      return
    }
    speechUrl.mutate(agentMessageId, {
      onSuccess: (url) => playback.play(url).catch(handleFailure),
      onError: handleFailure,
    })
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            aria-pressed={playback.isPlaying}
            aria-busy={isLoading}
            disabled={isLoading}
            focusableWhenDisabled
            onClick={handleClick}
          />
        }
      >
        {isLoading ? (
          <LoaderCircleIcon
            aria-hidden
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
        ) : playback.isPlaying ? (
          <PauseIcon aria-hidden className="size-3.5" />
        ) : (
          <Volume2Icon aria-hidden className="size-3.5" />
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
