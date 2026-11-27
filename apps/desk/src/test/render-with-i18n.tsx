import { ChatProvider } from "@caseai-connect/chat"
import { I18nProvider } from "@lingui/react"
import { render } from "@testing-library/react"
import type { ReactElement } from "react"
import { i18n } from "@/app/i18n"
import { chat } from "@/features/conversation"

/**
 * Renders a component with the locale the test activated (English by default, in setup.ts), and
 * the app's chat, which the chat's hooks read.
 */
export function renderWithI18n(ui: ReactElement) {
  return render(
    <I18nProvider i18n={i18n}>
      <ChatProvider chat={chat}>{ui}</ChatProvider>
    </I18nProvider>,
  )
}
