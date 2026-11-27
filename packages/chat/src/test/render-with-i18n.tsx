import { i18n } from "@lingui/core"
import { I18nProvider } from "@lingui/react"
import { render } from "@testing-library/react"
import type { ReactElement } from "react"
import type { Chat } from "../api/create-chat"
import { ChatProvider } from "../ChatProvider"
import { createTestChat } from "./test-chat"

/**
 * Renders a component in the language the spec activated (English, the source of the messages, by
 * default, in setup.ts), with a test chat, which the chat's hooks read.
 */
export function renderWithI18n(ui: ReactElement, chat: Chat = createTestChat()) {
  return render(
    <I18nProvider i18n={i18n}>
      <ChatProvider chat={chat}>{ui}</ChatProvider>
    </I18nProvider>,
  )
}
