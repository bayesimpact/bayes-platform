import { FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import { cn } from "cn"
import { type ReactNode, useId } from "react"

export type SwitchSettingProps = {
  title: ReactNode
  description: ReactNode
  isChecked: boolean
  isDisabled: boolean
  className?: string
  onChange: (isChecked: boolean) => void
}

/** A setting that is on or off: what it does on one side, its switch on the other. */
export function SwitchSetting({
  title,
  description,
  isChecked,
  isDisabled,
  className,
  onChange,
}: SwitchSettingProps) {
  const id = useId()
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <div className="flex flex-col gap-1">
        <FieldLabel htmlFor={id}>{title}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </div>
      <Switch id={id} checked={isChecked} disabled={isDisabled} onCheckedChange={onChange} />
    </div>
  )
}
