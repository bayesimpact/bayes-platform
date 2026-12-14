# Side panel with tabs, full height

Status: draft, branch `worktree-sidepanel-upgrades`. First app: the playground (`apps/studio`).
The Desk and Evaluation follow once the playground's UI and UX are validated in Storybook.

## Intent

The panel on the right of the playground, the Desk and Evaluation should work like the right pane
of OpenCode or Claude Desktop: it takes the whole height of the window, and it holds several
things at once, one tab each. A person keeps a video of the resource library open in one tab and
the agent's settings in another, and moves between them without losing either.

Today the panel shows one thing at a time and sits under the page's top bar. Opening a resource
closes the settings; opening the memory closes the resource.

The person validates the UI and UX in the playground's Storybook before the change reaches the
Desk and Evaluation.

## What exists today

- One shared composition, `SidePanel` (`packages/app-ui/src/compositions/SidePanel.tsx`), used by
  about fifteen panels in the three apps. It is a card docked right of the page, resizable by its
  left edge, with a width menu (33%, 50% of its row, or the whole window), and it folds the app's
  sidebar when the page would be left too narrow. Below Tailwind's `lg` it covers the page.
- Each page renders its own panel, in the row under the shell's top bar (`AppShell`'s `<header>`
  spans the page and the panel). That is why the panel is not full height.
- "One panel at a time" is coded in several places: `useConversationPanel` in `packages/chat`
  (the chat's forms or one resource, or the owner's panel), `ConversationPage` in the playground
  (the memory or the owner's panel), and the agent's settings, which the chat's panels close
  through `onSidePanelDismiss`.
- In the playground, the settings panel is rendered by each page of the agent (`index.tsx`,
  `as/$agentSessionId.tsx`, `ExtractionPlayground`), from a state the agent's frame keeps
  (`AgentSettingsPanelProvider`). The memory panel is rendered by `ConversationPage`. The chat's
  forms and resources are rendered by `ConversationView`.

## Goals

- The panel takes the whole height of the window, beside the page's column: the page's top bar
  ends where the panel starts.
- Every open thing is a tab: the settings, the memory, the chat's forms, each resource opened
  from a reply (two videos are two tabs). The tabs sit in a row at the top of the panel, at the
  height of the page's top bar.
- Opening something already open activates its tab instead of opening a second one (⌘J on open
  settings, the same video clicked twice).
- A button that opens a tab (Settings and ⌘J, Memory, Forms) brings its tab forward when it is
  open behind another, and closes it only when it is already the active tab. It stays pressed
  (`aria-pressed`) while its tab is open, active or not. The person decided this.
- A tab has a close button. The end of the row holds the width menu and a button that closes the
  whole panel, every tab. Closing the last tab closes the panel.
- The page decides which tabs exist. When the person moves to another page, a tab the new page
  also offers stays open, in its place, active if it was, and on its inner tab (the agent's
  settings, from one page of the agent to the next). Its content mounts again, as it does today:
  its scroll and what its form held unsaved are saved or asked about before the move, as today.
  (Call of the design: rendering the settings once in the agent's frame would keep more, but
  changes three routes and the provider for little.) The others close: the memory, the forms and the resources of the
  conversation the person left.
- The panel keeps what it has today: the card style, the resizable edge, the width menu, the
  width this device keeps, the sidebar folding, covering the page below `lg` and over the whole
  window, Escape, the focus rules.
- Stories in the playground's Storybook that show the panel with one tab, with several (a video
  and the settings), with many (the row scrolls), and at phone width.

## Non-goals

