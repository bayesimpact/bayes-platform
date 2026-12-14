# Side panel with tabs, full height: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the playground (`apps/studio`), the side panel takes the window's whole height and
holds one tab per open thing (settings, memory, forms, each resource), validated in the
playground's Storybook before the Desk and Evaluation follow.

**Architecture:** `packages/app-ui` gains a side panel host: a provider that keeps the tabs, and
a frame the shell renders full height beside the page's column. A `SidePanel` rendered under a
provider registers as a tab and portals its body into the host, while it stays in its page's
React tree; without a provider it renders exactly as today, so the Desk and Evaluation do not
change. The chat (`packages/chat`) and the playground drop "one panel at a time" where a host
exists, and their toggles bring a hidden tab forward.

**Tech Stack:** React 19 with the React Compiler, Base UI through shadcn (`packages/app-ui`),
Tailwind v4, Lingui, Vitest with Testing Library and happy-dom, Storybook 10, MSW.

**Spec:** `docs/superpowers/specs/2026-12-09-side-panel-tabs-design.md`

## Global Constraints

- `docs/frontend/conventions.md`, `docs/frontend/shared-packages.md`, `apps/studio/AGENTS.md`.
- One exported component per file, named like the file; functions under 200 lines; no
  `useEffect` that only sets state; a comment above each `useEffect` says what it syncs with.
- `app-ui` compositions know no feature; a `.ts` file of `src/compositions/` imported from outside
  needs its own entry in `packages/app-ui/package.json` `exports`.
- No new dependency. Base UI's `Tabs` (`@bayes-platform/app-ui/components/tabs`) and `Tooltip`
  (`components/tooltip`) are already generated.
- Every new text in English through Lingui macros, then `npm run i18n:extract -w
  @bayes-platform/studio`, and every catalog of `packages/app-ui/src/locales/`,
  `packages/chat/src/locales/` and `apps/studio/src/locales/` translated in the same task.
- The Desk and Evaluation render no host: their side panels, their specs and their stories stay
  as they are. Their `check` and `build` pass after every task that touches `app-ui` or `chat`.
- Checks per task: `npm run check -w @bayes-platform/app-ui`, `npm run check -w
  @bayes-platform/chat`, `npm run check -w @bayes-platform/studio`, as the task touches them.
- The worktree's environment runs Storybook (`storybook-studio`): never start a dev server or a
  Storybook on the host.

## Review Focus

1. The settings tab while the next page of the agent loads (its pending component shows): the
   tab must not end up in another place or lose its active state once the page shows. Pinned in
   Task 6.
2. Closing a tab whose owner asks first (the settings, with a change the rules refuse, and the
   person cancels): the tab stays open and active, and the close-all button leaves it open too.
   Pinned in Task 6.
3. Many tabs with long titles in a narrow panel: the row scrolls sideways, the active tab stays in
   view, every close button stays reachable by keyboard. Pinned in Task 3.
4. Below `lg` or over the whole window with several tabs: the panel covers the page, which is
   inert; Escape closes the active tab only; when the last closes, the focus goes back to what
   opened the panel. Pinned in Task 3.
5. The same resource opened twice, from two replies that point to the same URL: one tab, brought
   forward. Pinned in Task 4.

---

### Task 1: Split the panel's frame out of `SidePanel`, with no change of behaviour

**Files:**
- Create: `packages/app-ui/src/compositions/use-side-panel-width.ts`
- Create: `packages/app-ui/src/compositions/SidePanelWidthMenu.tsx`
- Create: `packages/app-ui/src/compositions/SidePanelFrame.tsx`
- Modify: `packages/app-ui/src/compositions/SidePanel.tsx`
- Test: `packages/app-ui/src/compositions/SidePanel.spec.tsx` (unchanged, must pass)

