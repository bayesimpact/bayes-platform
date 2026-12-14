import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { ConversationParamsDto } from "@bayes-platform/studio-contracts"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import { chat } from "./chat"

/**
 * Loads a playground conversation's messages for its route. A conversation that does not exist,
 * or that is not the person's, is not found.
 */
export async function loadConversation(
  queryClient: QueryClient,
  conversation: ConversationParamsDto,
): Promise<void> {
  await orNotFound(() =>
    queryClient.query({ ...chat.messagesQueryOptions(conversation), staleTime: loaderStaleTime }),
  )
}
