import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { type AgentParamsDto, MAX_EMAILS_PER_INVITATION } from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { useId, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { useInviteMembers } from "../api/mutations"
import { invitedEmailSchema, inviteMembersFormSchema } from "../schemas"

export type InviteMembersDialogProps = {
  agent: AgentParamsDto
  onClose: () => void
}

/** The list the form starts with: nobody. */
const NO_EMAIL: string[] = []

/**
 * Invites people to an agent, as the Studio of apps/web does: the person adds emails one by one,
 * then invites them all. Mounted only while open, so each opening starts with an empty list.
 */
export function InviteMembersDialog({ agent, onClose }: InviteMembersDialogProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const invite = useInviteMembers(agent)
  const form = useForm({
    resolver: zodResolver(inviteMembersFormSchema),
    defaultValues: { emails: NO_EMAIL },
  })
  const emails = useWatch({ control: form.control, name: "emails" })
  // The email being typed, which joins the list once it is one and is not there yet.
  const [draft, setDraft] = useState("")
  const [draftError, setDraftError] = useState<"invalid" | "duplicate" | null>(null)
  const maximum = i18n.number(MAX_EMAILS_PER_INVITATION)

  const addDraft = () => {
    const email = draft.trim().toLowerCase()
    if (email === "") return
    if (!invitedEmailSchema.safeParse(email).success) {
      setDraftError("invalid")
      return
    }
    if (emails.includes(email)) {
      setDraftError("duplicate")
      return
    }
    form.setValue("emails", [...emails, email], { shouldValidate: true })
    setDraft("")
    setDraftError(null)
  }
  const handleInvite = form.handleSubmit((values) =>
    invite.mutate(
      // The email is written in the inviter's language: the invited person's is not known yet.
      { emails: values.emails, language: i18n.locale === "fr" ? "fr" : "en" },
      {
        onSuccess: (result) => {
          toast.success(result.emailSent ? t`Invitations sent by email` : t`People invited`)
          onClose()
        },
        onError: () => toast.error(t`Failed to invite people`),
      },
    ),
  )
  return (
    <Dialog
      open
      // While the invitations are sent, the dialog stays: a second call could start otherwise.
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !invite.isPending) onClose()
      }}
    >
      <DialogContent showCloseButton={!invite.isPending}>
        <form onSubmit={handleInvite} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              <Trans>Invite users</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Enter the email addresses of the people who should use this agent. They accept the
                invitation after signing in.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={draftError !== null}>
            <FieldLabel htmlFor={`${id}-email`}>
              <Trans>Email address</Trans>
            </FieldLabel>
            <div className="flex gap-2">
              <Input
                id={`${id}-email`}
                type="email"
                autoFocus
                value={draft}
                placeholder={t`Enter email address`}
                aria-invalid={draftError !== null}
                onChange={(event) => {
                  setDraft(event.target.value)
                  setDraftError(null)
                }}
                onKeyDown={(event) => {
                  // Enter adds the email to the list: it does not send the invitations yet.
                  if (event.key !== "Enter") return
                  event.preventDefault()
                  addDraft()
                }}
              />
              <Button type="button" variant="outline" onClick={addDraft}>
                <Trans comment="Adds the email typed to the list of people to invite">Add</Trans>
              </Button>
            </div>
            {draftError === "invalid" ? (
              <FieldError>
                <Trans>Invalid email address</Trans>
              </FieldError>
            ) : draftError === "duplicate" ? (
              <FieldError>
                <Trans>Email already added</Trans>
              </FieldError>
            ) : null}
          </Field>
          {emails.length > 0 ? (
            <ul aria-label={t`People to invite`} className="flex flex-wrap gap-2">
              {emails.map((email) => (
                <li
                  key={email}
                  className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-sm"
                >
                  {email}
                  <button
                    type="button"
                    aria-label={t`Remove ${email}`}
                    className="rounded-sm text-muted-foreground hover:text-foreground"
                    onClick={() =>
                      form.setValue(
                        "emails",
                        emails.filter((candidate) => candidate !== email),
                        { shouldValidate: true },
                      )
                    }
                  >
                    <XIcon aria-hidden className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {emails.length > MAX_EMAILS_PER_INVITATION ? (
            <p role="alert" className="text-sm text-destructive">
              <Trans>You can invite {maximum} people at most in one go.</Trans>
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={emails.length === 0 || invite.isPending}>
              <Trans comment="Sends the invitations to the people listed">Invite</Trans>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
