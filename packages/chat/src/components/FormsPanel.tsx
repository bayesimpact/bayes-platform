import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import type { ConversationFormOutputDto } from "@bayes-platform/chat-contracts"
import { Trans } from "@lingui/react/macro"
import { FormFields } from "./FormFields"

export type FormsPanelProps = {
  /** The id of its tab, under a side panel host. */
  id?: string
  forms: ConversationFormOutputDto[]
  onClose: () => void
}

/**
 * The forms the agents fill in from what the person tells them, in the side panel. They update
 * while the conversation goes on.
 */
export function FormsPanel({ id, forms, onClose }: FormsPanelProps) {
  const isInProgress = forms.some((form) => form.status === "in_progress")
  return (
    <SidePanel
      id={id}
      // Named as the Forms button that opens it, which is its tab's name under a host.
      title={isInProgress ? <Trans>Form in progress</Trans> : <Trans>Completed form</Trans>}
      description={
        <Trans>The answers the agent collected from the conversation, as it fills them in.</Trans>
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-6">
        {forms.map((form) => (
          <section key={form.agentId} className="flex flex-col gap-3">
            {forms.length > 1 ? (
              <h3 className="font-medium">
                {form.agentName ?? (
                  <Trans
                    context="form"
                    comment="The agent that fills in a form, when it has no name"
                  >
                    Agent
                  </Trans>
                )}
              </h3>
            ) : null}
            <FormFields form={form} />
          </section>
        ))}
      </div>
    </SidePanel>
  )
}
