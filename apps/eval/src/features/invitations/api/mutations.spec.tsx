import { useQuery } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildInvitedParticipantWorld } from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderWithQueryClient } from "@/test/render-with-query-client"
import { useAnswerInvitation } from "./mutations"
import { myInvitationsQueryOptions } from "./queries"

/** The list of a person's invitations as a page reads it, with the button that accepts the first. */
function InvitationsList() {
  // useQuery: no loader starts the list in this spec, which reads it empty until it loads.
  const { data: invitations = [] } = useQuery(myInvitationsQueryOptions())
  const answer = useAnswerInvitation()
  const [first] = invitations
  return (
    <>
      <p>{`${invitations.length} listed`}</p>
      {answer.isSuccess && <p>Answered</p>}
      {first && (
        <button
          type="button"
          onClick={() =>
            answer.mutate({
              invitationId: first.id,
              targetName: first.targetName,
              answer: "accept",
            })
          }
        >
          Accept
        </button>
      )}
    </>
  )
}

function renderInvitationsList() {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  return renderWithQueryClient(
    <RouterContextProvider router={router}>
      <InvitationsList />
    </RouterContextProvider>,
  )
}

describe("useAnswerInvitation", () => {
  it("leaves the list a page shows as it is once an accepted invitation opens the app", async () => {
    // The page of a person without access gives way to the app once the workspace shows it: a
    // list emptied before that would tell the person who just joined that they have no access.
    const world = buildInvitedParticipantWorld()
    world.myInvitations = world.myInvitations.slice(0, 1)
    server.use(...worldHandlers(world))
    renderInvitationsList()

    await userEvent.click(await screen.findByRole("button", { name: "Accept" }))

    expect(await screen.findByText("Answered")).toBeInTheDocument()
    expect(screen.getByText("1 listed")).toBeInTheDocument()
  })

  it("reloads the list once an accepted invitation leaves the person without access", async () => {
    const world = buildInvitedParticipantWorld()
    world.myInvitations = world.myInvitations
      .slice(0, 1)
      .map((entry) => ({ ...entry, grantsCampaignRole: null }))
    server.use(...worldHandlers(world))
    renderInvitationsList()

    await userEvent.click(await screen.findByRole("button", { name: "Accept" }))

    await waitFor(() => expect(screen.getByText("0 listed")).toBeInTheDocument())
  })
})
