# AGENTS.md (apps/studio)

The Studio: where the owners and admins of a project set up its agents. This app is its rebuild
on the stack of [ADR 0031](../../docs/adr/0031-frontend-stack-for-agent-built-apps.md), after the
Desk and Evaluation. It holds the frame, the sign-in, the access, the history of an agent's
playground sessions, the playground of a conversation agent and of an extraction agent, the
agent's settings and versions,
the sheets of how an agent is embedded and of its categories, and the pages about an agent
(analytics, feedback,
members, safety review) for now. The Studio
people use is still the one of `apps/web` (`apps/web/src/studio`), which
this app replaces feature by feature. It follows the shared rules of
[docs/frontend/conventions.md](../../docs/frontend/conventions.md), and
[docs/frontend/shared-packages.md](../../docs/frontend/shared-packages.md) lists the packages it
shares with the other apps, and their limits. This file holds what is specific to the Studio. It
uses the same library versions as the Desk and Evaluation.

## The Studio at a glance

- Called the playground, and served under `/playground/` (Vite's `base`, `appBasePath` in
  `src/app/config.ts`, the router's `basepath`), beside the Studio of apps/web at `/studio/`. It
  keeps that Studio's paths under its own base (`/playground/o/:organizationId/p/:projectId/a/:agentId`),
  and the Studio of apps/web links each agent to its page here, as it links to the Desk
  (`PlaygroundRoutes` in `apps/web/src/common/routes/playground-routes.ts`): a link in the
  sidebar under the open agent, and a band under the name of the agent's page.
- Contracts: `@bayes-platform/studio-contracts` (`packages/studio-contracts`), one folder per
  area, with a `Studio{Area}Routes` object per area. It describes the API routes the app calls
  and the fields it reads.
- The app has no endpoints of its own yet: it is built on the API as it is (conventions,
  "Endpoints"). Its contracts declare the routes apps/web's Studio calls, at their own paths
  (`me`, `projects/mine`, `organizations/mine`, `.../agents-with-drafts`, `me/invitations`, the
  playground sessions and their messages), with the schemas of what this app reads. The chat's
  schemas and routes come from `@bayes-platform/chat-contracts`, which the package re-exports,
  as the Desk's contracts do: `StudioConversationsRoutes` is the conversation routes under the
  `playground` sessions, and `StudioDocumentsRoutes` the documents' routes. `PROJECT_PATH` opens
  with a slash, which the chat's routes ask of a project path with no prefix. The API imports the package for the playground's speech routes alone (`PlaygroundSpeechController`), so it requires its build, as the Desk's and Evaluation's. A `studio/`
  module in `apps/api`, as the Desk and Evaluation have, comes once the screens are right.
- Sign-in: `@bayes-platform/sign-in` (`packages/sign-in`), wrapped by `src/lib/auth/session.ts`,
  the only file that imports it. The sign-in comes back to `<origin>/playground/auth/callback`
  (`<origin>/playground/` after sign-out). It shares one session with every app of the origin
  (apps/web, the Desk, Evaluation): the user under `oidc.user:<authority>:<client>`, refreshed
  under the Web Lock `oidc-token-refresh`, and a sign-out or an account switch in another app
  ends this app's session too. Only the state of a sign-in it started stays its own, under
  `studio.oidc.`.
- The layout of every signed-in page (`src/routes/_authenticated.tsx`) waits for `GET me`
  (`features/account`), so a sign-in the API refuses shows before any page.
- Terms: `TermsGate` (`features/account`), around every signed-in page and outside the access
  gate, shows the terms until the person accepts them, as the Desk's does (`termsAccepted` and
  `currentTerms` of `GET me`, `POST me/terms-acceptances`). It is the Desk's gate, written here
  again since no app imports another's code: a change to one is made in the other by hand.
- Access: the app opens to a person who holds `studio.ui.read` on at least one project, which
  its owners and admins do (`StudioAccessGate` in `features/agents`, `NoStudioAccessPage` for
  anyone else). It checks the permission, never a role's name (ADR 0019). The API checks every
  route on its own.
- Configuration: the API will inject `window.__CONFIG__` when it serves the app; in dev, the
  `VITE_*` values of `apps/studio/.env` stand in (see `.env-example`).
- New releases: each production build gets an id, which it knows (`buildId` in
  `src/app/config.ts`) and publishes in `version.json` beside its files (`publishBuildId` in
  `vite.config.ts`). The root route polls that file every minute while the tab is visible
  (`features/releases`) and hands its id to `appUpdate` (`src/lib/app-update.ts`). Then
  `NewReleaseBanner`, below the bar of every signed-in page (`AppShell`), offers the reload;
  `useReloadWhenSafe`, in the root route, turns the next move to another page into a full load of
  that page, unless a mutation is on its way; and `RouteErrorState` offers a reload, not a retry.
  Dev, the tests and Storybook have no build id, and poll nothing.

## Commands

Run them from the repository root.

