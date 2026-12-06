import {
  extractPromptVariables,
  GREETING_MESSAGE_MAX_LENGTH,
  updateAgentSettingsGeneralSchema,
} from "@bayes-platform/api-contracts"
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
import { Switch } from "@bayes-platform/ui/shad/switch"
import { Textarea } from "@bayes-platform/ui/shad/textarea"
import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { z } from "zod"
import {
  agentSettingsDiffFileNames,
  findLatestSavedVersion,
} from "@/common/features/agents/agent-settings/agent-settings.functions"
import { selectAgentSettingsHistoryDataByAgentId } from "@/common/features/agents/agent-settings/agent-settings.selectors"
import { updateAgentSettingsGeneral } from "@/common/features/agents/agent-settings/agent-settings.thunks"
import type { Agent } from "@/common/features/agents/agents.models"
import { selectCurrentProjectData } from "@/common/features/projects/projects.selectors"
import { useFeatureFlags } from "@/common/hooks/use-feature-flags"
import { useValue } from "@/common/hooks/use-value"
import { useAppDispatch, useAppSelector } from "@/common/store/hooks"
import { PromptVariablesEditor } from "@/studio/features/agents/prompt-variables/PromptVariablesEditor"
import { type AgentTabFormProps, useAutosave } from "../agent-tab-form.shared"
import { TextDiff } from "../TextDiff"

type FormValues = z.infer<typeof updateAgentSettingsGeneralSchema>

/** The page languages the embedded chat speaks (its `data-locale`), each with its own greeting. */
const GREETING_PAGE_LOCALES = [
  { locale: "en", labelKey: "agentSettings:props.greetingEn" },
  { locale: "fr", labelKey: "agentSettings:props.greetingFr" },
] as const

