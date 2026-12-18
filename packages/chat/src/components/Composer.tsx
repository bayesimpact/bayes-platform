import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@bayes-platform/app-ui/components/input-group"
import { KbdGroup } from "@bayes-platform/app-ui/components/kbd"
import type { AgentParamsDto } from "@bayes-platform/chat-contracts"
import { plural } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { ArrowUpIcon, FileIcon, PaperclipIcon, XIcon } from "lucide-react"
import { type ChangeEvent, type FormEvent, type ReactNode, useId, useRef } from "react"
import type { OutgoingMessage } from "../chat-messages"
import { useAttachment } from "../hooks/use-attachment"
import { useDictation } from "../hooks/use-dictation"
import { useSpeechAvailability } from "../hooks/use-speech-availability"
import { DictationButton } from "./DictationButton"
import { EnterKey } from "./EnterKey"
import { MessageEditor } from "./MessageEditor"
import { ShiftKey } from "./ShiftKey"

export type ComposerProps = {
  /** The agent the message goes to, which a dictation is transcribed for. */
  agent: AgentParamsDto
  agentName: string
  /** The id of the text field, so the page can put the focus back in it. */
  inputId?: string
  /** The text being written, which an MCP App can also fill in. */
  content: string
  onContentChange: (content: string) => void
  /** Whether a reply is on its way: the message waits until it ends. */
  isBusy: boolean
  /** How many annotations of the replies leave with the message, which can then be empty. */
  annotationCount?: number
  /** How many tasks of the replies the person ticked or unticked, which can leave alone too. */
  taskCount?: number
  /**
   * What the conversation adds to the bar under the text, after the paperclip: a way around
   * its messages, such as the navigator that jumps to one.
   */
  navigation?: ReactNode
  /**
   * What the owner adds to the bar under the text, at its end, joined to the button that sends:
   * a setting of the next message, such as the version of the agent a playground runs. It is
   * one button, or nothing, so the two make one control.
   */
  toolbar?: ReactNode
  /**
   * What the owner draws over the box itself, behind nothing and above nothing it must click:
   * an effect on its border, which may follow whether a reply is on its way. The box is its
   * positioned parent, and gives it its rounded corners to inherit.
   */
  decoration?: (state: { isBusy: boolean }) => ReactNode
  /**
   * Sends the message, which the box clears at once. `restore` puts its text and file back in the
   * box, for a message that could not leave.
   */
  onSend: (message: OutgoingMessage, restore: () => void) => void
}

/**
 * The message box, as the shadcn Prompt Input: Enter sends, Shift+Enter starts a new line, and
 * the paperclip attaches a PDF or an image of up to 10 MB, and the microphone dictates.
 */
