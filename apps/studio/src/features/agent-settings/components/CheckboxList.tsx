import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { useId } from "react"

/** A line of a list of things to tick. */
type CheckboxListItem = {
  id: string
  label: string
  description?: string
  /** A line the person cannot change, such as a category already in use. */
  isLocked?: boolean
}

export type CheckboxListProps = {
  items: CheckboxListItem[]
  /** The ids of the ticked lines. */
  value: string[]
  isDisabled: boolean
  onChange: (value: string[]) => void
}

/** A list of things to tick, each on its line: the tags, the libraries, the categories. */
export function CheckboxList({ items, value, isDisabled, onChange }: CheckboxListProps) {
  const listId = useId()
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => {
        const id = `${listId}-${item.id}`
        return (
          <li key={item.id}>
            <Field orientation="horizontal">
              <Checkbox
                id={id}
                checked={value.includes(item.id)}
                disabled={isDisabled || item.isLocked === true}
                onCheckedChange={(isChecked) =>
                  onChange(
                    isChecked === true
                      ? [...value, item.id]
                      : value.filter((candidate) => candidate !== item.id),
                  )
                }
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <FieldLabel htmlFor={id} className="font-normal">
                  {item.label}
                </FieldLabel>
                {item.description ? <FieldDescription>{item.description}</FieldDescription> : null}
              </div>
            </Field>
          </li>
        )
      })}
    </ul>
  )
}
