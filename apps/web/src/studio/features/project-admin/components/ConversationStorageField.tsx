import { COUNTERS_ONLY_IDLE_MINUTES } from "@bayes-platform/api-contracts"
import { Checkbox } from "@bayes-platform/ui/shad/checkbox"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "@bayes-platform/ui/shad/form"
import { Label } from "@bayes-platform/ui/shad/label"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/ui/shad/radio-group"
import { useId } from "react"
import { useFormContext, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { RetentionPolicyFormValues } from "./ProjectRetentionPolicyForm"

/** What stops working with counters only, said where the choice is made. */
const COUNTERS_ONLY_LIMITS = ["review", "resume", "traces", "outside"] as const

/** The choice between the text of the public conversations and their counters alone. */
export function ConversationStorageField() {
  const { t } = useTranslation()
  const { control } = useFormContext<RetentionPolicyFormValues>()
  // Not `watch`: the React Compiler keeps its first result.
  const isCountersOnly = useWatch({ control, name: "conversationStorage" }) === "counters_only"

  return (
    <div className="flex flex-col gap-4">
      <FormField
        control={control}
        name="conversationStorage"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("projectAdmin:retention.storageLabel")}</FormLabel>
            <FormDescription>{t("projectAdmin:retention.storageHelp")}</FormDescription>
            <FormControl>
              <RadioGroup value={field.value} onValueChange={field.onChange} className="gap-3">
                <StorageOption
                  value="keep"
                  label={t("projectAdmin:retention.keep")}
                  description={t("projectAdmin:retention.keepHelp")}
                />
                <StorageOption
                  value="counters_only"
                  label={t("projectAdmin:retention.countersOnly")}
                  description={t("projectAdmin:retention.countersOnlyHelp", {
                    minutes: COUNTERS_ONLY_IDLE_MINUTES,
                  })}
                />
              </RadioGroup>
            </FormControl>
          </FormItem>
        )}
      />

      {isCountersOnly && (
        <div className="flex flex-col gap-4 rounded-lg border p-4 text-sm">
          <div className="flex flex-col gap-2">
            <p className="font-medium">{t("projectAdmin:retention.limitsTitle")}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              {COUNTERS_ONLY_LIMITS.map((limit) => (
                <li key={limit}>
                  {t(`projectAdmin:retention.limits.${limit}`, {
                    minutes: COUNTERS_ONLY_IDLE_MINUTES,
                  })}
                </li>
              ))}
            </ul>
          </div>
          <FormField
            control={control}
            name="eraseKeptPublicConversations"
            render={({ field }) => (
              <FormItem className="flex items-start gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    className="mt-0.5"
                  />
                </FormControl>
                <div className="flex flex-col gap-1">
                  <FormLabel className="cursor-pointer font-normal">
                    {t("projectAdmin:retention.eraseKept")}
                  </FormLabel>
                  <FormDescription className="text-xs">
                    {t("projectAdmin:retention.eraseKeptHelp")}
                  </FormDescription>
                </div>
              </FormItem>
            )}
          />
        </div>
      )}
    </div>
  )
}

function StorageOption({
  value,
  label,
  description,
}: {
  value: RetentionPolicyFormValues["conversationStorage"]
  label: string
  description: string
}) {
  const id = useId()
  return (
    <div className="flex items-start gap-2">
      <RadioGroupItem value={value} id={id} className="mt-0.5" />
      <Label htmlFor={id} className="flex cursor-pointer flex-col items-start gap-1 font-normal">
        <span>{label}</span>
        <span className="text-muted-foreground text-xs">{description}</span>
      </Label>
    </div>
  )
}
