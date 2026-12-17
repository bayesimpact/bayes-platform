# AGENTS.md (apps/desk)

The Desk: where project members use the published agents of their projects. It follows the shared
rules of [docs/frontend/conventions.md](../../docs/frontend/conventions.md), and
[ADR 0031](../../docs/adr/0031-frontend-stack-for-agent-built-apps.md) keeps the reasons.
[docs/frontend/shared-packages.md](../../docs/frontend/shared-packages.md) lists the packages
it shares with the other apps, and their limits. This file
holds what is specific to the Desk.

## The Desk at a glance

- Served under `/app/` (Vite's `base`, `appBasePath` in `src/app/config.ts`, the router's
  `basepath`). The URLs of today's Desk stay: `/app/o/$organizationId/p/$projectId` and the agent
  pages below it. `/app` is the home, and `/app/o/$organizationId` redirects to it.
- Contracts: `@bayes-platform/desk-contracts` (`packages/desk-contracts`), one folder per area
  (`account`, `agent-sessions`, `agents`, `conversations`, `documents`, `extractions`,
  `invitations`, `memories`, `organizations`, `projects`), with `common/` for the paths every
  route starts with, the route helper and the error body it re-exports from
  `@bayes-platform/schema-route` (`packages/schema-route`), and a `Desk{Area}Routes` object per
  area (`extractions` has two: documents and CSV files). The chat's schemas and routes come
  from `@bayes-platform/chat-contracts` (`packages/chat-contracts`), which it re-exports, as
  Evaluation's contracts do: `DeskConversationsRoutes` adds them, under the `live` sessions, to
  the creation and the deletion of a conversation, and `DeskDocumentsRoutes` is the documents'
  routes under `desk/`. The params every route extends (`AgentParamsDto`,
  `ConversationParamsDto`) come from it too. It
  describes the `desk/` routes the Desk calls and the fields it reads, and the API serves these
  routes with the same schemas.
- Endpoints: the Desk calls only its own endpoints, under `desk/`, with one exception: a resource
  card links to a library file at `organizations/.../resource-libraries/.../resources/.../file`
  (`toResourceUrl` of `@bayes-platform/frontend-lib`), outside `desk/` and the contracts, until a
  Desk route serves it.
  `DeskModule` (`apps/api/src/domains/desk/`) serves the `desk/` routes with `@SchemaRoute`, and
  each one copies the endpoint the Desk called before, with the same permission on the same
  resource. A new or changed endpoint is contract first (`docs/frontend/conventions.md`,
  Endpoints). The sidebar reads `desk/me`, then `desk/projects/mine`, `desk/organizations/mine`
  and the agents of each project that grants `desk.ui.read`, as apps/web does, under one query
  (`deskAgentsQueryOptions` in `features/agents`), and the person's invitations every minute. It
  keeps the agents whose
  `permissions` hold the session key of their type (`AGENT_SESSION_CREATE_PERMISSIONS`): the API
  also lists the agents a project evaluator only reads.
- MCP Apps: a card runs in the sandbox of `@bayes-platform/mcp-app-host`
  (`packages/mcp-app-host`). The `useMcpApp` hook, `McpAppCard`, the placeholder and the lookup of
  an app's HTML (`findMcpAppHtml`) live in `packages/chat`, which exports none of them: the view of a reply
  uses them. A card that cannot render gives way to a notice (`McpAppNotice`) and the tool's text,
  and the chat reports it once to `desk/.../messages/mcp-app-failures`, a temporary route that only logs
  until the apps have an error tracker. The app writes nothing for it: `createChat` builds the
  call from the conversation's routes.
- Sign-in: `@bayes-platform/sign-in` (`packages/sign-in`). Only `src/lib/auth/` imports it:
  `session.ts`, which the rest of the
  Desk reads, and `adopt-desk-session.ts`, the move of the session the Desk held on its own before
  every app shared one. The sign-in uses the install's client and comes back to
  `<origin>/app/auth/callback` (`<origin>/app/` after sign-out). Its session is the one every app
  of the origin shares: the stored user under apps/web's key (`oidc.user:`), refreshed under the
  same Web Lock (`oidc-token-refresh`), and followed when another app signs out or switches
  account. Only the state of its own sign-ins stays under `desk.oidc.`.
