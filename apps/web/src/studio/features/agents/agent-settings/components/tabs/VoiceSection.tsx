import type { AgentModelListDto, UpdateAgentSettingsModelDto } from "@bayes-platform/api-contracts"
import { FormControl, FormDescription, FormItem, FormLabel } from "@bayes-platform/ui/shad/form"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@bayes-platform/ui/shad/select"
import { Switch } from "@bayes-platform/ui/shad/switch"
import type { UseFormReturn } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { AgentTabSectionHeader } from "./AgentTabSectionHeader"
import {
  toVoiceOptionValue,
  VOICE_TASKS,
  type VoiceTask,
  voiceOptionsFor,
} from "./voice-section.helpers"

type Form = UseFormReturn<UpdateAgentSettingsModelDto>

/** The voice of a conversation agent: a switch and a speech model for each task. */
export function VoiceSection({ form, catalog }: { form: Form; catalog: AgentModelListDto }) {
  const { t } = useTranslation()
  return (
    <section className="space-y-4 rounded-lg border p-4">
      <AgentTabSectionHeader
        title={t("agentSettings:model.voice.title")}
        description={t("agentSettings:model.voice.description")}
      />
      {VOICE_TASKS.map((voiceTask, index) => (
        <div key={voiceTask.key} className={index > 0 ? "border-t pt-4" : undefined}>
          <VoiceTaskField form={form} catalog={catalog} voiceTask={voiceTask} />
        </div>
      ))}
    </section>
  )
}

function VoiceTaskField({
  form,
  catalog,
  voiceTask,
}: {
  form: Form
  catalog: AgentModelListDto
  voiceTask: VoiceTask
}) {
  const { t } = useTranslation()
  const options = voiceOptionsFor(catalog, voiceTask.task)
  const selectedValue = toVoiceOptionValue({
    model: form.watch(voiceTask.modelField),
    customModelId: form.watch(voiceTask.customModelField),
  })
  const isOn = selectedValue !== null
  const isSelectedAvailable = !isOn || options.some((option) => option.value === selectedValue)
  const platformOptions = options.filter((option) => !option.addedByWorkspace)
  const workspaceOptions = options.filter((option) => option.addedByWorkspace)

  const pick = (value: string | null) => {
    const option = options.find((candidate) => candidate.value === value)
    form.setValue(voiceTask.modelField, option?.model ?? null, { shouldDirty: true })
    form.setValue(voiceTask.customModelField, option?.customModelId ?? null, {
      shouldDirty: true,
    })
  }

  return (
    <div className="space-y-4">
      <FormItem className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <FormLabel>{t(`agentSettings:model.voice.${voiceTask.key}.title`)}</FormLabel>
          <FormDescription>
            {options.length === 0 && !isOn
              ? t(`agentSettings:model.voice.${voiceTask.key}.none`)
              : t(`agentSettings:model.voice.${voiceTask.key}.description`)}
          </FormDescription>
        </div>
        <FormControl>
          <Switch
            checked={isOn}
            disabled={!isOn && options.length === 0}
            onCheckedChange={(checked) => pick(checked ? (options[0]?.value ?? null) : null)}
          />
        </FormControl>
      </FormItem>

      {isOn && (
        <FormItem>
          <FormLabel>{t(`agentSettings:model.voice.${voiceTask.key}.model`)}</FormLabel>
          <Select value={selectedValue ?? undefined} onValueChange={pick}>
            <FormControl>
              <SelectTrigger className="md:w-1/2">
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {!isSelectedAvailable && selectedValue && (
                <SelectItem value={selectedValue} disabled>
                  {form.getValues(voiceTask.modelField)}
                </SelectItem>
              )}
              {platformOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
              {workspaceOptions.length > 0 && (
                <SelectGroup>
                  <SelectLabel>{t("agentSettings:model.voice.addedModelsGroup")}</SelectLabel>
                  {workspaceOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
          {!isSelectedAvailable && (
            <FormDescription className="text-destructive">
              {t("agentSettings:model.voice.unavailable")}
            </FormDescription>
          )}
        </FormItem>
      )}
    </div>
  )
}