**Interfaces:**
- Produces:
  - `useSidePanelWidth(options: UseSidePanelWidthOptions)` and the types `WidthPreset`,
    `UseSidePanelWidthOptions`, moved as they are from `SidePanel.tsx`, plus `rowWidthOf`.
  - `SidePanelWidthMenu` (props as today), moved with `WidthChoices` as a private function.
  - `SidePanelFrame(props: SidePanelFrameProps)`, where
    `SidePanelFrameProps = { labelledBy: string; onEscape: () => void; initialPreset?: WidthPreset; onWidthChosen?: () => void; header: (controls: { widthMenu: ReactNode }) => ReactNode; children: ReactNode }`.
    It owns the `<aside>`, the docking and the full screen, the resize handle, the sidebar
    folding, the inert page, the custom width property and the Escape handler. `header` gets the
    width menu (or `null` below `lg`) so each caller places it.
  - `SidePanelFrame` exposes the panel element through `ref` (React 19 ref prop) for the focus
    rules of its callers.

- [ ] **Step 1: Run the panel's spec before the move**

Run: `npm run test -w @bayes-platform/app-ui -- SidePanel`
Expected: PASS (every test listed in `SidePanel.spec.tsx`)

- [ ] **Step 2: Move the width hook, the width menu and the frame into their files**

`SidePanel` becomes `SidePanelFrame` with the header it has today (title `h2`, description,
`widthMenu`, close button), its body and its footer. The focus rules (opener, `takesFocus`,
covering the page) stay in `SidePanel`.

- [ ] **Step 3: Run the checks**

Run: `npm run check -w @bayes-platform/app-ui`
Expected: PASS, with `SidePanel.spec.tsx` untouched.

- [ ] **Step 4: Commit**

```bash
git add packages/app-ui/src/compositions
git commit -m "refactor(app-ui): split the side panel's frame, width and width menu"
```

### Task 2: The tabs' state: provider, context and the hooks owners use

**Files:**
- Create: `packages/app-ui/src/compositions/side-panel-host-context.ts`
- Create: `packages/app-ui/src/compositions/SidePanelHostProvider.tsx`
- Create: `packages/app-ui/src/compositions/use-side-panel-tab.ts`
- Modify: `packages/app-ui/package.json` (`exports` entries for the two `.ts` files)
- Test: `packages/app-ui/src/compositions/SidePanelHostProvider.spec.tsx`

**Interfaces:**
- Produces:
  - `type SidePanelTab = { id: string; title: ReactNode; description?: ReactNode; takesFocus: boolean; initialPreset?: WidthPreset; onClose: () => void; onWidthChosen?: () => void }`
  - `type SidePanelHostState = { tabs: SidePanelTab[]; activeTabId: string | null; register: (tab: SidePanelTab) => () => void; update: (tab: SidePanelTab) => void; activate: (id: string) => void; bodyOf: (id: string) => HTMLElement | null; setBody: (id: string, element: HTMLElement | null) => void; focusRequest: { id: string; count: number } | null }`
  - `SidePanelHostContext = createContext<SidePanelHostState | null>(null)` in
    `side-panel-host-context.ts`, exported as `@bayes-platform/app-ui/compositions/side-panel-host-context`.
  - `SidePanelHostProvider({ children })`: holds the state.
  - `useSidePanelTabState(id: string): { isOpen: boolean; isActive: boolean; activate: () => void } | null`
    in `use-side-panel-tab.ts`, exported as `@bayes-platform/app-ui/compositions/use-side-panel-tab`;
    `null` without a provider.
  - Rules the provider enforces:
    - `register` appends the tab at the end, or, for an `id` whose removal is pending, puts it
      back in its place and cancels the removal.
    - The returned unregister function does not remove at once: it marks the tab pending and
      removes it in a microtask (`queueMicrotask`), so a panel remounted with the same `id` in
      the same commit keeps its place and its active state.
    - A tab registered with `takesFocus` becomes active and sets `focusRequest`; one registered
      without becomes active only when `activeTabId` is `null`.
    - When the active tab is removed, the tab on its left becomes active, else the next one,
      else `null`.

- [ ] **Step 1: Write the failing tests**

A test component registers tabs through the context. Tests:
- `"adds a tab at the end of the row, active when the person opened it"`: register `a` then `b`
  (`takesFocus: true`); `tabs.map(id)` is `["a", "b"]`, `activeTabId` is `"b"`.
- `"leaves the active tab in front when the page opens one by itself"`: `a` active, register `b`
  with `takesFocus: false`; `activeTabId` stays `"a"`.
- `"keeps a tab's place and its active state when its owner mounts again in the same commit"`:
  tabs `a`, `b`, `c`, `b` active; unmount `b`'s owner and mount another owner with `id: "b"` in
  the same render; tabs are `["a", "b", "c"]`, `b` active.