- Sign-in problems never loop. A 401 whose message the API uses to refuse a person raises a
  `SignInRefusedError`, shown as a page that says why. An automatic sign-in starts at most once
  every 30 seconds (`SignInLoopError` beyond), and a callback whose OIDC state was lost retries
  once a minute at most. Queries never retry these errors.
- Terms: the layout of the signed-in pages waits for `me` and shows the terms to accept before any
  page, as apps/web does. It is the one section that holds its pages back, on purpose.
- Configuration: the API injects `window.__CONFIG__` when it serves the Desk, from the `WEB_*`
  variables it gives apps/web (`helpCenterUrl`, the `oidc*` keys), and the version it runs
  (`appVersion`, `gitSha`), which the user menu shows; in dev, the `VITE_*` values of
  `apps/desk/.env` stand in (see `.env-example`).
- New releases: each production build gets an id, which it knows (`buildId` in
  `src/app/config.ts`) and publishes in `version.json` beside its files (`publishBuildId` in
  `vite.config.ts`). The API only serves that file with `Cache-Control: no-cache`, so no cache on
  the way keeps it. The root route polls that file every minute while the
  tab is visible (`features/releases`) and hands its id to `appUpdate` (`src/lib/app-update.ts`).
  Another build counts as new once it alone was published for a minute, so a rolling deployment
  does not announce the old build, and at once when Vite cannot load a chunk of this tab's build
  (`vite:preloadError`). Then `NewReleaseBanner`, at the top of every signed-in page, offers the
  reload, which the person chooses; `useReloadWhenSafe`, in the root route, turns the next move to
  another page into a full load of that page, unless a mutation is on its way; and
  `RouteErrorState` offers a reload, not a retry. The Desk never reloads the page the person is on
  by itself. Dev, the tests and Storybook have no build id, and poll nothing.

## Commands

Run them from the repository root.

| Command | What it does |
|---|---|
| `npm run dev -w @bayes-platform/desk` | Dev server on port 5177 at `/app/`, forwarding `/api` to the local API |
| `npm run storybook -w @bayes-platform/desk` | Storybook on port 6009: the whole Desk on the MSW handlers, with no API and no sign-in, one story per state of its world |
| `npm run check -w @bayes-platform/desk` | Typecheck, Biome, the component files check, dependency-cruiser, knip, translation checks and Vitest |
| `npm run test -w @bayes-platform/desk` | Vitest alone; `npx vitest run <path>` in `apps/desk` runs one spec |
| `npm run i18n:extract -w @bayes-platform/desk` | Writes every message to `src/locales/en.po` and to the catalog of each other language of `lingui.config.ts`, and the texts of the shared packages to their own catalogs (`packages/app-ui/src/locales/` and `packages/chat/src/locales/`), without line numbers, to translate in the same change |
| `npm run build -w @bayes-platform/desk` | The production build, in `apps/desk/dist` |
| `npm run preview -w @bayes-platform/desk` | Serves that build on port 5178 at `/app/` |

In a worktree with an environment, never start `dev` on the host: the environment's `desk` service
runs it, under the `desk` profile (`bayes wt up --with desk`), at `<WT_ORIGIN>/app/`. Its Storybook
runs under the `storybook-desk` profile (`bayes wt up --with storybook-desk`, or the `front`
preset), at `<WT_SCHEME>://<name>-desk-storybook.<WT_TOOLS_DOMAIN>`, the link to share. The browser
of Claude Desktop blocks the scripts of that public domain: open it there at
`http://<name>-desk-storybook.connect.localhost:8800`, which the environment serves too. In the
main checkout, `npm run storybook -w @bayes-platform/desk` serves it on port 6009, with its MCP
server at `/mcp` (`storybook-desk` in `.mcp.json`). The `storybook-screenshot` skill captures its
stories, with `--base-url` for an environment's.

## Reference files

Before writing a kind of code, read the file that shows it here and imitate it: each one follows
the conventions as they stand. When a rule changes, its reference file changes in the same PR.