- A "+" button or a new tab page listing what can be opened (as Claude Desktop's).
- Hiding the panel while keeping its tabs, or bringing closed tabs back.
- Keeping tabs across a reload, beyond what already persists (the settings panel's open state).
- Reordering tabs by drag.
- The Desk and Evaluation: they keep today's single panel until the playground is validated.
  The shared code must not change what they show. (Lifted: see the last addendum.)

## Anti-goals

- A change in the Desk or Evaluation before the person validates the playground.
- A tab that loses what it holds when the person switches to another tab and back: a form's
  unsaved changes, a video's position, a scrolled list.
- Two tabs for the same thing.
- A panel that is not full height on any page of the playground.

## Constraints

- `docs/frontend/conventions.md`, `docs/frontend/shared-packages.md` and `apps/studio/AGENTS.md`.
  `app-ui` holds compositions that know no feature; `chat` holds no text outside its catalog.
- No new dependency.
- Texts in English in the components, then `i18n:extract` and every catalog of the app and of the
  shared packages translated in the same change.
- Specs and stories come with the change: `SidePanel.spec.tsx`, the chat's
  `use-conversation-panel.spec.tsx`, the playground's specs of its shell and its pages, and the
  stories.
- The checks: `npm run check` of `@bayes-platform/app-ui`, `@bayes-platform/chat` and the three
  apps, and their builds, since `app-ui` and `chat` reach all three.

## Approaches

1. **Each `SidePanel` becomes a tab (chosen).** Each app's shell gives a panel host, full height,
   beside the page's column. A `SidePanel` rendered under a shell that gives a host does not draw
   a panel of its own: it registers as a tab of the host and renders its content into the host
   through a portal, while it stays in its page's React tree. A tab lives as long as the
   component that renders it is mounted, so the page's context decides which tabs exist, which is
   the rule the person asked for. The fifteen panels keep their API.
2. **A central list of tabs per app**, opened imperatively (`open(id, content)`). Full control of
   order and duplicates, but the content leaves its page's tree: every panel would be rewritten
   and its data and forms lifted. More risk for the same result.
3. **Tabs inside each page's panel.** Each page composes its tabs in one panel. The chat's panels
   (shared package) and the app's mix badly, and the logic would be copied in the three apps.

The person picked 1.

## Design

### The host, in `packages/app-ui`

- A new composition, the side panel host, and a context the shell provides (as
  `SidePanelStorageKeyContext` and `SidebarFoldContext` are today). Without the context, as in the
  Desk and Evaluation for now, `SidePanel` renders exactly as today.
- The host owns what is the panel's as a whole: its card, its width and the width menu, the
  resizable edge, the sidebar folding, covering the page below `lg` or over the whole window, the
  row of tabs, which tab is active, the close-all button. One width for the panel, whatever the
  tab.
- `SidePanel` under a host registers a tab with its `title` (the tab's label) and an `id`, and
  portals its body and its `footer` into the host while its tab is active. An inactive tab stays
  mounted and hidden, so it keeps its state (a form, a playing video, a scroll position).
- `id` is a new optional prop: what makes two panels the same thing. A page that remounts its
  panel during a navigation (the settings, rendered by each page of the agent) keeps its tab, its
  place and its active state when the new page renders a panel with the same `id` in the same
  navigation. Without an `id`, a panel is a tab of its own.
- The host tells an owner whether its tab is the active one and lets it bring the tab forward,
  by the tab's `id`: the toggles above need both. This is the one addition to the panels' API
  beyond `id`.
- Order: a new tab is added at the end of the row. A tab the person opened becomes active. A tab
  the page opened by itself (`takesFocus` false, the settings on a wide window) becomes active
  only when no other tab is.
- Closing a tab calls that panel's `onClose`: its owner decides, and may ask first (the settings
  save what waits, or ask before dropping a change). The close-all button calls each tab's
  `onClose`. When the active tab closes, the tab to its left becomes active, else the next one.
- Escape closes the active tab. The focus rules stay per tab: a tab the person opened takes the
  focus (its label), and when the last tab closes the focus goes back to what opened it.
- The row: each tab shows its title, cut with an ellipsis and complete in a tooltip, and its close
  button. Too many tabs to fit scroll sideways, the active one kept in view. The row is a
  `tablist`, each tab a `tab`, each body a `tabpanel`, with the arrow keys moving between tabs.
- `initialPreset` and `onWidthChosen` apply when the panel opens with that tab: they concern the
  panel's width, which is shared.
- A tab's body has no heading of its own: the tab's label is its title, and labels its
  `tabpanel`. A panel's `description`, when it has one, is the first line of its body, in the
  muted text it has today. (Call of the design: the settings' own row of tabs then sits just
  under that line, never under a second title.)
- An inactive tab is hidden, not paused: a video keeps playing, sound included, as in a browser
  tab. (Call of the design, to revisit in Storybook: pausing needs YouTube's iframe API and
  cannot work for a page.)
- The host's context sits above everything that opens a tab: in the playground, above the
  agent's frame and its `AgentSettingsPanelProvider`, which owns ⌘J. (Call of the design.)

### The shell, in `apps/studio`

- `AppShell` lays the inset out as a row: the page's column (the top bar, the release banner, the
  page) then the host. The top bar's slots stay in the page's column.
- The shell provides the host's context.

### The panels, in `packages/chat` and `apps/studio`

- "One panel at a time" goes away where a host exists:
  - `useConversationPanel` keeps the forms' open state and a list of open resources, one per URL,
    instead of one panel. Without a host it keeps today's behaviour, one panel at a time, so the
    Desk and Evaluation do not change. The chat knows through the host's context.
  - `ConversationView` renders the forms and each open resource as its own `SidePanel`, with an
    `id` (`forms`, the resource's URL).
  - `ConversationPage` no longer closes the memory when the owner's panel opens, nor the
    reverse. The memory's `id` names its conversation.
  - The settings panel gets the `id` `agent-settings`, so it keeps its tab across the agent's
    pages. `onSidePanelDismiss` is no longer called from the chat when a host exists.
- The extraction's panels (`DocumentPanel`, `CsvRecordPanel`) become tabs as they are.

### Stories

In the playground's Storybook, `Studio/Side panel`: a conversation with the settings open; with a
reply that points to a video, the video and the settings open; with many tabs; at phone width;
in French. The playground's world gets a conversation whose reply points to resources, from the
chat's `sampleResources`.

## Left to the builder

- The names of the host, its context and its hook, and where the tab's state lives.
- How the host tells a remount in the same navigation from a close (a microtask, a layout effect,
  the router's transition).
- The exact look of the row of tabs, within the shadcn components of `app-ui` and the tokens.
- Which existing specs move from the panel to the host.

## Addendum, after the first look in Storybook: the buttons move into the panel

The person saw the Memory and Settings buttons in the page's bar and the same things as tabs in
the panel, and asked to merge the two. Their pick, among three sketches:

- While the panel is closed, the page's bar shows its openers as today (Memory, Settings with ⌘J).
- While the panel is open, those buttons leave the bar. What is open is a tab; a « + » button at
  the end of the row of tabs, before the width menu, opens a menu of the page's openers: each
  one's icon, title and shortcut, greyed out once its tab is open. ⌘J keeps working.
- Each page declares its openers to the host (settings on every agent page, the memory on a
  conversation with memory). Resources are not openers: they open from the replies.
- The row scrolls the active tab and its close button into view together, and a tab brought
  forward by a shortcut or the « + » menu takes the focus when the focus was in the row.
- Without a host (the Desk, Evaluation), nothing changes: the buttons stay where they are.

## Addendum, after the second look in Storybook: one button in the bar

The person reviewed the panel in Storybook and asked for these changes, one at a time. They
replace the first addendum where the two differ:

- The page's bar has one button for the panel, as in OpenCode (`SidePanelHostToggle`), and no
  button per panel. ⌘J (Ctrl+J outside Apple systems) is the panel's shortcut, not the
  settings': it closes every tab, or opens the tab in front last, else the page's default
  opener (`isDefault`), else its first one.
- The bar's button leaves while the panel shows. The pointer that rests on it opens a menu: a
  line that shows the panel, with ⌘J, then each opener. A click shows the panel.
- The « + » sits right after the tabs. It lists only the openers whose tab is not open, opens
  when the pointer rests on it, stays open on a click, and leaves once everything is open.
- One button at the end of the row, « Panel options », holds the widths and the closing, as in
  Claude Desktop: the pointer that rests on it, or the keyboard, opens a popover with the widths
  on its first line, then « Close the panel ⌘J »; a click closes the panel. Where the panel
  covers the page, a plain close button stays.
- A tab's title shows its tooltip only when it is cut short.

## Addendum: the Desk and Evaluation move to the host

The person asked that the Desk and Evaluation use the panel too, on this branch. This lifts the
non-goal above. Their pick, of the rule for each kind of panel:

- Each app's shell takes the host as the playground's does: the provider in `_authenticated`
  (⌘J), the page's column beside the host, the bar's one button after the page's actions.
- A panel the page always offers becomes an opener, in the « + » menu and the bar's button's
  menu, and its button leaves the page. The Desk: the memory, which the device keeps open as
  today (`desk.memoryPanelOpen`). Evaluation: « Agent and judge », « Agent and fields »,
  « Session review » and « Preview », each the default opener of its page, which still open by
  themselves on a wide window, as their stored choice says, without taking the focus.
- A panel that shows what the person picked is one tab, which its row opens as today, and
  which a new pick fills again rather than adding a tab, and brings in front with the focus
  (`useShowSidePanelTab`), since another tab may be in front, as the playground's settings are:
  the Desk's document details and CSV row. It is no opener: it has nothing to show before a pick.
- A panel an action of the page starts is one tab, which its button opens as today, and no
  opener: Evaluation's « Run an evaluation » (the link and `?run=true`) and the tester's « How
  was this session? » (« End the session and give feedback »).
- Panels no longer replace one another: the chat's forms and resources open beside the memory
  or the feedback, as tabs.
