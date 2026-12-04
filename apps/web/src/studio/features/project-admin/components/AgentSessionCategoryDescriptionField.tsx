import { AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH } from "@bayes-platform/api-contracts"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@bayes-platform/ui/shad/form"
import { Textarea } from "@bayes-platform/ui/shad/textarea"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

/**
 * The description field of a conversation category, shared by the create and the update forms.
 * It reads the form it sits in, so it goes inside a `Form` whose values hold a `description`.
 */
export function AgentSessionCategoryDescriptionField({ autoFocus }: { autoFocus?: boolean }) {
  const { t } = useTranslation()
  const { control } = useFormContext<{ description?: string | null }>()

  return (
    <FormField
      control={control}
      name="description"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t("projectAdmin:agentSessionCategories.descriptionLabel")}</FormLabel>
          <FormControl>
            <Textarea
              {...field}
              value={field.value ?? ""}
              rows={3}
              autoFocus={autoFocus}
              maxLength={AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH}
              placeholder={t("projectAdmin:agentSessionCategories.descriptionPlaceholder")}
            />
          </FormControl>
          <FormDescription>
            {t("projectAdmin:agentSessionCategories.descriptionHelp")}{" "}
            {t("projectAdmin:agentSessionCategories.charactersUsed", {
              count: (field.value ?? "").length,
              max: AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH,
            })}
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