export function Composer({
  agent,
  agentName,
  inputId,
  content,
  onContentChange,
  isBusy,
  annotationCount = 0,
  taskCount = 0,
  navigation,
  toolbar,
  decoration,
  onSend,
}: ComposerProps) {
  const { t } = useLingui()
  const sendLabel = useSendLabel(annotationCount, taskCount)
  const attachment = useAttachment()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const dictation = useDictation({ agent, content, onContentChange })
  const speech = useSpeechAvailability(agent)
  const canSend = !isBusy && (content.trim().length > 0 || annotationCount > 0 || taskCount > 0)

  const handleSend = () => {
    if (!canSend) return
    dictation.stop()
    const { file } = attachment
    const sentContent = content.trim()
    const restore = () => {
      onContentChange(sentContent)
      if (file) attachment.pick(file)
    }
    onSend({ content: sentContent, attachment: file ? { file } : null }, restore)
    onContentChange("")
    attachment.clear()
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    handleSend()
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null
    // The same file can be picked again after it was removed.
    event.target.value = ""
    if (picked) attachment.pick(picked)
  }

  const fileName = attachment.file?.name ?? ""
  const sendButton = (
    <InputGroupButton
      type="submit"
      size="icon-sm"
      variant="default"
      // Its colour fills its border too: joined to the owner's button, whose border
      // shows, it would otherwise look a pixel smaller on every side.
      className="relative size-8 rounded-full bg-clip-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
      disabled={!canSend}
      aria-label={sendLabel}
    >
      <ArrowUpIcon aria-hidden />
      {/*
            What leaves with the message, side by side: the tasks ticked or unticked in the
            theme's color, and the annotations in their yellow.
          */}
      {taskCount > 0 || annotationCount > 0 ? (
        <span aria-hidden className="absolute -top-1 -right-1 flex gap-0.5">
          {taskCount > 0 ? (
            <span className={cn(SEND_BUBBLE_CLASS, "bg-primary text-primary-foreground")}>
              {taskCount}
            </span>
          ) : null}
          {annotationCount > 0 ? (
            <span className={cn(SEND_BUBBLE_CLASS, "bg-annotation text-annotation-foreground")}>
              {annotationCount}
            </span>
          ) : null}
        </span>
      ) : null}
    </InputGroupButton>
  )

  return (
    <form className="w-full" onSubmit={handleSubmit}>
      {/*
        A white card with a soft shadow, as in the Claude app. shadcn's group fades out when it
        holds a disabled control, which the send button is while the box is empty: not here.
      */}
      <InputGroup className="rounded-3xl border-border bg-background shadow-sm transition duration-150 hover:shadow-md has-disabled:bg-background has-disabled:opacity-100 has-[[data-slot=input-group-control]:focus-visible]:border-foreground/25 has-[[data-slot=input-group-control]:focus-visible]:shadow-md has-[[data-slot=input-group-control]:focus-visible]:ring-0 dark:bg-card dark:has-disabled:bg-card">
        {decoration?.({ isBusy })}
        {attachment.file ? (
          <InputGroupAddon align="block-start" className="px-3 pt-3">
            <span className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted px-2 py-1 text-xs text-foreground">
              <FileIcon aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 truncate">{fileName}</span>
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                aria-label={t`Remove ${fileName}`}
                onClick={attachment.clear}
              >
                <XIcon aria-hidden />
              </InputGroupButton>
            </span>
          </InputGroupAddon>
        ) : null}
        <div className="relative w-full">
          <MessageEditor
            id={inputId}
            label={t`Message to ${agentName}`}
            describedBy={hintId}
            content={content}
            onContentChange={onContentChange}
            onSubmit={handleSend}
          />
          {/*
            The keys to send and to start a line, drawn as keys where a placeholder would stand:
            a placeholder holds plain text only. The field reads them as its description.
          */}
          <p
            id={hintId}
            className={
              content === ""
                ? "pointer-events-none absolute top-4 left-4 flex flex-wrap items-center gap-1 text-base text-muted-foreground"
                : "sr-only"
            }
          >
            <Trans>
              <EnterKey className="ml-0.5" /> to send
            </Trans>
            <span aria-hidden className="px-1">
              ·
            </span>
            <Trans>
              <KbdGroup>
                <ShiftKey />
                <EnterKey />
              </KbdGroup>{" "}
              for a new line
            </Trans>
          </p>
        </div>
        <InputGroupAddon align="block-end" className="px-3 pb-3">
          <input
            ref={fileInputRef}
            type="file"
            accept={attachment.accept}
            className="hidden"
            tabIndex={-1}
            aria-hidden
            onChange={handleFileChange}
          />
          <InputGroupButton
            size="icon-sm"
            variant="ghost"
            className="rounded-full text-muted-foreground hover:text-foreground"
            aria-label={t`Attach a file`}
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <PaperclipIcon aria-hidden />
          </InputGroupButton>
          {navigation}
          <span className="mr-auto text-xs font-normal text-muted-foreground">
            {isBusy ? <Trans>The agent is answering…</Trans> : null}
          </span>
          {dictation.isSupported && speech.dictation ? (
            <DictationButton status={dictation.status} onToggle={dictation.toggle} />
          ) : null}
          {/*
            The owner's setting of the next message and the button that sends it, as one
            control: a pill whose two halves touch. With no setting, the button stands alone.
          */}
          {toolbar ? (
            <ButtonGroup className="[&>[data-slot]:first-child]:rounded-l-full! [&>[data-slot]:not(:has(~[data-slot]))]:rounded-r-full!">
              {toolbar}
              {sendButton}
            </ButtonGroup>
          ) : (
            sendButton
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}

/** A count on the send button, of the annotations or of the changed tasks. */
const SEND_BUBBLE_CLASS =
  "flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs leading-none font-semibold ring-2 ring-background"

/** The name of the send button, with what leaves with the message. */
function useSendLabel(annotationCount: number, taskCount: number): string {
  const { t } = useLingui()
  const annotations = t({
    message: plural(annotationCount, { one: "# annotation", other: "# annotations" }),
  })
  const tasks = t({
    message: plural(taskCount, { one: "# changed task", other: "# changed tasks" }),
  })
  if (annotationCount > 0 && taskCount > 0) return t`Send with ${annotations} and ${tasks}`
  if (annotationCount > 0) return t`Send with ${annotations}`
  if (taskCount > 0) return t`Send with ${tasks}`
  return t`Send`
}