| Command | What it does |
|---|---|
| `npm run dev -w @bayes-platform/studio` | Dev server on port 5181 at `/playground/`, forwarding `/api` to the local API |
| `npm run storybook -w @bayes-platform/studio` | Storybook on port 6011: the whole app on the MSW handlers, with no API and no sign-in |
| `npm run check -w @bayes-platform/studio` | Typecheck, Biome, the component files check, dependency-cruiser, knip, translation checks and Vitest |
| `npm run test -w @bayes-platform/studio` | Vitest alone |
| `npm run i18n:extract -w @bayes-platform/studio` | Writes every message to `src/locales/en.po` and to the catalog of each other language of `lingui.config.ts`, and the texts of the shared packages to their own catalogs (`packages/app-ui/src/locales/` and `packages/chat/src/locales/`), without line numbers, to translate in the same change |
| `npm run build -w @bayes-platform/studio` | The production build, in `apps/studio/dist` |
| `npm run preview -w @bayes-platform/studio` | Serves that build on port 5182 at `/playground/` |

In a worktree with an environment, never start `dev` or Storybook on the host: the `studio` and
`storybook-studio` services of `infra/worktree/docker-compose.yaml` run them, at
`<WT_ORIGIN>/playground/` and `http://<name>-studio-storybook.connect.localhost:8800`. The
Studio of apps/web stays at `<WT_ORIGIN>/studio/`, and its links to the playground lead nowhere
where the `studio` profile is off.

## In production

The `app-runtime` image builds the app (the `studio-build` stage of `apps/api/Dockerfile`) and the
API serves it at `/playground`, ahead of `apps/web` (`STUDIO_APP_DIST_DIR`, `registerWebApp` in
`apps/api/src/common/web-app`), with the same injected configuration as `apps/web` and the
install's theme mounted over `dist/theme` (`web.studioDistDir` in the Helm chart). CI runs its
checks in the `studio-tests` job.

## Not there yet

- An install's identity provider: each install registers `<origin>/playground/auth/callback` and
  `<origin>/playground/` with it, before the upgrade that brings the playground, since the
  Studio of apps/web links to it from every agent.
- In the playground of an extraction agent: the trace of a row of a CSV run, which the API
  sends and no page shows yet.
- What apps/web's playground still adds to a conversation: the launcher of the help agent, and
  the preview of the reply in the dialog that reports a problem, which belongs to the shared
  chat (`packages/chat`).
- The pages of a project (analytics, sources, MCP servers, connected apps, members, admin): they
  stay in the Studio of apps/web. Settings link back to the libraries and MCP servers of apps/web.
- A chart library and a calendar: the stack holds neither. The analytics draw their charts in
  SVG (`DailyBarChart`) and pick a custom period in the browser's date fields. The fields of a
  form move with buttons, where apps/web drags them.

## Where things are

- The frame: the Desk's, without the sessions. `AppShell` (`components/shared/`) holds the
  sidebar: the current agent at the top, which opens the command center (`AgentSidebarHeader` in
  `features/agents`) and names the agent's project once the person has several, one with no
  agent included, the person's menu at the bottom (`CurrentUserMenu` in `features/account`),
  with the envelope of their pending invitations beside it (`InvitationsButton` in
  `features/invitations`, on `GET me/invitations` every minute). An accepted invitation loads the
  workspace again. Once hidden, the sidebar peeks over the page, below the bar, while the pointer
  rests on its button or on it (`useSidebarPeek` of `@bayes-platform/frontend-lib`); a click pins
  it. The device keeps
  the sidebar open or hidden as the person left it (`studio.sidebarOpen`, `useStoredFlag` of
  `@bayes-platform/frontend-lib`), and its width (`studio.sidebarWidth`). A side panel that needs the room folds it for the visit alone, through
  `SidebarFoldContext`, which the device does not keep. The sidebar's
  body holds the history of the agent; a feature adds its links beside it through `AppShell`'s
  `sidebar`, in the agent's frame.
