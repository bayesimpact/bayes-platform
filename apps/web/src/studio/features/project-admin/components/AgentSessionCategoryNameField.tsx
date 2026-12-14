import { AGENT_SESSION_CATEGORY_NAME_MAX_LENGTH } from "@bayes-platform/api-contracts"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@bayes-platform/ui/shad/form"
import { Input } from "@bayes-platform/ui/shad/input"
import type { TFunction } from "i18next"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

/**
 * The name field of a conversation category, shared by the create and the update forms.
 * It reads the form it sits in, so it goes inside a `Form` whose values hold a `name`.
 */
export function AgentSessionCategoryNameField({
  autoFocus,
  help,
}: {
  autoFocus?: boolean
  /** A hint under the field, for the form that renames a category. */
  help?: string
}) {
  const { t } = useTranslation()
  const { control } = useFormContext<{ name: string }>()

  return (
    <FormField
      control={control}
      name="name"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t("projectAdmin:agentSessionCategories.nameLabel")}</FormLabel>
          <FormControl>
            <Input
              {...field}
              autoFocus={autoFocus}
              maxLength={AGENT_SESSION_CATEGORY_NAME_MAX_LENGTH}
              placeholder={t("projectAdmin:agentSessionCategories.categoryNamePlaceholder")}
            />
          </FormControl>
          {help && <FormDescription>{help}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

/**
 * The resolver option that gives an empty name a translated message: the contract's own message
 * is English and technical.
 */
export function buildCategoryNameError(t: TFunction) {
  return (issue: { code?: string; path?: PropertyKey[] }) =>
    issue.code === "too_small" && issue.path?.[0] === "name"
      ? t("projectAdmin:agentSessionCategories.nameRequired")
      : undefined
}