- `"activates the tab on the left of the active tab that closes, else the next"`: `a`, `b`, `c`,
  `b` active; close `b`; `a` active. Close `a`; `c` active.
- `"tells an owner whether its tab is open and in front, and brings it forward"`:
  `useSidePanelTabState("a")` reads `{ isOpen: true, isActive: false }` while `b` is active, then
  `{ isOpen: true, isActive: true }` after `activate()`.
- `"says there is no host where no shell gives one"`: `useSidePanelTabState("a")` is `null`.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm run test -w @bayes-platform/app-ui -- SidePanelHostProvider`
Expected: FAIL, the modules do not exist.

- [ ] **Step 3: Implement the context, the provider and `useSidePanelTabState`**

The tabs live in one `useState` of the provider; the pending removals in a ref of ids read by the
microtask.

- [ ] **Step 4: Run the tests**

Run: `npm run check -w @bayes-platform/app-ui`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/app-ui
git commit -m "feat(app-ui): keep the side panel's tabs in a host provider"
```

### Task 3: The host's frame, its row of tabs, and `SidePanel` as a tab

**Files:**
- Create: `packages/app-ui/src/compositions/SidePanelHost.tsx`
- Create: `packages/app-ui/src/compositions/SidePanelTabList.tsx`
- Modify: `packages/app-ui/src/compositions/SidePanel.tsx`
- Modify: `packages/app-ui/src/locales/*.po` (after the extract)
- Test: `packages/app-ui/src/compositions/SidePanelHost.spec.tsx`

**Interfaces:**
- Consumes: `SidePanelFrame` (Task 1), `SidePanelHostContext`, `SidePanelTab` (Task 2).
- Produces:
  - `SidePanelHost()`: no props. Renders nothing while `tabs` is empty; else `SidePanelFrame`
    with the `initialPreset` and `onWidthChosen` of the tab it opened with, the `SidePanelTabList`
    in place of the header, then one body element per tab (`role="tabpanel"`,
    `aria-labelledby` its tab, `hidden` unless active, `setBody(id, element)` as its ref), each
    with the tab's `description` as its first line (`text-sm text-muted-foreground`) when it has
    one. `onEscape` calls the active tab's `onClose`. `onWidthChosen` calls every tab's.
  - `SidePanelTabList({ tabs, activeTabId, onActivate, widthMenu })`: Base UI `Tabs` list in a
    row of the height of the shell's bar (`h-12`), scrolling sideways (`overflow-x-auto`), the
    active tab scrolled into view when it changes. Each tab: its title, cut with an ellipsis
    (`truncate`, `max-w-48`), the whole title in a `Tooltip`, and a close button labelled
    `t\`Close the tab\`` that calls the tab's `onClose`. Then `widthMenu`, then a button
    labelled `t\`Close the panel\`` that calls every tab's `onClose`. The tab named in
    `focusRequest` takes the focus when `focusRequest.count` changes.
  - `SidePanel` gains `id?: string`. Under a `SidePanelHostContext`, it renders no frame: it
    registers `{ id: id ?? <an id from useId() called unconditionally>, title, description, takesFocus, initialPreset, onClose,
    onWidthChosen }` in a layout effect, updates it when those change, and portals `children`
    then `footer` (in the `border-t` footer it has today) into `bodyOf(id)`. Its opener rule
    stays: when it unmounts with the focus lost, the focus goes back to its opener.

- [ ] **Step 1: Write the failing tests**

Each renders `SidePanelHostProvider`, a `SidebarProvider`, a page, then `SidePanelHost`, with
`mockMatchMedia(true)` unless said:
- `"shows each open panel as a tab of one panel, the last opened in front"`: open "What the
  agent remembers" then "How to change your plan"; `getAllByRole("tab")` names both, the second
  is `aria-selected`, its `tabpanel` shows, the first's is hidden.
- `"keeps what a tab holds while another is in front"`: type in an input of tab 1, select tab 2,
  select tab 1; the input keeps its value.
- `"shows a panel's description as the first line of its tab"`.
- `"closes a tab by its button, and the panel with its last tab"`: `Close the tab` on each; no
  `complementary` role left.
