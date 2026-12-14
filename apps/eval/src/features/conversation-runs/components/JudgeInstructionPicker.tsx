import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@bayes-platform/app-ui/components/command"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/app-ui/components/popover"
import type { JudgeInstructionOutputDto } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { ChevronsUpDownIcon, PlusIcon } from "lucide-react"
import { useId, useState } from "react"
import { matchScoreOf } from "@/lib/command-search"
import { JudgeInstructionAuthor } from "./JudgeInstructionAuthor"

/** The value of the item that starts new instructions, which no saved id can take. */
const NEW_INSTRUCTIONS_VALUE = "new"

export type JudgeInstructionPickerProps = {
  id: string
  /** The id of the field's label, which names the button with the choice it shows. */
  labelId: string
  /** The saved instructions of the project, newest first. */
  instructions: JudgeInstructionOutputDto[]
  /** The saved instructions picked, none for new ones. */
  selected: JudgeInstructionOutputDto | null
  onSelect: (instruction: JudgeInstructionOutputDto | null) => void
}

/**
 * Picks the instructions a new run gives its judge: new ones, or instructions an evaluator of the
 * project saved, newest first, each with who saved them and when. A search narrows them.
 */
export function JudgeInstructionPicker({
  id,
  labelId,
  instructions,
  selected,
  onSelect,
}: JudgeInstructionPickerProps) {
  const { t } = useLingui()
  const choiceId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const handleSelect = (instruction: JudgeInstructionOutputDto | null) => {
    onSelect(instruction)
    setIsOpen(false)
  }
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            className="w-full justify-between"
            aria-labelledby={`${labelId} ${choiceId}`}
          />
        }
      >
        <span id={choiceId} className="min-w-0 truncate">
          {selected ? selected.content : <Trans>New instructions</Trans>}
        </span>
        <ChevronsUpDownIcon data-icon="inline-end" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-72 p-0">
        {/* The search reads the texts and the authors only: the ids would match its letters. */}
        <Command filter={(_value, search, keywords = []) => matchScoreOf(keywords, search)}>
          <CommandInput placeholder={t`Search the saved instructions`} />
          <CommandList>
            <CommandEmpty>
              <Trans>No saved instructions hold this text.</Trans>
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value={NEW_INSTRUCTIONS_VALUE}
                keywords={[t`New instructions`]}
                data-checked={selected === null}
                onSelect={() => handleSelect(null)}
              >
                <PlusIcon aria-hidden />
                <Trans>New instructions</Trans>
              </CommandItem>
            </CommandGroup>
            {instructions.length > 0 ? (
              <>
                <CommandSeparator />
                <CommandGroup heading={t`Saved instructions`}>
                  {instructions.map((instruction) => (
                    <CommandItem
                      key={instruction.id}
                      value={instruction.id}
                      keywords={[instruction.content, instruction.createdBy?.name ?? ""]}
                      data-checked={selected?.id === instruction.id}
                      onSelect={() => handleSelect(instruction)}
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="line-clamp-2 whitespace-pre-line">
                          {instruction.content}
                        </span>
                        <JudgeInstructionAuthor
                          instruction={instruction}
                          className="text-xs text-muted-foreground"
                        />
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
