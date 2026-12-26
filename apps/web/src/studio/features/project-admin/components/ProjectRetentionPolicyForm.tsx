import { CONVERSATION_RETENTION_MAX_DAYS, updateProjectSchema } from "@bayes-platform/api-contracts"
import { Button } from "@bayes-platform/ui/shad/button"
import { FieldGroup } from "@bayes-platform/ui/shad/field"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@bayes-platform/ui/shad/form"
import { Input } from "@bayes-platform/ui/shad/input"
import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { z } from "zod"
import { ConfirmDialog } from "@/common/components/ConfirmDialog"
import type { Project } from "@/common/features/projects/projects.models"
import { useAppDispatch } from "@/common/store/hooks"
import { updateProject } from "@/studio/features/projects/projects.thunks"
import { ConversationStorageField } from "./ConversationStorageField"

// The retention is always set: no empty value, no zero (#677).
const schema = updateProjectSchema
  .pick({
    conversationRetentionDays: true,
    conversationStorage: true,
    eraseKeptPublicConversations: true,
  })
  .required()

export type RetentionPolicyFormValues = z.infer<typeof schema>

/** The erasure is asked for each time: the saved setting never ticks its box. */
const toFormValues = (project: Project): RetentionPolicyFormValues => ({
  conversationRetentionDays: project.conversationRetentionDays,
  conversationStorage: project.conversationStorage,
  eraseKeptPublicConversations: false,
})

export function ProjectRetentionPolicyForm({ project }: { project: Project }) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const [isConfirmingErasure, setIsConfirmingErasure] = useState(false)

  const form = useForm<RetentionPolicyFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(project),
  })

  const isCountersOnly =
    useWatch({ control: form.control, name: "conversationStorage" }) === "counters_only"

  useEffect(() => {
    form.reset(toFormValues(project))
  }, [project, form])

  const save = async (values: RetentionPolicyFormValues) => {
    await dispatch(updateProject({ payload: { name: project.name, ...values } }))
  }

  const onSubmit = async (values: RetentionPolicyFormValues) => {
    // The box can stay ticked behind a choice that hides it.
    const erase =
      values.conversationStorage === "counters_only" && values.eraseKeptPublicConversations
    if (erase) return setIsConfirmingErasure(true)
    await save({ ...values, eraseKeptPublicConversations: false })
  }

  const onConfirmErasure = form.handleSubmit(async (values) => {
    await save(values)
    setIsConfirmingErasure(false)
  })

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup>
          <ConversationStorageField />
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="conversationRetentionDays"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("projectAdmin:retention.retentionLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1}
                      max={CONVERSATION_RETENTION_MAX_DAYS}
                      value={Number.isFinite(field.value) ? field.value : ""}
                      onChange={(event) =>
                        field.onChange(
                          event.target.value === "" ? Number.NaN : Number(event.target.value),
                        )
                      }
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t("projectAdmin:retention.retentionHelp")}
                    {isCountersOnly && ` ${t("projectAdmin:retention.retentionScopeHelp")}`}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
              {t("actions:save")}
            </Button>
          </div>
        </FieldGroup>
      </form>
      <ConfirmDialog
        open={isConfirmingErasure}
        title={t("projectAdmin:retention.eraseConfirmTitle")}
        description={t("projectAdmin:retention.eraseConfirmDescription")}
        confirmLabel={t("projectAdmin:retention.eraseConfirmAction")}
        isConfirming={form.formState.isSubmitting}
        onConfirm={onConfirmErasure}
        onCancel={() => setIsConfirmingErasure(false)}
      />
    </Form>
  )
}