- `"closes every tab with the panel's close button"`.
- `"closes the tab in front on Escape, and gives the focus back once the last closes"`.
- `"names a long title whole in a tooltip, and scrolls the row to the tab in front"`: ten tabs
  with 80-character titles; the active one's `scrollIntoView` was called (spy), and each
  `Close the tab` button is reachable with `userEvent.tab()`.
- `"covers the page below a laptop's width, with every tab, and keeps the page inert"`:
  `mockMatchMedia(false)`; the page's button is inert while two tabs are open; Escape closes the
  front tab only.
- `"renders a panel as before where no shell gives a host"`: no provider; the `complementary`
  region has its `h2` title (the existing `SidePanel.spec.tsx` keeps covering the rest).

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm run test -w @bayes-platform/app-ui -- SidePanelHost`
Expected: FAIL

- [ ] **Step 3: Implement `SidePanelHost`, `SidePanelTabList` and the host mode of `SidePanel`**

- [ ] **Step 4: Extract and translate the texts**

Run: `npm run i18n:extract -w @bayes-platform/studio`, then write `Close the tab` in every
catalog of `packages/app-ui/src/locales/` (`Close the panel` exists already).

- [ ] **Step 5: Run the checks, the Desk's and Evaluation's included**

Run: `npm run check -w @bayes-platform/app-ui && npm run check -w @bayes-platform/desk && npm run check -w @bayes-platform/eval`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add packages/app-ui
git commit -m "feat(app-ui): a full-height side panel host with one tab per panel"
```

### Task 4: The chat's panels as tabs

**Files:**
- Modify: `packages/chat/src/hooks/use-conversation-panel.ts`
- Modify: `packages/chat/src/components/ConversationView.tsx`
- Modify: `packages/chat/src/components/FormsButton.tsx` (if the toggle lives there)
- Create: `packages/chat/src/stories/ConversationViewTabs.stories.tsx`
- Test: `packages/chat/src/hooks/use-conversation-panel.spec.tsx`

**Interfaces:**
- Consumes: `SidePanelHostContext`, `useSidePanelTabState` (Task 2), `SidePanel`'s `id` (Task 3).
- Produces:
  - `useConversationPanel(isOwnerPanelOpen: boolean)` returns
    `{ isFormsOpen: boolean; openedResources: OpenedResource[]; toggleForms: () => void; openResource: (resource: OpenedResource) => void; closeForms: () => void; closeResource: (url: string) => void; hasHost: boolean }`.
    Without a host it keeps one panel at a time and `openedResources` holds at most one, as today.
    With a host, the forms and each resource (one per `url`) are open together, and the owner's
    panel closes none of them.
  - Tab ids: `chat-forms`, and `resource:<url>` for a resource.
  - `ConversationView` renders one `SidePanel`-based `ResourcePanel` per opened resource (with
    `id`), the `FormsPanel` with `id="chat-forms"`, and calls `onSidePanelDismiss` only without a
    host. Opening a resource already open activates its tab. The forms button: open behind
    another tab, it brings it forward; in front, it closes it; pressed while open.

- [ ] **Step 1: Write the failing tests**

In `use-conversation-panel.spec.tsx`, rendered under `SidePanelHostProvider`:
- `"opens each resource once, beside the forms, under a host"`: open video A, page B, video A
  again; `openedResources.map(url)` is `[A, B]`, `isFormsOpen` stays as it was.
