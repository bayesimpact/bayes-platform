import { AgentModel } from "@bayes-platform/api-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { type ComponentProps, useState } from "react"
import { fn } from "storybook/test"
import {
  buildCustomModelTypes,
  customModelFactory,
  projectModelFactory,
} from "@/backoffice/features/backoffice/backoffice.factory"
import { WorkspaceModelsSection } from "@/backoffice/features/backoffice/components/custom-models/WorkspaceModelsSection"

const codeModels = [
  projectModelFactory.build({
    model: AgentModel.Gemini25Flash,
    retirement: { date: "2026-09-30", replacement: "Gemini 3.5 Flash Lite" },
  }),
  projectModelFactory.build({ model: AgentModel.Gemini35Flash }),
  projectModelFactory.build({ model: AgentModel.Gemini35FlashLite }),
  projectModelFactory.build({ model: AgentModel.Gemini4Argon }),
  projectModelFactory.build({ model: AgentModel.Gemma4_26B }),
  projectModelFactory.build({ model: AgentModel.MedGemma10_27B }),
  projectModelFactory.build({ model: AgentModel.Qwen38_27B }),
  projectModelFactory.build({
    model: AgentModel.ClaudeSonnet55,
    selfHosted: false,
    enabled: false,
  }),
  projectModelFactory.build({
    model: AgentModel.Gpt54,
    selfHosted: false,
    enabled: false,
    servedOutsideEu: true,
  }),
]

/**
 * The section with switches, zones and resets that work, as the page does once the API answered:
 * a switch or a zone stores the choice of the workspace, a reset puts the model back as the
 * platform sets it.
 */
function InteractiveSection(props: ComponentProps<typeof WorkspaceModelsSection>) {
  const [models, setModels] = useState(props.models)
  return (
    <WorkspaceModelsSection
      {...props}
      models={models}
      onToggle={(model, enabled) => {
        props.onToggle(model, enabled)
        setModels((current) =>
          current.map((entry) =>
            entry.model === model ? { ...entry, enabled, customized: true } : entry,
          ),
        )
      }}
      onLocationsChange={(model, locations) => {
        props.onLocationsChange(model, locations)
        setModels((current) =>
          current.map((entry) =>
            entry.model === model.model ? { ...entry, locations, customized: true } : entry,
          ),
        )
      }}
      onReset={(model) => {
        props.onReset(model)
        const platformModel = codeModels.find((entry) => entry.model === model)
        setModels((current) =>
          current.map((entry) =>
            entry.model === model && platformModel
              ? {
                  ...entry,
                  enabled: platformModel.enabled,
                  locations: platformModel.locations,
                  customized: false,
                }
              : entry,
          ),
        )
      }}
    />
  )
}

const meta = {
  title: "workspace-models/WorkspaceModelsSection",
  component: WorkspaceModelsSection,
  parameters: { layout: "padded" },
  render: (args) => <InteractiveSection {...args} />,
  decorators: [
    (Story) => (
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold">Demo workspace · Models</h1>
          <p className="text-muted-foreground">Backoffice page of a workspace.</p>
        </div>
        <Story />
      </div>
    ),
  ],
  args: {
    models: codeModels,
    customModels: [],
    types: buildCustomModelTypes(),
    canUpdate: true,
    onToggle: fn(),
    onLocationsChange: fn(),
    onReset: fn(),
    onCreate: fn(async () => true),
    onUpdate: fn(async () => true),
    onDelete: fn(),
  },
} satisfies Meta<typeof WorkspaceModelsSection>

export default meta
type Story = StoryObj<typeof meta>

/** A new workspace: the defaults of the code, nothing added. */
export const Defaults: Story = {}

/** Gemma turned on, and two models added: one already used by agents, one not yet. */
export const WithAddedModels: Story = {
  args: {
    models: codeModels.map((model) =>
      model.model === AgentModel.Gemma4_26B ? { ...model, enabled: true, customized: true } : model,
    ),
    customModels: [
      customModelFactory.build({
        name: "Gemma 4 on the new server",
        baseModel: AgentModel.Gemma4_26B,
        baseUrl: "https://gpu-2.example.org/v1",
        agentCount: 3,
      }),
      customModelFactory.build({
        name: "Qwen test",
        baseModel: AgentModel.Qwen38_27B,
        baseUrl: "https://qwen.example.org/v1",
        hasApiKey: false,
        servedModelName: "qwen-test",
      }),
    ],
  },
}

/**
 * Gemini 3.5 Flash also allowed on the US endpoint, Gemini 3.5 Flash Lite on all three, Gemini 4
 * Argon on the global one only.
 */
export const WithZones: Story = {
  args: {
    models: codeModels.map((model) =>
      model.model === AgentModel.Gemini35Flash
        ? { ...model, customized: true, locations: ["eu" as const, "us" as const] }
        : model.model === AgentModel.Gemini35FlashLite
          ? {
              ...model,
              customized: true,
              locations: ["eu" as const, "us" as const, "global" as const],
            }
          : model.model === AgentModel.Gemini4Argon
            ? { ...model, customized: true, locations: ["global" as const] }
            : model,
    ),
  },
}

/** The zones as someone who cannot change them reads them. */
export const WithZonesReadOnly: Story = {
  args: { ...WithZones.args, canUpdate: false },
}

/** Someone who may read the backoffice but not set the models. */
export const ReadOnly: Story = {
  args: {
    ...WithAddedModels.args,
    canUpdate: false,
  },
}