| Kind of code | Reference |
|---|---|
| A route with its loader, search params, pending and error components | `src/routes/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/csv-runs/$csvRunId.tsx` |
| A loader | `src/features/extraction/load-extraction.ts` |
| Query keys and query options | `src/features/account/api/keys.ts`, `src/features/account/api/queries.ts` |
| A mutation and its cache refresh | `src/features/account/api/mutations.ts` |
| A form | `src/features/account/components/EditNameDialog.tsx` |
| A table, its columns and its skeleton | `src/features/extraction/components/CsvRecordsTable.tsx`, `csv-record-columns.tsx`, `CsvRecordsSkeleton.tsx` |
| A stream | `packages/chat/src/api/stream-reply.ts`, which calls the client the app gives; a stream of another feature calls `apiStreamResponse` of `@/lib/api-client` directly |
| A route's spec | `src/routes/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/csv-runs/$csvRunId.spec.tsx` |
| An MSW handler and its factory | `src/test/msw/extraction-handlers.ts`, `src/test/factories/extractions.factory.ts` |
| A story | `src/stories/Extraction.stories.tsx` |

## Where things are

- The home: `src/routes/_authenticated/index.tsx`, which opens the agent the person opened
  last, through `features/agents` (`recent-agents.ts`: the device remembers five, in
  `localStorage`, the newest first, and reads the one agent kept under `desk.lastAgentId`
  before), whose `listDeskProjects` keeps the projects that open the Desk. The user menu
  reads the `me` query of `features/account`.
- The command center that switches agent (`AgentCommandCenterProvider` in `features/agents`,
  around an agent's pages): ⌘K, or Ctrl+K outside Apple systems, and the button at the top of
  the sidebar open it. With several projects, each has its tab under the search, with its
  number of agents, and the list holds the agents of one project at a time, by type
  (`AgentCommandSearch`, `CommandCenterProjectTabs`, on `useCommandCenterTabs` and the pure
  functions of `command-center.ts`). The tabs go on as many lines as they need, and scroll
  sideways on a phone. With several organizations, the row of the tabs starts with the menu
  of the organization whose projects they are (`CommandCenterOrganizationMenu`), the one of
  the agent on screen first. Once the person opened two agents, a first tab, Recent, lists
  the agents opened last, the one on screen first, and the list opens on it. A search and
  the recent agents span every organization. The keys stay in the search: the arrows move
  in the list, and a digit opens the tab of its rank while the search is empty. Tab and
  Shift+Tab go to the next and the previous stop of the row, around the ends: the menu of
  the organization, then the tabs, so the keyboard reaches the menu (`keyStopOf` in
  `command-center-row.ts`). A tab or an organization just picked gives the
  focus back to the search and the keys to the first line of the list. The foot names these
  keys (`CommandCenterKeys`), the digits only while the search is empty. A person with one project gets no tab: the recent agents head
  the list once there are more than five agents. A person with a single agent gets no
  command center. It is the Studio's command center, written here again since no app imports
  another's code: a change to one is made in the other by hand. The Studio alone creates a
  workspace from it.
- The layout of every signed-in page, with the session check and the terms to accept:
  `src/routes/_authenticated.tsx`. The sidebar's footer, with the user menu and the invitations:
  `src/routes/-components/DeskSidebarFooter.tsx` (the router ignores `-` folders). The sign-in
  callback: `src/routes/auth/callback.tsx`, whose problems `signInCallbackProblemOf`
  (`@bayes-platform/sign-in`) tells apart and `components/shared/SignInCallbackErrorPage.tsx`
  explains.
- An agent's pages: `src/routes/_authenticated/o/$organizationId/p/$projectId/a/$agentId/`, with
  a conversation (`features/conversation`) or, for an extraction agent, `extraction/` and its
  document runs, CSV setups and CSV runs (`features/extraction`). The sidebar's history is
  `features/history`, the agent switcher and the agents' guards (`requireAgentType`,
  `hasSourcesTool`) `features/agents`, what an agent remembers `features/memory`, the envelope of
  invitations `features/invitations`, the terms and the name `features/account`. Each feature's
  route loaders sit in its `load-*.ts`.