- `"keeps the chat's panels open when the owner's opens, under a host"`.
- The existing tests, rendered without a provider, keep today's behaviour.

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test -w @bayes-platform/chat -- use-conversation-panel`
Expected: FAIL

- [ ] **Step 3: Implement the hook, the view and the forms toggle**

ResourcePanel gets `id={\`resource:${resource.url}\`}` from the view; `ResourcePanel` passes `id`
through to `SidePanel`.

- [ ] **Step 4: A story of the view under a host**

`Chat/ConversationView with tabs`: the conversation of `story-data.ts` whose reply carries
`sampleResources`, inside `SidePanelHostProvider` and a row with `SidePanelHost`; a `play` opens
the video and the forms.

- [ ] **Step 5: Run the checks**

Run: `npm run check -w @bayes-platform/chat`, then the `check` of the Desk and of Evaluation.
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add packages/chat
git commit -m "feat(chat): open the forms and each resource as tabs under a side panel host"
```

### Task 5: The playground's shell: full height and the host

**Files:**
- Modify: `apps/studio/src/components/shared/AppShell.tsx`
- Modify: `apps/studio/src/routes/_authenticated.tsx`
- Test: `apps/studio/src/components/shared/AppShell.spec.tsx`

**Interfaces:**
- Consumes: `SidePanelHostProvider`, `SidePanelHost` (Tasks 2 and 3).
- Produces:
  - `_authenticated.tsx` wraps its tree in `SidePanelHostProvider`, outside
    `AgentCommandCenterProvider`, so the agent's frame and `AgentSettingsPanelProvider` sit
    under it.
  - `AppShell`: `SidebarInset` becomes a row (`flex-row`): a column (`flex min-h-0 min-w-0
    flex-1 flex-col`) with the bar, `NewReleaseBanner` and the page, then `<SidePanelHost />`.

- [ ] **Step 1: Write the failing test**

`"shows the side panel beside the bar, the whole height of the window"`: render the shell with a
page that opens a `SidePanel`; the `complementary` region is not inside the element that holds
the bar (`banner`), and it is a sibling of that column.

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -w @bayes-platform/studio -- AppShell`
Expected: FAIL

- [ ] **Step 3: Implement the layout and the provider**

- [ ] **Step 4: Run the app's checks**

Run: `npm run check -w @bayes-platform/studio`
Expected: PASS, or failures only in the specs Task 6 updates (list them in the commit message
if so, and fix them in Task 6).

- [ ] **Step 5: Commit**

```bash
git add apps/studio/src/components/shared apps/studio/src/routes/_authenticated.tsx
git commit -m "feat(studio): a full-height side panel host beside the page"
```

### Task 6: The playground's panels as tabs

**Files:**
- Modify: `apps/studio/src/features/agent-settings/components/AgentSettingsPanel.tsx` and
  `AgentSettingsForm.tsx` (the `SidePanel`s get `id="agent-settings"`)
- Modify: `apps/studio/src/features/agent-settings/components/AgentSettingsPanelProvider.tsx`
  (the toggle and ⌘J)
- Modify: `apps/studio/src/features/agent-settings/components/AgentSettingsButton.tsx`
- Modify: `apps/studio/src/features/memory/components/MemoryPanel.tsx`, `MemoryButton.tsx`
- Modify: `apps/studio/src/features/conversation/components/ConversationPage.tsx`
- Test: `.../a/$agentId/settings.spec.tsx`, `memory.spec.tsx`, `conversation-extras.spec.tsx`

**Interfaces:**
- Consumes: `useSidePanelTabState` (Task 2), `SidePanel`'s `id` (Task 3), the chat of Task 4.
- Produces:
  - The settings' tab id `agent-settings`; the memory's `memory:<agentSessionId>`.
  - The settings' `toggle` (button and ⌘J): open and not in front, it activates the tab; else as
    today. `AgentSettingsButton` stays `aria-pressed` while the settings are open.
  - The memory button: the same rule. `ConversationPage` no longer closes the memory when the
    owner's panel opens, nor calls `onSidePanelDismiss` from it.
  - `DocumentPanel` and `CsvRecordPanel` stay as they are (a tab each, no `id`).

- [ ] **Step 1: Write the failing tests**

- `settings.spec.tsx`: `"opens the settings beside the memory, as two tabs"`; `"brings the
  settings forward with ⌘J when another tab is in front, and closes them when they are"`;
  `"keeps the settings' tab in its place and in front from one page of the agent to the next"`
  (open the settings and the memory on a conversation, settings in front; open another
  conversation from the history; the settings' tab is the only one, in front, on the same
  settings tab of the URL); `"keeps the settings open while the next page of the agent loads"`
  (the session's messages answer after a `delay` longer than `defaultPendingMs`; once the page
  shows, the settings' tab is in front and holds its section) (Review Focus 1);
  `"leaves the settings' tab open and in front when the person keeps a change that cannot be
  saved"` (type an invalid value, click the tab's `Close the tab`, cancel the dialog; then the
  panel's `Close the panel`, cancel again) (Review Focus 2).
- `memory.spec.tsx`: `"brings the memory forward from its button when the settings are in
  front"`; `"closes the memory's tab when the person opens another conversation"`.
- `conversation-extras.spec.tsx`: `"opens a video of a reply beside the settings, and the same
  video once"` (the reply's resources from `buildToolCall` with `TOOL_NAMES.surfaceResources`
  of `@bayes-platform/studio-contracts`).
- Update every existing expectation of these specs that relied on one panel at a time.

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test -w @bayes-platform/studio -- settings memory conversation-extras`
Expected: FAIL

- [ ] **Step 3: Implement the ids and the toggles**

- [ ] **Step 4: Extract and translate, then run the app's checks**

Run: `npm run i18n:extract -w @bayes-platform/studio`, translate what it added, then
`npm run check -w @bayes-platform/studio`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/studio/src packages/chat/src/locales packages/app-ui/src/locales
git commit -m "feat(studio): the settings, the memory and the chat's panels as tabs"
```

### Task 7: The stories to validate the UI and the UX

**Files:**
- Modify: `apps/studio/src/test/factories/studio-world.factory.ts`
  (`buildResourcesConversationWorld`, `RESOURCES_CONVERSATION_TITLE`)
- Create: `apps/studio/src/stories/SidePanel.stories.tsx`
- Create: `apps/studio/src/stories/SidePanel.stories.spec.tsx`

**Interfaces:**
- Consumes: the world builders of `studio-world.factory.ts`, `studio()` of
  `src/test/msw/story-api.ts`, `studioMeta`, `sessionUrlOf`.
- Produces:
  - `buildResourcesConversationWorld(): StudioWorld`: the main world plus a conversation titled
    `RESOURCES_CONVERSATION_TITLE` ("Changing my plan") whose reply points to a YouTube video, a
    page and an image (the three first resources of the chat's `sampleResources`, rewritten in
    the factory: the app imports no story data of the package), through a `surfaceResources`
    tool call.
  - Stories in `Studio/Side panel`: `SettingsOpen` (the conversation, settings open by URL),
    `VideoAndSettings` (`play`: open the video, then ⌘J brings the settings forward),
    `ManyTabs` (the three resources, the memory and the settings), `OnAPhone` (phone viewport
    through the story's `globals`, as the toolbar sets it), `InFrench` (locale `fr` through
    `globals`).
  - `SidePanel.stories.spec.tsx` renders each story, as `Studio.stories.spec.tsx` does, and
    checks its tabs by name.

- [ ] **Step 1: Write the spec of the stories**

One test per story: the `tab` roles it shows, by name, and which one is selected.

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -w @bayes-platform/studio -- SidePanel.stories`
Expected: FAIL

- [ ] **Step 3: Write the world and the stories**

- [ ] **Step 4: Run the app's checks and build**

Run: `npm run check -w @bayes-platform/studio && npm run build -w @bayes-platform/studio`
Expected: PASS

- [ ] **Step 5: Look at each story**

Open `http://sidepanel-upgrades-studio-storybook.connect.localhost:8800` in the browser pane,
reload, and screenshot each story of `Studio/Side panel` at desktop width, at 1024 px, on a phone
and in French. Expected: the panel reaches the top of the window beside the bar; the row of tabs
lines up with the bar; long titles end with an ellipsis.

- [ ] **Step 6: Commit**

```bash
git add apps/studio/src/test apps/studio/src/stories
git commit -m "feat(studio): stories of the side panel with tabs"
```

### Task 9b: The pieces the three apps share, before the Desk and Evaluation

The person's pick: what the Studio, the Desk and Evaluation would each write again goes to
`packages/app-ui` first, the test helper included.

**Files:**
- Create: `packages/app-ui/src/compositions/use-stored-panel-opening.ts` (and its `exports`
  entry), with its spec
- Create: `packages/app-ui/src/compositions/SidePanelOpenerItem.tsx`, and a hook for the focus
  after a choice of a menu, used by `SidePanelOpenMenu`, `SidePanelHostToggle` and
  `SidePanelMoreTabsMenu`; one constant for the 150 ms hover delay
- Modify: `SidePanelHostProvider.tsx` (`shortcutKey` defaults to `"J"`, with the comment on
  AZERTY that `apps/studio/src/routes/_authenticated.tsx` holds today)
- Create: `packages/app-ui/src/testing/side-panel.ts` (`openInSidePanel`, `closeSidePanel`, from
  `apps/studio/src/test/side-panel.ts`), with an `exports` entry `./testing/*`; the Studio's specs
  import it, and `apps/studio/src/test/side-panel.ts` goes
- Modify: `apps/studio` where the settings' opening uses the new hook, if it fits without
  changing what the person sees
- Modify: `docs/frontend/shared-packages.md`, the `app-ui` row (the host, its menus, the stored
  opening and the test helper, which the apps' specs and stories import; Testing Library is
  already a dev dependency of the package and of each app). The person gave their go.

**Interfaces:**
- Produces: `useStoredPanelOpening({ storageKey, roomQuery, isReady? })` returns `{ isOpen,
  takesFocus, open, close }`: open by itself when `isReady` and the stored choice says so, else
  when the window matches `roomQuery` and nothing is stored, without the focus; `open` and
  `close` store the person's choice, and a panel they open takes the focus. The Desk's memory
  passes no `roomQuery` (only its stored choice opens it) and `isReady` once its memories came.
- Produces: `openInSidePanel(item)` and `closeSidePanel()` from
  `@bayes-platform/app-ui/testing/side-panel`.

- [ ] **Step 1: Write the failing specs** (`use-stored-panel-opening.spec.tsx`: the stored
  choice wins; with none, the room opens it without the focus; `open` stores `true` and takes
  the focus; `close` stores `false`; nothing opens before `isReady`)
- [ ] **Step 2: Implement, then move the Studio onto the shared pieces**
- [ ] **Step 3: Run the checks of `app-ui`, `chat`, the Studio and the Desk, and Biome**
- [ ] **Step 4: Commit**

### Task 10: The Desk on the host

The spec's last addendum. The playground is the model: `git diff 566431e59 HEAD -- apps/studio/src`.

**Files:**
- Modify: `apps/desk/src/routes/_authenticated.tsx` (`SidePanelHostProvider shortcutKey="J"` inside
  `TermsGate`, around `ChatProvider`)
- Modify: `apps/desk/src/components/shared/DeskShell.tsx` (`SidebarInset` in `flex-row`, the bar,
  the banner and the page in one column, `SidePanelHostToggle` last in the bar, `SidePanelHost`
  right after the column)
- Create: `apps/desk/src/features/memory/hooks/use-memory-opener.ts` (the playground's opener, with
  the Desk's stored choice through `useStoredPanelOpening` of Task 9b)
- Modify: `apps/desk/src/features/memory/components/MemoryPanel.tsx` (`id="memory"`),
  `use-memory-panel.ts`; delete `MemoryButton.tsx` and its export
- Modify: `apps/desk/src/features/conversation/components/ConversationPage.tsx` (no
  `headerStart` memory button, no `onSidePanelDismiss` closing the memory)
- Modify: `apps/desk/src/features/extraction/components/DocumentPanel.tsx` (`id="document"`),
  `CsvRecordPanel.tsx` (`id="csv-row"`)
- Test: `.../as/$agentSessionId.spec.tsx`, `.../extraction/index.spec.tsx`,
  `.../extraction/csv-runs/$csvRunId.spec.tsx`, `src/stories/*.stories.tsx` and their spec

**Interfaces:**
- Consumes: the host of Tasks 2, 3, 8 and 9 and the one bar button (`SidePanelHostToggle`), the
  chat's openers of Task 4 (`useFormsOpener`).
- Produces: the memory as an opener (`isDefault: true` on a conversation, its title « Memory »
  with its count), which opens by itself once its memories arrive when `desk.memoryPanelOpen`
  says so, without taking the focus; closing its tab stores `false`, opening it `true`. The
  document and the CSV row are one tab each, which a new pick fills again.

- [ ] **Step 1: Write the failing tests**

- `$agentSessionId.spec.tsx`: `"opens the memory from the panel's menu, beside the forms, as two
  tabs"`; `"opens the memory by itself when the device kept it open, without the focus"`;
  `"stores the memory closed once the person closes its tab"`; `"opens a resource of a reply
  beside the memory"` (in place of the resource that takes the panel's place). Every test that
  clicked « Memory (N) » or « Form in progress » in the bar goes through `openInSidePanel`.
- `extraction/index.spec.tsx`: `"shows the details of another document in the same tab"`.
- `csv-runs/$csvRunId.spec.tsx`: `"shows another row in the same tab"`.

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test -w @bayes-platform/desk`
Expected: FAIL

- [ ] **Step 3: Implement the shell, the provider, the openers and the ids**

- [ ] **Step 4: Extract, translate and run the checks**

Run: `npm run i18n:extract -w @bayes-platform/desk`, translate what it added, then
`npm run check -w @bayes-platform/desk` and `npm run build -w @bayes-platform/desk`
Expected: PASS

- [ ] **Step 5: Look in the Desk's Storybook** (a conversation with memory and a form, a new
  extraction with its documents, a CSV run), at a wide width and at phone width.

- [ ] **Step 6: Commit**

```bash
git add apps/desk/src packages/app-ui/src/locales packages/chat/src/locales
git commit -m "feat(desk): the Desk's side panels as tabs of the host"
```

### Task 11: Evaluation on the host

The spec's last addendum, as Task 10 does it. No command that names the app runs in this
session: the implementer writes the tests without running them, runs the checks of `app-ui`,
`chat` and the Desk, and the person runs `npm run check -w @bayes-platform/eval` and
`npm run build -w @bayes-platform/eval`, whose output comes back for the fixes.

**Files:**
- Modify: `apps/eval/src/routes/_authenticated.tsx` (the provider, inside
  `EvaluationAccessGate`, around `AgentCommandCenterProvider`)
- Modify: `apps/eval/src/components/shared/AppShell.tsx` (as Task 10's shell; the bar's button
  outside `HeaderActionsMenu`)
- Modify: `apps/eval/src/hooks/use-side-panel.ts` (goes, for `useStoredPanelOpening` of Task 9b)
- Modify: `RunSettingsPanel.tsx` (`id="run-settings"`), `ExtractionRunPanel.tsx`
  (`id="run-settings"`), `ReviewerSessionPage.tsx` (`id="session-review"`), `FeedbackPreview.tsx`
  (`id="preview"`), each page declaring its panel as its default opener; `RunPageHeader.tsx`,
  `ReviewerSessionPage.tsx` and `CampaignSetupWizard.tsx` lose their `SidePanelToggle`
  (`components/shared/SidePanelToggle.tsx` goes if nothing uses it)
- Modify: `RunEvaluationPanel.tsx`, `RunExtractionPanel.tsx` (`id="run-evaluation"`),
  `SessionFeedbackPanel.tsx` (`id="session-feedback"`), `TesterSessionPage.tsx` (no
  `onSidePanelDismiss` coupling)
- Test: `src/stories/Eval.stories.spec.tsx`, `ExtractionEvaluations.stories.spec.tsx`,
  `ConversationEvaluations.stories.tsx`, `campaigns.spec.tsx`, `participants.spec.tsx`,
  `src/hooks/use-side-panel.spec.tsx`

**Interfaces:**
- Consumes: as Task 10.
- Produces: the four fixed panels as default openers that open by themselves as their stored
  choice says (`choice ?? hasRoom`), without the focus, and store the person's choice when
  they open or close their tab. « Preview » is an opener only on a question step, and keeps
  `?preview=` in the URL. « Run an evaluation » and « How was this session? » are tabs that
  their link or button opens.

- [ ] **Step 1: Write the tests**

- `Eval.stories.spec.tsx`: `openRunJudgeTab` opens « Agent and judge » through the panel.
- `participants.spec.tsx`: `"opens the forms of the session beside the feedback, as tabs"` in
  place of the one-at-a-time test.
- `campaigns.spec.tsx`: `"opens the preview from the panel's menu on a question step"`.
- `use-side-panel.spec.tsx`: `"opens the panel and stores the choice"`.

- [ ] **Step 2: Implement the shell, the provider, the openers and the ids**

- [ ] **Step 3: Extract and translate** (`npm run i18n:extract` in the Desk writes the shared
  catalogs; the app's own catalog waits for the person's extract), run the checks of `app-ui`,
  `chat` and the Desk

- [ ] **Step 4: Commit, then hand the app's check and build to the person**

```bash
git add apps/eval/src
git commit -m "feat(eval): Evaluation's side panels as tabs of the host"
```