- The mark of the playground (`features/conversation`), since its frame is the Desk's: a small
  tag that names the playground on the top edge of the message box (`PlaygroundTag`, in the
  box's decoration, beside `ComposerGlow`). An extraction agent's playground, which has no
  message box, wears it at the start of its top bar, just after the sidebar's button
  (`ExtractionPlayground`, through `HeaderStart`). It takes no colour of the version the
  playground runs, draft or production: the select of the version names it. The tag rises in with
  `motion` (motion.dev, which entered the app for it with a human's go; the tests skip its
  animations in `src/test/setup.ts`). The page has no frame, and the sidebar carries no mark of
  its own.
- The effect on the message box of the playground (`ComposerGlow` in
  `features/conversation`): a light that runs along its border while the agent answers
  (`ShineBorder` in `components/shared/`), in Magic UI's own colours (`magic-colours.ts`).
  It is adapted by hand from Magic UI's Shine Border (magicui.design): it draws on the
  border alone (`border-mask.ts`). It reaches the shared message box through its
  `decoration` slot (`composerDecoration` of `ConversationView`), which the Desk and
  Evaluation leave empty.
- The history (`features/history`), as in the Desk: the person's own playground sessions with
  the agent, newest first, grouped by period (Today, Yesterday, Previous 7 days, Previous 30
  days, Older). A conversation agent lists its playground conversations
  (`POST .../conversation-agent-sessions/playground`), dated by their last change
  (`updatedAt`, their last message), so one picked up again comes back to the top; an
  extraction agent its playground
  extractions (`POST .../extraction-agent-sessions/playground`), with a mark on one under way,
  read again every 5 s, and on one that failed (`StudioAgentSessionsRoutes`). The agent's route
  starts its query unawaited (`prefetchAgentHistory`), and `AgentHistorySection` waits for it
  with its own skeleton and keeps a failure in the sidebar, with a retry. An entry's « ⋯ » menu
  deletes it after a confirmation (`DeleteEntryDialog`). A conversation opens
  `a/$agentId/as/$agentSessionId`, the Desk's path for a session, and an extraction the page of
  its run (`entryLinkOptions`). An extraction agent's history mixes its extractions of a
  document and of a CSV file (`GET .../csv-extraction-runs/playground`), which takes its name
  from the person's documents, and says so in a toast when one ends on another page
  (`useFinishedRunToasts`). `NewSessionLink`, above the history, opens a new conversation or a
  new extraction.
- The workspace: `features/agents` reads `GET projects/mine` and `GET organizations/mine`, keeps
  the projects that grant `studio.ui.read`, then reads each one's `GET .../agents-with-drafts`,
  the agents never saved included, since the Studio is where a draft is written, under one query
  (`studioWorkspaceQueryOptions`).
- The playground of a conversation agent (`features/conversation`): the chat of
  `@bayes-platform/chat` (`packages/chat`), which the app shares with the Desk and Evaluation, on
  the `playground` session routes. The package holds its logic, its hooks, its calls to the API,
  its components, its Markdown, its texts and its stylesheet. The app keeps four things.
  `src/features/conversation/chat.ts` creates the app's chat object with `createChat`: its routes
  (conversation and documents) and the functions of its API client, its settings (`host`,
  `mcpAppSandboxOrigin`, `speechLanguageOf`), the texts that name the app (`texts`, as messages
  of the app's own catalog) and what the app refreshes when a tool fills a form and when a reply
  ends: the history, which gets the conversation's title. `ConversationPage` is the owner of a
  conversation: it renders the package's `ConversationView` and gives it the forms of the
  history (`useConversationForms`). `src/routes/_authenticated.tsx` gives the chat object to
  `<ChatProvider>`, and `StoryProviders` does the same in the stories. The app loads the
  package's catalog next to its own (`SHARED_CATALOGS` in `src/app/i18n.ts`). The agent's first
  page is a new conversation (`NewConversation`), as in the Desk: the greeting of the settings
  the playground runs (the draft's, else the newest saved ones', `greetingMessage` of a
  `StudioAgent`), or a line that names the playground, and the message box. The first message
  creates the conversation, opens it and streams the reply there (`useStartConversation`). A
  reply shows its sources when the project has the `sources-tool` feature (`hasSourcesTool` in
  `features/agents`, on the `featureFlags` of `GET projects/mine`). A change to the chat's
  components, Markdown or texts is a change to `packages/chat`, and reaches the Desk and
  Evaluation too (`docs/frontend/shared-packages.md`).
- The version the playground runs (`features/conversation`): `PlaygroundVersionSelect` lists
  the versions of the agent's settings (`GET .../agents/:agentId/settings`,
  `agentVersionsQueryOptions`: the draft first, then the saved ones, newest first), in the bar
  of the message box, between the microphone and the button that sends, of a new
  conversation and of an open one (the
  `toolbar` of the package's `Composer`, and the `composerToolbar` of `ConversationView`). It shows for an agent
  with two versions or more. The playground runs the version the person chose, else the draft,
  else the newest saved one (`effectiveVersionOf`), as apps/web's does. The choice is kept by
  agent in `playground-version.ts`, a small store outside React, for as long as the tab lives:
  the chat sends a reply from inside `packages/chat`, which knows nothing of a revision, so
  the API client the app gives its chat (`streamAtChosenRevision` in `chat.ts`) sends the
  playground's own stream route in place of the chat's (`streamReplyAtRevision`, at the same
  path, whose body adds `agentSettingsRevision`) with the choice read from that store. With no
  choice, a reply asks no revision and the API runs the draft first. The voice follows the
  same choice: the API client sends the playground's speech routes in place of the chat's
  (`requestAtChosenRevision` in `chat.ts`: `getSpeechAvailabilityAtRevision` and its three
  siblings, at the same paths, whose query adds `agentSettingsRevision`), so the microphone and
  the reading aloud are those of the version the playground runs. The chat's query of the
  voice is read again (`invalidateSpeechAvailability`) when the person picks a version, when
  the draft's settings are saved, after an action on a version, and when a new conversation
  forgets the choice. Each read of the
  versions drops the choice of a version the agent no longer has (`keepChosenRevisionAmong`),
  so a reply never asks the API for a deleted version while the select shows another. A new conversation is
  created on the revision the select shows, and its page forgets the choice as it opens (`onEnter`
  of the agent's first page), so it starts on the latest version, the draft when there is one. A version takes the colours of apps/web's Studio
  wherever it is named (`lib/version-status.ts`, `VersionStatusMark` in `components/shared/`):
  the draft in amber and production in green, each with a dot, the others neutral.
  The select's button, its menu, the version under a reply (`ReplyVersion`) and the history of
  the versions all read them there. The tests and the stories start from no choice
  (`forgetChosenRevisions`).
- The variables of a prompt: in a project with the `agent-prompt-variables` feature
  (`hasPromptVariables` in `features/agents`), a new conversation asks the values of the
  `{{variables}}` the instructions of the playground's version declare (`extractPromptVariables`
  in `lib/`, which parses them as the API does; `usePromptVariables`, `PromptVariablesFields`).
  A field left blank takes the version's default, shown in its place, and only the non-blank
  values go with the conversation. A variable with neither a value nor a default keeps the
  conversation from starting, since the API would refuse it: the message goes back in the box.
  apps/web asks them in a dialog; here they sit above the message box.
- The agent's settings (`features/agent-settings`), a tab of the side panel beside the
  playground, « Settings » (`AgentSettingsPanel`, its tab `agent-settings`, `SETTINGS_PANEL_ID`).
  `AgentSettingsPanelProvider` declares it to the side panel as the page's default opener
  (`useSidePanelOpener`), on the playground's pages alone (`hasPanel`, `isPlayground` of the
  agent's route): the bar's side panel button and ⌘J (Ctrl+J outside Apple systems, the
  panel's own shortcut, from `SidePanelHostProvider` in `src/routes/_authenticated.tsx`) open it
  first, and the menus of that button and of the panel's « + » list it while its tab is closed.
  The agent's frame keeps it open or closed across the agent's pages
  (`AgentSettingsPanelProvider`), and its tab keeps its place from one page to the next. The
  chat's forms and resources open beside it, each a tab, and close none. The device keeps it open or closed as the person left
  it, for the next agents and visits (`studio.settingsPanelOpen`): it then opens at the width they
  gave it last, with the focus left on the page. A link that asks `settings=` wins over that
  choice. While the person never closed or opened it on this device, it opens by itself on the
  agent's pages from a wide window (Tailwind's `xl`, where the playground keeps room beside it):
  at half the room it shares with the page beside the sidebar (`initialPreset` of `SidePanel`,
  whose presets are shares of the panel's row), with the focus left on the page (`opening`,
  `openingOf`). Once the person gives it a width, the next pages of the agent keep it
  (`onWidthChosen`, `keepWidth`). Closing its tab drops `settings=` from the URL, so a reload
  finds it as the person left it. The memory of a conversation is a tab of its own beside the
  settings (`MemoryPanel`, its tab `memory:` and the conversation's id), which the side panel's
  menus offer while the agent remembers a fact or its tab is open (`useMemoryOpener`,
  `isMemoryOffered`), and keeps no state on the device. The settings edit the draft, or start one from the newest
  saved version: the form opens on the first of the agent's versions, which come draft first.
  The form is React Hook Form on `agentSettingsFormSchema` (`schemas.ts`, built on the
  contracts' `agentSettingsFieldsSchema`), and saves itself (`useAutosavedSettings`): after a
  pause of 700 ms, one save at a time, `PATCH .../update-settings` with the settings that
  differ from the last save and no other (`draftChangesOf`). It compares the form with what
  was saved, never with the form's dirty state. `SaveStatus`, at the panel's foot, says where
  it stands; values a save failed on wait for a change before another try. A save reads the
  agent's versions again, so a draft just created joins the playground's menu and the new
  conversation shows the greeting just written. A person without `agent.update` on the agent
  (`canUpdateAgent` in `features/agents`) reads the settings, every field off.
- What the panel holds unsaved is never lost in silence, as in apps/web's editor.
  `AgentSettingsPanelProvider` is the one place asked before it could be: it holds a handle to
  the autosaved form (`autosaveRef`: `isSaved`, `flush`, `discard`) and the unsaved changes of
  the tabs saved by their own button (`liveDrafts`, read through `useLiveDraft`). Before the
  panel closes or the page changes, what waits for its pause is saved at once, and the move
  waits for the answer. A change that cannot be saved (a value the rules refuse, a save the
  API refused) asks whether to discard it. The Sub-agents tab keeps its changes
  from tab to tab and from one page of the agent to the next, and asks when the panel closes or
  the person leaves the agent (the router's blocker). The browser asks before a reload on any
  of these. Whoever would replace the draft under the panel asks `settle` first, as the
  history of the versions does.
- The tab of the settings is in the URL (`tab` of `agentSearchSchema`, a plain text the panel
  checks against the agent's tabs with `shownTabOf`: a name it does not have shows the first
  tab). `keepSettingsTab`, a search middleware of the agent's route, keeps it from one page of
  the agent to the next; closing the panel removes it. The URL of apps/web's editor,
  `a/$agentId/edit`, opens the same form as a full page, with links to rename, categories,
  Embed and version history. Studio sends Edit, creation and duplication here. Old bookmarks
  keep their tab (`tabOfOldEditorLink` maps the two names that changed).
- The sections of the settings never wrap and never hide (`SettingsTabsNav`): one line of
  tabs, each with its picture. In a narrow panel the pictures keep their place, so nothing
  moves under the pointer: one name shows after them, of the tab the pointer rests on or the
  keyboard reaches, else of the tab on screen, whose white background slides to that tab and
  back. In a wide one (64rem, where eight names fit in every language) every tab shows its
  name beside its picture, and a name never wraps, by a container query on the panel's width,
  which the person
  sets (the edge, or the widths of « Panel options » at the end of the side panel's row,
  `SidePanelControlsMenu`: 33%, 50% or 100%). A menu of
  one choice closes once the person chose (`ChoiceMenu`, the menu of the versions).
- The interface says workspace where the code says project: no text, label, placeholder or
  `aria-label` shows the word project to a person, in any language. Identifiers, comments and
  these docs keep project, as the API and the contracts do.
- The texts of the settings, of the versions and of their history are those of the Studio of
  apps/web, with its translations (`agent-settings.*.json` there): a screen rebuilt here
  takes its words from the screen it replaces, and writes new ones only for what is new.
  The foot of the panel (`SaveStatus`) names the version while nothing differs from it
  (`v3 · in production`, `v3 · saved`), and says `Draft saved` once the draft exists.
- The tabs of the settings (`settingsTabsOf` in `settings-tabs.ts`, as apps/web's editor
  chooses them): General and Model for every agent; Sources and Tools for a conversation
  agent; Output for an extraction agent; MCP servers with the `agent-mcp` feature; Sub-agents
  with `agent-orchestration`, for a conversation agent. How the agent is embedded
  (`agent-embed`) and the categories it sorts its conversations in are no tab: each has a
  sheet of its own (see below).
  `routes/-components/AgentSettings.tsx` gives the panel what the project holds: the feature
  flags and the other agents of the project. The settings are of two kinds:
  - Those a version holds are fields of the one form, saved to the draft: instructions,
    greeting, variable defaults, the model with its options and priority calls
    (`ModelSettingsFields`), the embedding model (`embedding-models` feature, among the models
    the project finished embedding with), the documents searched and their tags (sent with
    `tagsToAdd` and `tagsToRemove`, and not saved in the `tags` mode until a tag is ticked), the
    resource libraries, the fillForm tool and its form, an extraction's output, follow-up
    questions and the memory (`agent-memory` feature). The form of the fillForm tool and the output share `OutputSchemaEditor`, in two
    sub-tabs: Fields (`SchemaFieldsEditor`, one card per field, on the pure operations of
    `output-schema.ts`) and JSON (`SchemaJsonEditor`, for what the cards do not show). A list of
    fields or a text that makes no schema is not saved, and says so.
  - Those the API keeps on the agent itself apply at once, in production too, and no version
    holds them. Each says so (`LiveSettingNotice`). The name has a sheet of its own (see
    below). An MCP server is turned on or off by its
    tick (`McpServersSettings`). The sub-agents (`SubAgentsForm`, `PUT .../sub-agents`) are
    saved by their own button (`LiveSettingsSection`, after a confirmation), never by the
    autosave. A sub-agent just
    added takes the tool name apps/web gives it (`defaultToolNameOf`: `ask_`, then the agent's
    name), cut to the 64 characters the API takes.
  Still to come from apps/web's editor: the document tags' tree, and the custom headers and
  OAuth of an MCP server, which stay in the project's settings.
- The agent's name (`AgentNameSheet` in `features/agent-settings`), in a sheet over the page,
  for a person who may change the agent: the Rename agent button of the sidebar, under the
  version in production, opens it (`rename` in the URL). The API keeps the name on the agent itself, so
  `AgentNameForm` saves it by its own button or by Enter (`PATCH` on the agent), and it applies
  at once, in production too. The sheet keeps a name typed and not saved, and asks before it
  closes with it, by its button, a link or a step back in the browser (the router's blocker), as
  the browser does before a reload.
- How the agent is embedded outside the platform (`EmbedSheet` in `features/agent-settings`),
  in a sheet over the page, for a conversation agent of a project with `agent-embed`
  (`hasAgentEmbed`): the Embed button of the sidebar, above Feedback, opens it (`embed` in the
  URL), and so does a link to the Embed tab of apps/web's editor (`/edit?tab=embed`). It holds
  `EmbedForm` (`PATCH .../embed-config`), saved by its own button (`LiveSettingsSection`,
  after a confirmation), which applies at once, in production too. The sheet keeps what the
  person changed and did not save, and asks before it closes with it, as the browser does
  before a reload. A person who may not change the agent reads it, every field off. It builds
  its snippet, its public page and the API's base URL on `agentWidgetUrl` of the configuration
  (`VITE_AGENT_WIDGET_URL`, the page's origin when unset). Its sections are those of apps/web's
  tab, one component each: the integration mode, the platform's widget or a chat built on the
  public API (`EmbedModeSection`), the sites allowed to use the agent, one per line
  (`EmbedSitesSection`), then, for the widget alone, the public page (`EmbedPublicPageSection`)
  and the looks (`EmbedAppearanceSection`). Off, the sheet hides them and a save only turns the
  integration off. `parseAllowedSites` (`embed-form.ts`) reads the sites as the API does: an
  entry that is no site address keeps the save from being sent, and the sheet names it.
- The categories a conversation agent sorts its conversations in (`CategoriesSheet` in
  `features/agent-settings`), in a sheet over the page, built as the Embed sheet is: the
  Conversation categories button of the sidebar, above Feedback, opens it (`categories` in the
  URL) once the workspace has categories (`useHasSessionCategories`), and so does a link to
  the categories tab of apps/web's editor (`/edit?tab=categories`). The API keeps them on the
  agent itself, so `CategoriesForm` saves them by its own button (`LiveSettingsSection`, after
  a confirmation), through `PATCH .../update-settings` with `projectAgentSessionCategoryIds`
  alone: the panel's form does not hold them, so its autosave never sends them back. It ticks
  them as the agent's newest version reads them, and a category already used in a
  conversation cannot be unticked. The sheet keeps what is not saved and asks before it
  closes with it.
- The history of the agent's versions (`features/agent-versions`), in a sheet over the page:
  the mark of the version under a reply opens it on that version, and the menu of the versions
  on the newest one (`useVersionHistory().show`, from `VersionHistoryProvider` in the agent's
  frame, which holds the sheet). `show` opens it once the draft holds what the settings panel
  shows: a save that waits is sent first, and a change the panel cannot save keeps the sheet
  closed, with a toast. It starts from Evaluation's sheet of versions
  (`TextDiff` on `@pierre/diffs`, the diff of the same thirteen fields in `version-diff.ts`) and
  adds what the Studio of apps/web has: the draft in the list, a third comparison, with the
  draft, beside the version before and the one in production (`compareVersions` in
  `version-comparison.ts`, which also says why a version cannot be deleted), and the actions on
  the version shown. The draft is saved as a version, with a name, a description and whether it
  goes in production (`SaveVersionButton`, `POST .../settings/:revision/createOne`), or
  discarded. A saved version goes in production (`setProduction`, after which the sheet
  closes), is restored into the draft (`restore`) or deleted (`archiveOne`), each after a
  confirmation. A person who may change the agent (`canUpdateAgent`, on `agent.update`) gets
  the actions, as in the Studio of apps/web: the API lists no finer permission on an agent,
  and checks each action's own. Anyone else reads the history. A draft that is restored or discarded closes the settings panel,
  whose form edits the draft from what it opened with.
- The playground of an extraction agent (`features/extraction`, under `a/$agentId/extraction/`):
  the Desk's extraction, copied here on the `playground` routes of the API
  (`StudioExtractionsRoutes`, `StudioCsvExtractionsRoutes`), since no app imports another's
  code. A new extraction takes a file or a document uploaded before (`NewExtraction`); a run
  shows the agent reading, then the fields it filled in (`runs/$extractionRunId`); a CSV file
  is set up (`csv/$documentId`), then runs row by row (`csv-runs/$csvRunId`, its rows a page at
  a time in the URL). What the Studio adds: a field under the header of each answer and each
  column of the file keeps the rows whose value holds its text, whatever its case
  (`ColumnFilterInput` of the shared `DataTable`, on a column's `filterLabel`); the API filters,
  on `columnFilters` of the records route, and the URL keeps them (`filters`). Then: `ExtractionPlayground` (`routes/-components/`)
  frames each page with the agent's settings and menu; a page that starts runs offers the
  version of the settings they run with (`PlaygroundVersionSelect`, the same choice as a
  conversation's); each run is started with that choice (`agentSettingsRevision`, none while
  the person picked none, so the API runs the draft first); and the header of a run names the
  version it ran with, and links to its trace (`RunHeader`). A change to the Desk's extraction
  is made here too, by hand.
- The actions on an agent (`features/agents`): `AgentMoreActions`, the « ⋯ » menu of the top
  bar, links to the app on the version in production and to Evaluation, and duplicates or
  deletes the agent, each in its dialog (`DuplicateAgentDialog`), for a person who may. A new
  agent starts from the command center (`CreateAgentDialog`, see below), or from the page of a
  workspace with none. A new agent, or a copy, opens with its settings (`settings` in the URL).
  In the top bar of the playground pages the menu stands last among the page's actions, before
  the side panel's button that `AppShell` adds (`SidePanelHostToggle`); at phone width, where
  the shell lists the page's actions in a menu (`useIsPhone` in `hooks/`), it is a line of it,
  and the side panel's button stays in the bar.
- What a playground conversation adds to the chat (`ConversationPage`, in the slots of
  `ConversationView`): the version each reply ran with (`ReplyVersion`), the sub-agent that
  wrote it (`SubAgentReply`), the reply saved as a test case of Evaluation
  (`features/test-cases`, in three steps), these three at the start of the reply's actions,
  before the copy button (`renderReplyActions` of `ConversationView`), so out of the way as
  the chat's own actions are until the pointer is over the reply, what the agent remembers and proposes to remember
  (`features/memory`, as in the Desk, on the `playground` routes, though its tab is not the
  page's default and the device does not keep it open), and, in the top bar, the
  agent that answers, the link to the trace, when the conversation last changed and its deletion
  (`SessionHeaderActions`). The date and the deletion are in one menu at the start of the bar
  (`HeaderTitleEnd` in `components/shared/`, a slot of `AppShell`), whether the sidebar is open
  or closed. Once it is closed, the bar names the conversation (`SessionTitle`) in place of the
  agent, just before the menu. The
  forms of the conversation hold those its relay sub-agents fill in, each in a sub-session
  (`useConversationForms`, `withSubSessionForms`, on `POST .../sub-sessions`), and the agent's
  own form first, from the first message: empty until the agent fills it, on the schema of
  the version the playground runs when its fillForm tool is on (`ownFormSchemaOf`,
  `withOwnForm` in `conversation-forms.ts`), as in apps/web.
- The group about the agent stays at the foot of the sidebar, above the person's menu, while
  the history scrolls above it (`AgentPagesNav`, in the `footer` of the agent's frame). It
  opens with the version in production, on every page of the agent: one line among the
  sidebar's links, with the version's mark and number, or that none is in production
  (`ProductionStatus` in `components/shared/`, with the texts of apps/web's bar). The line
  opens a dialog that says what being in production means, with the version's name and its
  whole description. For a person who may change the agent the dialog opens the history of
  the versions (`AgentProductionStatus` in `routes/-components/`). It reads the `currentRevision` of `agents-with-drafts`.
  Under it, for everyone, a link opens the agent's page in the Studio of apps/web, in the same tab
  (`AgentStudioLink`). The agent's
  frame puts the providers of the settings panel and of the history around the shell, so the
  sidebar reaches them.
- The pages about an agent, beside its playground: `AgentPageLinks`
  (`routes/-components/`) lists in the sidebar the ones the person may open, and the buttons
  of the sheets (rename, embed, categories). These links are hidden for now:
  `AgentPagesNav` shows them while `agentPageLinks.isShown` (`agent-page-links.ts`) is true.
  The pages and the sheets stay, and open from their URL. The specs turn the links on
  (`src/test/setup.ts`), so they keep working until they come back. `AgentPageHeader`
  (`components/shared/`) heads each page with the way back to the agent. A page
  about the agent scrolls whole, and the playground inside its own page (`PLAYGROUND_ROUTE_IDS`
  in the agent's `route.tsx`: a new playground route joins that list). Each page is not found
  for a person who may not open it.
  - `a/$agentId/analytics` (`features/analytics`): the conversations and the average number of
    questions by day, the sessions left out for having no question, and the ranking of the
    categories, for a conversation agent of a project with the `project-analytics` feature and a
    person with `agent.analytics.read`. The period is in the URL, and the loader reads it from
    today once (`periodOf`). `layoutChart` (`chart-layout.ts`) places every mark of a chart in
    pixels, on the width `useElementWidth` measures.
  - `a/$agentId/f` (`features/feedback`): the feedback on the replies of a conversation agent,
    for its managers. A card per reply (`groupFeedbackByReply` in `feedback-list.ts`,
    `FeedbackReplyCard`): what each person said of it first, with a mark in red for a reported
    problem and in green for a good answer, then the reply, set back, cut to its start when
    long (`ReplyExcerpt`), and the ids that find it again. The person keeps all of it, the
    reported problems or the good answers (`rating` in the URL, `FeedbackRatingFilter`).
  - `a/$agentId/members` (`features/agent-members`): the members and their roles, the roles
    added and the members removed in bulk, the invitations by email and the pending ones, each
    behind its own `agent.member.*` permission (`agentMemberAccessOf`). The search, the roles
    kept and the page are in the URL. One role of a member is removed from its mark in the
    table, after a confirmation (`RemoveRoleDialog`, `DELETE .../users/:userId/roles/:roleKey`):
    never the owner role, and never a role of the person themself, as on apps/web's page of a
    member.
  - `a/$agentId/safety` (`features/safety-review`): a session opened by its id or among those
    a category tagged, for the people granted the review of that agent (`GET me`). The API
    writes each read of a session to the activity log, so the opened session is in no URL and
    no query cache: it is a state of the page, read by a mutation (`useReviewedSession`), once
    per opening, and a reload shows the page with no session open.
- Tables: `DataTable` and `TablePagination` (`components/shared/`), started from Evaluation's,
  on TanStack Table. A column that sorts texts names its `sortingFn`: with under ten rows, the
  table guesses one that puts every capital first.
- The command center that switches agent (`AgentCommandCenterProvider` in `features/agents`,
  around every signed-in page): ⌘K, or Ctrl+K outside Apple systems, the button at the top of an
  agent's sidebar and the app's home open it. With several projects, each has its tab under the
  search, with its number of agents, and the list holds the agents of one project at a time, by
  type (`AgentCommandSearch`, `CommandCenterProjectTabs`, on the pure functions of
  `command-center.ts`). The tabs go on as many lines as they need, and scroll sideways on a
  phone. A person with one project gets no tab. With several organizations, the row of the
  tabs starts with the choice of the organization whose projects they are
  (`CommandCenterOrganizationMenu`, `useCommandCenterTabs`), the one of the agent on screen
  first; the recent agents and a search span them all. The keys stay in the search: the
  arrows move in the list, and a digit opens the tab of its rank while the search is empty.
  Tab and Shift+Tab go to the next and the previous stop of the row, around the ends: the
  menu of the organization, the tabs, then the button that creates a project, so the
  keyboard reaches these two controls (`keyStopOf` in `command-center-row.ts`, on the
  `data-row-end` marks of `CommandCenterProjectTabs`). A tab or an organization just picked
  gives the focus back to the search and the keys to the first line of the list. The foot
  names these keys (`CommandCenterKeys`), each on the background of the page, since the grey
  of a key does not show on the grey of the foot, and the digits only while the search is
  empty. A search looks in every project, the shown one
  first, on the names of the agents, projects and organizations. Before any search, the list
  opens on the agents the person opened last, the one on screen first: the device remembers
  five (`recent-agents.ts`, in `localStorage`, which also gives the agent the home opens). A
  project with no agent has its tab too (`listEmptyStudioProjects`), which offers to create
  its first agent to a person who may (`CommandCenterEmptyWorkspace`); a search lists it, and
  its line opens its page. The tab of a project with agents, or the list of the only one, ends,
  below a separator, with a line that creates one more agent there, for a person with `agent.create` on it
  (`CommandCenterNewAgent`), in the same dialog (`CreateAgentDialog`). A search and the Recent
  tab mix the projects, and have no such line. The row of the tabs ends with the button that creates a project
  (`CreateWorkspaceButton`), for a person who holds `project.create` on the organization
  the tabs are of (`canCreateProject`, on the `permissions` of `GET organizations/mine`):
  its dialog (`CreateWorkspaceDialog`, `POST organizations/:organizationId/projects`) takes
  the place of the command center, and the page of the new project opens, which offers its
  first agent. While the creation is on its way, the dialog stays open, as the one that
  creates an agent does: its answer says what happened. With one project, the row holds that button alone, with no tab. The two ends
  of the row stand on the line of the first tabs. An organization where the person has no
  project the Studio opens is not listed yet, so no project is created there from here. A
  person with a single place to go, agents and such projects counted together, gets the
  command center only when they may create an agent beside their agents, or a project: it is
  where both start. With no agent at all, the page the home opens offers the first one. The Desk and Evaluation have their own copy of this command center, without
  the creation of a project and the projects with no agent: a change to it is made in theirs
  by hand.
- The home: `src/routes/_authenticated/index.tsx`, with no page of its own while the person has
  an agent. It opens the agent used last, else the first one, and with several adds `switchAgent`
  to the URL (`agentSearchSchema` in `features/agents`), which opens the command center over the
  agent. A project's URL does the same with the project's default agent. With no agent, it says
  so; with no agent and several projects, it opens the page of one of them
  (`chooseProjectToStartIn`).
- A project with no agent has a page (`o/$organizationId/p/$projectId`): `NoAgentState` names
  the project and offers to create its first agent to a person with `agent.create` on it
  (`canCreateAgent`), and to switch agent when the command center exists. A project the person
  may not open stays not found.
- An agent's pages: `src/routes/_authenticated/o/$organizationId/p/$projectId/a/$agentId/`, whose
  `route.tsx` is the frame and `index.tsx` the first page: a new conversation, or, for an
  extraction agent, a redirect to its new extraction. A feature of the Studio is a folder of routes there, a feature in
  `src/features/`, and its links in the sidebar. The URLs of apps/web's Studio
  (`apps/web/src/studio/routes/helpers.ts`) are the reference for the paths to keep or to
  redirect.
- What apps/web's Studio does is the reference for each feature rebuilt here: read it to learn
  what a screen does, never import or copy its code (conventions, "Before you write code").
- The top bar of the page holds its way back and its actions: `PageHeader`'s `back` and `actions`
  go there (`HeaderBack`, and `HeaderActions` of
  `@bayes-platform/app-ui/compositions/HeaderActions`). At phone width, the actions go in a menu
  (`HeaderActionsMenu`).
- The shadcn components, the design tokens and the stylesheet shadcn relies on come from
  `@bayes-platform/app-ui` (`packages/app-ui`): `src/styles/global.css` imports its
  `globals.css`, then the chat's stylesheet (`@bayes-platform/chat/chat.css`), then holds the
  app's own rules. `npx shadcn add`, run in `apps/studio`, writes
  into the package, whose own `check` lints it.
- The hooks and helpers the apps share come from `@bayes-platform/frontend-lib`
  (`packages/frontend-lib`, whose `src/index.ts` lists them).
- The API client: `src/lib/api-client.ts`, which creates the client of
  `@bayes-platform/api-client` (`packages/api-client`) on the app's session. The query client:
  `src/app/query-client.ts`, with the retry rule of that package (`shouldRetryQuery`).
- The mocked API: `src/test/msw/handlers.ts`, written with `mockRoute` and `mockStreamRoute`
  (`src/test/msw/mock-route.ts`) and fed by the factories of `src/test/factories/`, whose
  `studio-world.factory.ts` builds the worlds: the owner of a project with one agent (the main
  one), an owner of several projects, who also creates projects in one of their two
  organizations, of many agents, of ten projects of one organization, of a project with no agent, of an empty
  project beside one with an agent (`buildEmptyProjectWorld`), a person with
  pending invitations, a person with terms to accept (`buildTermsToAcceptWorld`), a person no
  project opens its Studio to, the owner of an agent never saved (`buildNeverSavedAgentWorld`),
  of an agent that fills a form (`buildFormAgentWorld`), of a conversation whose reply points
  to a video, a page and an image, with a fact the agent remembered
  (`buildResourcesConversationWorld`), and the owner of a project
  with every feature the settings follow (`buildAgentSettingsWorld`). Its URLs come from
  `src/test/studio-urls.ts`.
- The stories, in the `Studio/General` folder of Storybook (`src/stories/Studio.stories.tsx`),
  with the meta of `src/stories/studio-meta.tsx`. `src/stories/Studio.stories.spec.tsx` renders
  every story in the tests. A story names the agents its person opened before in
  `recentAgents` of its `studio` parameter, as `RecentAgents` does: without it a story
  starts with none, and the command center shows no Recent tab. `Studio/Agent pages` (`AgentPages.stories.tsx`) opens each page
  about an agent on `buildAgentPagesWorld`, and `Studio/Extraction playground`
  (`Extraction.stories.tsx`) the pages of an extraction agent. `Studio/Side panel`
  (`src/stories/SidePanel.stories.tsx`, rendered in the tests by `SidePanel.stories.spec.tsx`)
  shows the side panel's tabs beside a conversation of `buildResourcesConversationWorld`: the
  settings, the memory and the resources of its reply. A feature adds its folder and its stories file beside them, as
  `Studio/Agent settings` does (`src/stories/AgentSettings.stories.tsx`, one story per tab).