- The shadcn components, the design tokens and the stylesheet shadcn relies on come from
  `@bayes-platform/app-ui` (`packages/app-ui`), which the Desk shares with Evaluation:
  `src/styles/global.css` imports its `globals.css`, then the chat's stylesheet
  (`@bayes-platform/chat/chat.css`, which holds the chat's tokens and highlights), then holds the
  Desk's own rules. `npx shadcn add`, run in
  `apps/desk`, writes into the package. The sidebar takes each install's color from its
  `theme.css` (`docs/frontend/conventions.md`, UI and styling).
- The side panel comes from `@bayes-platform/app-ui`: `SidePanelHostProvider`, in
  `src/routes/_authenticated.tsx`, holds its tabs and its shortcut, ⌘J (Ctrl+J outside Apple
  systems), and `DeskShell` puts `SidePanelHost` beside the page's column, the whole height of the
  window, with the bar's one button (`SidePanelHostToggle`) after the page's actions. Each panel
  is a `SidePanel` (`compositions/SidePanel`), a tab of the host while the page renders it. The
  panel that shows what the person picked is one tab, which the next pick fills again and
  brings in front, with the focus (`useShowSidePanelTab`, called where the person picks): the
  document of an extraction (`DocumentPanel`, its tab `document`) and a CSV row (`CsvRecordPanel`,
  `csv-row`), whose ids `features/extraction/side-panel-tabs.ts` holds. The host makes the page behind inert where it covers it, and folds the
  sidebar when it opens or stretches so wide that the page, its previous sibling, keeps less than
  480 px. `DeskShell` gives it the key of the width it saves, `desk.sidePanelWidth`, under which
  the panel also keeps whether the person asked for the whole window. Once hidden, the sidebar
  peeks over the page, below the bar, while the pointer rests on its button or on it
  (`useSidebarPeek` of `@bayes-platform/frontend-lib`); a click pins it. `DeskShell` keeps the
  sidebar open or hidden as the person left it (`desk.sidebarOpen`, `useStoredFlag` of
  `@bayes-platform/frontend-lib`), and its width (`desk.sidebarWidth`). A side panel that needs the room folds it for the visit alone, through
  `SidebarFoldContext`, which the device does not keep.
- `HeaderActions` for the actions of the bar above the page comes from `@bayes-platform/app-ui`
  (`compositions/HeaderActions`): `DeskShell` gives it the element of the bar through
  `HeaderActionsContext`.
- The interface says workspace where the code says project: no text, label, placeholder or
  `aria-label` shows the word project to a person, in any language. Identifiers, comments and
  these docs keep project, as the API and the contracts do.
- Shared compositions, in `src/components/shared/`: `DataTable` for every table,
  `ChoiceMenu` for one choice among a few, as a button and a menu,
  `RunStateIcon` for where a run stands, `NewReleaseBanner` for a new release. Code and JSON show
  in the `HighlightedCodeBlock` of `@bayes-platform/chat`. The Markdown, the code block and the
  field texts (`fieldLabelOf`, `fieldTextOf`) that the extraction uses come from that package too.
  The compositions that know no feature (`SidePanel`, `SidePanelHostProvider`, `SidePanelHost`,
  `SidePanelHostToggle`, `ResizeHandle`, `HeaderActions`, `CopyButton`, `RelativeTime`,
  `ExternalLink`, `ShortcutKeys`) come from `@bayes-platform/app-ui/compositions/<Name>`, and the
  hooks `useSidePanelOpener`, `useShowSidePanelTab` and `useStoredPanelOpening` from
  `compositions/use-side-panel-opener`, `compositions/use-show-side-panel-tab` and
  `compositions/use-stored-panel-opening`. Shared hooks sit in `src/hooks/`
  (`useAbortOnUnmount`, `useIsNewReleaseOut`, `useReloadWhenSafe`), and shared logic in
  `src/lib/`: `not-found.ts`, `agent-params.ts`, `run-state.ts`, `is-record.ts`, `app-update.ts`.
  The hooks and helpers the Desk shares with Evaluation and the Playground come from
  `@bayes-platform/frontend-lib` (`packages/frontend-lib`, whose `src/index.ts` lists them).
- A conversation keys its messages by position: a message keeps its element when its id changes
  (the local id, then the server's), which the message scroller would read as a new message to
  scroll to.
- The chat comes from `@bayes-platform/chat` (`packages/chat`): its logic, its hooks, its calls to
  the API, its components, its Markdown, its texts and its stylesheet. The Desk keeps four
  things. `src/features/conversation/chat.ts` creates the Desk's chat object with `createChat`:
  its routes (conversation and documents) and the functions of its API client, its settings
  (`host`, `mcpAppSandboxOrigin`, `speechLanguageOf`), the texts that name the Desk (`texts`, as
  messages of the Desk's own catalog, written with `msg`) and what the Desk refreshes when a tool
  runs (`onToolCalled`) and when a reply ends (`onReplySettled`). `ConversationPage`
  (`src/features/conversation/components/`) is the owner of a conversation: it renders the
  package's `ConversationView` and gives it its slots, the forms of the history (`forms`), the
  conversation's menu (`headerEnd`), the memory's panel (`sidePanel`) and the memory's proposals
  under a reply (`renderReplyExtras`). The memory is a tab of the side panel (`MemoryPanel`, its
  tab `memory`, the same from one conversation to the next), beside the chat's own, the forms and
  each resource a reply opens: no panel closes another. `useMemoryOpener` makes it the page's
  default opener, « Memory (N) », while the agent remembers a fact or its tab is open
  (`isMemoryOffered`): the bar's side panel button and ⌘J open it first. The device keeps the
  memory's panel open or closed as the person left it
  (`useMemoryPanel`, on `useStoredPanelOpening` of `app-ui`, `desk.memoryPanelOpen`): left open, it shows again, without the focus, beside
  a conversation that opens on an agent that remembers something, decided once: a fact the agent
  saves later opens nothing (`hooks/use-memory-panel.ts`). `src/routes/_authenticated.tsx` gives the chat object to `<ChatProvider>`, and
  `StoryProviders` does the same in the stories (the route specs render the route): a hook of the
  package throws outside a provider. The Desk loads the package's catalog next to its own
  (`SHARED_CATALOGS` in `src/app/i18n.ts`, and `src/app/i18n.spec.ts` compares every pair of
  catalogs). A message keeps the results of its tool calls, in which the Desk reads the facts its
  memory saved (`savedMemoryIdsOf` of `features/memory`): the package knows no memory. The
  feature's `api/` keeps `mutations.ts` for `useStartConversation`, which only the Desk has. A
  change to the chat's components, Markdown or texts is a change to `packages/chat`, and reaches
  Evaluation too (`docs/frontend/shared-packages.md`).
- The API client: `src/lib/api-client.ts`, which creates the client of
  `@bayes-platform/api-client` (`packages/api-client`) on the app's session. The query client:
  `src/app/query-client.ts`, with the retry rule of that package (`shouldRetryQuery`).
- The mocked API: `src/test/msw/handlers.ts` and `extraction-handlers.ts`, written with
  `mockRoute` and `mockStreamRoute` (`src/test/msw/mock-route.ts`) and fed by the factories of
  `src/test/factories/`, whose `desk-world.factory.ts` builds the worlds. `src/test/setup.ts` gives
  each test a fresh world, a signed-in session, empty storage and no new release; a spec overrides
  a route with `server.use(mockRoute(...))`. Its URLs come from `src/test/desk-urls.ts`.
- The stories, in three folders of Storybook under `Desk`: `General` (`src/stories/Desk.stories.tsx`:
  the home, the agents and projects, the terms, the failures around the pages), `Conversation`
  (`Conversation.stories.tsx`) and `Extraction` (`Extraction.stories.tsx`). They share the meta
  of `src/stories/desk-meta.tsx`. Each one sets its `desk` parameter with `desk()` (a world,
  handlers that win over it, a starting page, the agents opened before), which `src/test/msw/story-api.ts` serves with ids
  that are the same on every load. A new state of the Desk is a new story in the file of its
  folder; a component's own story gets the i18n and query providers, and the Desk's chat, from
  `src/stories/StoryProviders.tsx`.
  `src/stories/Desk.stories.spec.tsx` renders every story in the tests.

## In production

The `app-runtime` image builds the Desk (the `desk-build` stage of `apps/api/Dockerfile`) and the
API serves it at `/app`, ahead of `apps/web` (`DESK_APP_DIST_DIR`, `registerWebApp` in
`apps/api/src/common/web-app`), with the same injected configuration as `apps/web` and the
install's theme mounted over `dist/theme` (`web.deskDistDir` in the Helm chart). Each install
registers `<origin>/app/auth/callback` and `<origin>/app/` with its identity provider.
The old Desk of `apps/web` is gone: `apps/web` only links to the Desk, through `DeskRoutes` in
`apps/web/src/common/routes/desk-routes.ts`.
