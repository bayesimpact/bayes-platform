import type { Meta, StoryObj } from "@storybook/react-vite"
import { type ComponentProps, useState } from "react"
import { fn } from "storybook/test"
import {
  type VoiceSetting,
  VoiceSettingsSection,
} from "@/features/agent-settings/components/VoiceSettingsSection"
import type { ModelOption } from "@/features/agent-settings/model-choices"

/** A speech model of the platform, as the list shows it. */
const platformModel = (model: string, name: string, vendor: string): ModelOption => ({
  value: model,
  choice: { model, customModelId: null },
  name,
  modelId: model,
  vendor,
  tags: ["selfHosted"],
  retirement: null,
  isDisabled: false,
})

/** A speech model the workspace runs on a server of its own. */
const workspaceModel = (id: string, name: string, model: string): ModelOption => ({
  value: `custom:${id}`,
  choice: { model, customModelId: id },
  name,
  modelId: model,
  vendor: null,
  tags: [],
  retirement: null,
  isDisabled: false,
})

const transcriptionModels = [
  platformModel("whisper-large-v3-turbo", "Whisper Large v3 Turbo", "OpenAI"),
  platformModel("voxtral-mini-3b", "Voxtral Mini 3B", "Mistral"),
  workspaceModel(
    "8d1f1b8e-4b1a-4d0e-9a51-2f4c7a0d3e11",
    "Whisper on our server",
    "whisper-large-v3-turbo",
  ),
]

const voiceModels = [platformModel("kyutai-tts-1.6b", "Kyutai TTS 1.6B", "Kyutai")]

/** The section with switches and lists that work, as the Model tab holds them until the person saves. */
function InteractiveSection(props: ComponentProps<typeof VoiceSettingsSection>) {
  const [dictation, setDictation] = useState<VoiceSetting>(props.dictation)
  const [readAloud, setReadAloud] = useState<VoiceSetting>(props.readAloud)
  return (
    <VoiceSettingsSection
      {...props}
      dictation={dictation}
      readAloud={readAloud}
      onDictationChange={(choice) => {
        props.onDictationChange(choice)
        setDictation((current) => ({ ...current, ...choice }))
      }}
      onReadAloudChange={(choice) => {
        props.onReadAloudChange(choice)
        setReadAloud((current) => ({ ...current, ...choice }))
      }}
    />
  )
}

/**
 * The voice of an agent, in its Model tab under the answer generation: a switch for the
 * dictation and one for reading the replies aloud, each with the list of the speech models the
 * workspace turned on in the backoffice.
 */
const meta = {
  title: "Studio/Agent settings/Voice section",
  component: VoiceSettingsSection,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="@container mx-auto max-w-3xl">
        <Story />
      </div>
    ),
  ],
  render: (args) => <InteractiveSection {...args} />,
  args: {
    dictation: { options: transcriptionModels, value: "whisper-large-v3-turbo", isOn: true },
    readAloud: { options: voiceModels, value: null, isOn: false },
    selfHostedBy: null,
    isDisabled: false,
    onDictationChange: fn(),
    onReadAloudChange: fn(),
  },
} satisfies Meta<typeof VoiceSettingsSection>

export default meta
type Story = StoryObj<typeof meta>

/** The workspace offers both: the agent takes dictation with Whisper, and does not read aloud yet. */
export const BothOffered: Story = {}

/** Both on: each shows the model it uses. */
export const BothOn: Story = {
  args: { readAloud: { options: voiceModels, value: "kyutai-tts-1.6b", isOn: true } },
}

/** The workspace offers the dictation alone: reading aloud stays off, and says why. */
export const DictationOnly: Story = {
  args: { readAloud: { options: [], value: null, isOn: false } },
}

/** The workspace offers no speech model: both switches stay off. */
export const NoSpeechModel: Story = {
  args: {
    dictation: { options: [], value: null, isOn: false },
    readAloud: { options: [], value: null, isOn: false },
  },
}

/** Someone who may read the agent's settings but not change them. */
export const ReadOnly: Story = {
  args: { ...BothOn.args, isDisabled: true },
}