export function GeneralTab({
  agent,
  agentSettings,
  saveControl,
}: AgentTabFormProps & { agent: Agent }) {
  const [isDiffRequested, setIsDiffRequested] = useState(false)
  // The draft is compared with the newest saved version, the one it started from, not with the
  // version in production, which can be older. Undefined for an agent never saved: it has nothing
  // to compare with. Without a draft the field holds that same version: the diff shows no change.
  const versions = useAppSelector(selectAgentSettingsHistoryDataByAgentId({ agentId: agent.id }))
  const latestSavedVersion = findLatestSavedVersion(versions.value ?? [])
  const savedInstructions = latestSavedVersion?.instructions
  const { t, i18n } = useTranslation()
  const dispatch = useAppDispatch()
  const hasGreetingMessage = agent.type === "conversation"
  const project = useValue(selectCurrentProjectData)
  const { hasFeature } = useFeatureFlags(project)

  const declaredPromptVariables = extractPromptVariables(agentSettings.instructions)
  const showPromptVariables =
    hasFeature("agent-prompt-variables") && declaredPromptVariables.length > 0

  // The {{variables}} defaults are a settings field: edited right under the instructions
  // that declare them, and saved with them.
  const form = useForm<FormValues>({
    resolver: zodResolver(updateAgentSettingsGeneralSchema),
    shouldFocusError: false,
    defaultValues: {
      name: agent.name,
      instructions: agentSettings.instructions,
      greetingMessage: agentSettings.greetingMessage ?? null,
      // Every stored locale is kept, so saving the two fields shown here never drops another one.
      greetingMessagesByLocale: {
        ...(agentSettings.greetingMessagesByLocale ?? {}),
        en: agentSettings.greetingMessagesByLocale?.en ?? "",
        fr: agentSettings.greetingMessagesByLocale?.fr ?? "",
      },
      variables: { ...(agentSettings.variables ?? {}) },
    },
  })
  const { onSubmit } = useAutosave({
    form,
    saveControl,
    save: async ({ changed }) => {
      const fields = { ...changed }
      if ("variables" in changed) fields.variables = variablesPayload(changed.variables ?? {})
      await dispatch(updateAgentSettingsGeneral({ agentId: agent.id, fields })).unwrap()
    },
  })

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4">
        {/* A little more room under the name's description than between two fields. */}
        <div className="pb-3">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("agent:props.name")}</FormLabel>
                <FormControl>
                  {/* The field keeps half the width; its description takes the whole line. */}
                  <Input
                    placeholder={t("agent:props.placeholders.name")}
                    className="md:w-1/2"
                    {...field}
                  />
                </FormControl>
                <FormDescription>{t("agentSettings:props.nameDescription")}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {hasGreetingMessage && (
          <FormField
            control={form.control}
            name="greetingMessage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("agentSettings:props.greeting")}
                  <span className="font-normal text-muted-foreground">
                    {t("agentSettings:props.characterCountWithMax", {
                      current: (field.value ?? "").length.toLocaleString(i18n.language),
                      max: GREETING_MESSAGE_MAX_LENGTH.toLocaleString(i18n.language),
                    })}
                  </span>
                </FormLabel>
                <FormControl>
                  <Textarea
                    placeholder={t("agentSettings:props.placeholders.greeting")}
                    // Two lines tall when empty, then as tall as its text: the page scrolls.
                    className="min-h-16 resize-none font-mono"
                    {...field}
                    value={field.value ?? ""}
                    onChange={(event) =>
                      field.onChange(event.target.value === "" ? null : event.target.value)
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {hasGreetingMessage &&
          GREETING_PAGE_LOCALES.map(({ locale, labelKey }) => (
            <FormField
              key={locale}
              control={form.control}
              name={`greetingMessagesByLocale.${locale}`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {t(labelKey)}
                    <span className="font-normal text-muted-foreground">
                      {t("agentSettings:props.characterCountWithMax", {
                        current: (field.value ?? "").length.toLocaleString(i18n.language),
                        max: GREETING_MESSAGE_MAX_LENGTH.toLocaleString(i18n.language),
                      })}
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      className="min-h-16 resize-none font-mono"
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  {locale === "fr" && (
                    <FormDescription>
                      {t("agentSettings:props.greetingByLocaleDescription")}
                    </FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}

        <FormField
          control={form.control}
          name="instructions"
          render={({ field }) => {
            // Always offered once the agent has a saved version, even with no change. Nothing to
            // compare for an agent never saved, and nothing to show while both texts are empty:
            // the plain field takes them.
            const canShowDiff =
              savedInstructions !== undefined && (savedInstructions !== "" || field.value !== "")
            const isDiffShown = isDiffRequested && canShowDiff
            return (
              <FormItem>
                <div className="flex min-h-8 items-center justify-between gap-4">
                  <FormLabel>
                    {t("agentSettings:props.instructions")}
                    <span className="font-normal text-muted-foreground">
                      {t("agentSettings:props.characterCount", {
                        count: field.value.length,
                        formattedCount: field.value.length.toLocaleString(i18n.language),
                      })}
                    </span>
                  </FormLabel>
                  {canShowDiff && (
                    <label
                      htmlFor="agent-instructions-advanced-mode"
                      className="flex items-center gap-2 font-medium text-sm"
                    >
                      <Switch
                        id="agent-instructions-advanced-mode"
                        checked={isDiffShown}
                        onCheckedChange={setIsDiffRequested}
                      />
                      {t("agentSettings:history.advancedMode")}
                    </label>
                  )}
                </div>
                {isDiffShown && latestSavedVersion && (
                  <p className="text-muted-foreground text-sm">
                    {t("agentSettings:history.advancedModeHint", {
                      revision: latestSavedVersion.revision,
                    })}
                  </p>
                )}
                {isDiffShown ? (
                  // The diff with the saved instructions takes the place of the field, and the
                  // instructions are edited in it.
                  <TextDiff
                    // The editor keeps the text it was opened with: a newly saved version must
                    // restart it from the field, or the next keystroke would bring the old text
                    // back.
                    key={savedInstructions}
                    name={agentSettingsDiffFileNames.instructions}
                    before={savedInstructions}
                    after={field.value}
                    onChange={field.onChange}
                  />
                ) : (
                  <FormControl>
                    {/* It grows with its text, with no height limit: the page scrolls, not the field. */}
                    <Textarea
                      placeholder={t("agentSettings:props.placeholders.instructions")}
                      className="min-h-40 resize-none font-mono"
                      {...field}
                    />
                  </FormControl>
                )}
                <FormMessage />
              </FormItem>
            )
          }}
        />

        {showPromptVariables && (
          <FormField
            control={form.control}
            name="variables"
            render={({ field }) => (
              <PromptVariablesEditor
                title={t("agentSettings:promptVariables.title")}
                description={t("agentSettings:promptVariables.description")}
                fields={declaredPromptVariables.map((name) => ({
                  name,
                  value: field.value?.[name] ?? "",
                }))}
                onChange={field.onChange}
              />
            )}
          />
        )}
      </form>
    </Form>
  )
}

/**
 * The variables payload of the save: blank entries are dropped, and an all-blank map is
 * sent as `null` (no defaults).
 */
function variablesPayload(values: Record<string, string>): Record<string, string> | null {
  const defaults = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value.trim().length > 0),
  )
  return Object.keys(defaults).length > 0 ? defaults : null
}
