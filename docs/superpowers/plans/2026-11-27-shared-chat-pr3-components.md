# Shared chat, PR 3: the components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The chat's components, its texts and its stylesheet live once, in `packages/chat`; each app gives what is its own through its chat object and the slots of `ConversationView`; the parity check goes.

**Architecture:** Two tasks first make the copies identical while they are still in the apps, under the parity check: the app's settings and the texts that name it move to the chat object, then `ConversationView` takes its slots and the panels follow one rule. Then the files move, in two steps: the Markdown with the package's catalog and stylesheet, then the components. Last, the parity check and its traces go, and the docs follow.

**Tech Stack:** React 19 with the React Compiler, TanStack Query, Lingui 6, Tailwind v4, Vitest with Testing Library, happy-dom and MSW 2, Biome, dependency-cruiser, knip.

**Spec:** `docs/superpowers/specs/2026-11-26-shared-chat-design.md` (sections 1, 3, 4, 5 and 6). The plan of PR 2 ends with what changed during its execution: `docs/superpowers/plans/2026-11-27-shared-chat-pr2-chat-object-and-api.md`.

## Global Constraints

- The repository is public: no client, no private repository, no internal URL, in code, docs or commits.
- `npm install` is never run. A dependency that moves from an app to `packages/chat` is written in place in both `package.json` files and in the same keys of `package-lock.json`. `npm ci --dry-run` must then pass, and `npm ls <name> -w @caseai-connect/chat` must resolve it.
- A person sees no difference in either app, in any of the six languages, apart from one change in Evaluation that the product owner chose: its feedback panel and the chat's panels follow "one panel at a time" (Task 2).
- The route specs and the stories of both apps change by their imports only. The one exception is the new specs of Task 2. A route spec that needs another change is a behaviour change: stop and report.
- No translation is lost or changed. Every message an app's catalog holds on `main` has the same translation, in each of the six languages, in the catalog that holds it after this work (the app's, `packages/chat`'s or `packages/app-ui`'s).
- `packages/chat` knows no app: no branch on an app's name, no import of an app, of the memory, the history or the campaigns, no route written by hand. Its comments say "the app", never "the Desk" or "Evaluation".
- What an app gives the chat object is of four kinds, and nothing else: where the API is (`routes`, `api`), the app's settings (`host`, `mcpAppSandboxOrigin`, `speechLanguageOf`), the texts that name the app (`texts`), and what the app does when the chat moves (`onToolCalled`, `onReplySettled`). A need for a fifth kind: stop and report.
- A moved file changes by its imports, and by a comment that named an app. A moved file that needs another change: say which and why in the report.
- `packages/chat/src/index.ts` exports by name what an app imports, and nothing else. An export that loses its last importer in the apps leaves the index.
- The conventions (`docs/frontend/conventions.md`) bind the package: no `any`, no `@ts-ignore`, no `!` assertion; an `as` carries a comment that proves it safe; a comment on the line just above each `useEffect`; no effect that only sets a state; one exported component per `PascalCase.tsx` file; ids in tests from `crypto.randomUUID()`; a test checks what a person sees.
- Governed files change only where a task names them: `lingui.config.ts` of both apps, the Vitest configuration of `packages/chat` and of `packages/app-ui`, `.github/workflows/ci.yml`, `apps/api/Dockerfile`, the docs of Task 6. Any other configuration (Biome, knip, dependency-cruiser, tsconfig) that must change: stop and report.
- The gates, all exit 0, from the worktree root: `npm run biome:check`; `npm run typecheck`; `npm run test -w @caseai-connect/chat`; `npm run check -w @caseai-connect/app-ui`; `npm run check` and `npm run build` of the Desk and of Evaluation.
- The counts on `main`: the Desk 260 tests, Evaluation 389, `packages/chat` 77. A spec that moves leaves an app's count and joins the package's; no test is dropped unless a task says so.

## Review Focus

1. **A text of the chat shows in English in a French app**, because the package's catalog is not loaded or a message changed its id. Expected: French. Pinned in Task 3 (each app's `i18n.dom.spec.tsx` renders a chat component in French) and by a look at each production build.
2. **A class only the chat uses is missing from an app's stylesheet**, because Tailwind did not read the package's folder. Expected: the same look. Pinned in Tasks 3 and 4 by a search of each built stylesheet.
3. **Two panels show together, or a panel comes back by itself.** Expected: one at a time, in both directions, with the forms and with a resource. Pinned in Task 2 by the hook's spec and by a route spec in each app.
4. **A translation with several plural forms loses one** (Polish has four) when its message changes catalog. Expected: every form kept. Pinned in Tasks 3 and 4 by the comparison of every message with `main`, and by `i18n:check`.
5. **The Desk's memory proposals move inside a reply**, or stop showing. Expected: between the resources and the sources, as today. Pinned in Task 2 by a spec of the reply's slot.

## File structure

```text
packages/chat/src/
  api/                          as today; chat-options.ts gains the settings and the texts
  components/                   the chat's components, moved from the Desk (Tasks 3 and 4)
  hooks/                        as today, plus the chat's hooks that show a text or read a setting
  highlighter.tsx, field-text.ts, form-fields.ts
  locales/{locale}.po, index.ts, po.d.ts, locales.spec.ts
  styles/chat.css               the chat's tokens and highlights, and Tailwind's sources
  test/                         as today, plus render helpers and the message box helper
apps/desk/src/features/conversation/
  chat.ts, load-conversation.ts, index.ts, api/mutations.ts
  components/ConversationPage.tsx   the owner of the Desk's conversation (Task 2)
  components/ConversationMenu.tsx, ConversationTitle.tsx, NewConversation.tsx
  hooks/use-conversation-forms.ts, use-conversation-title.ts
apps/eval/src/features/conversation/
  chat.ts, load-conversation.ts, index.ts, components/ReadOnlyConversation.tsx
```

---

### Task 1: The app's settings and its texts in the chat object

**Files:**
- Modify: `packages/chat/src/api/chat-options.ts`, `api/create-chat.ts`, `test/test-chat.ts`, `api/create-chat.spec.ts`, `packages/chat/package.json`, `package-lock.json`
- Modify, in both apps: `src/features/conversation/chat.ts`, `hooks/use-mcp-app.ts`, `hooks/use-mcp-app.spec.tsx`, `hooks/use-dictation.ts`, `components/ReplyError.tsx`, each catalog of `src/locales/` if `i18n:extract` moves an origin
- Modify: `apps/eval/scripts/desk-parity.json`

**Interfaces:**
- Produces, in `ChatOptions`, all four required:

```ts
import type { MessageDescriptor } from "@lingui/core"

/** The texts that name the app, as messages of the app's catalog. */
export type ChatTexts = {
  /** A reply the app could not reach the agent for. */
  agentUnreachable: MessageDescriptor
  /** A reply the app could not read: a new version of the app is out. */
  newVersion: MessageDescriptor
  /** The browser refuses the microphone to the app. */
  microphoneRefused: MessageDescriptor
}

host: { name: string; version: string }
/** The template of the origin MCP Apps run on, as the app's configuration gives it. */
mcpAppSandboxOrigin: () => string | undefined
/** The speech language of dictation for a language of the app (Lingui's `i18n.locale`). */
speechLanguageOf: (locale: string) => string
texts: ChatTexts
```

- Produces, on `Chat`: `host`, `mcpAppSandboxOrigin`, `speechLanguageOf` and `texts`, as the options gave them.
- `@lingui/core` becomes a peer dependency of `packages/chat` (and a dev dependency, at the apps' version).
- The Desk gives `host: { name: "caseai-connect-desk", version: "1.0.0" }`, Evaluation `{ name: "caseai-connect-eval", version: "1.0.0" }`. Each gives `mcpAppSandboxOrigin: () => appConfig.mcpAppSandboxOrigin`, `speechLanguageOf: (locale) => SPEECH_LANGUAGES[activeLocaleOf(locale)]`, and its three texts with `msg`, word for word as its `ReplyError.tsx` and `use-dictation.ts` hold them today, so each message keeps its id and its translations.

- [ ] **Step 1: Run** both apps' `check` and the package's tests. Keep the counts.
- [ ] **Step 2: Write the failing spec** in `create-chat.spec.ts`: a chat gives back the `host`, the `texts`, `mcpAppSandboxOrigin()` and `speechLanguageOf("fr")` its options gave. `createTestChat` gives neutral values (`host: { name: "test-host", version: "0.0.0" }`, a sandbox origin of `undefined`, a speech language that is the locale itself, three texts with distinct `id` and `message`).
- [ ] **Step 3: Implement** the options, the members of `Chat`, and both apps' `chat.ts`.
- [ ] **Step 4: Read the object in the three files, in both apps.** `use-mcp-app.ts` reads `chat.host` and `chat.mcpAppSandboxOrigin()` through `useChat()`, and loses `HOST_INFO` and its import of `@/app/config`. `use-dictation.ts` reads `chat.speechLanguageOf(i18n.locale)` and shows `chat.texts.microphoneRefused`, and loses its import of `@/app/i18n`. `ReplyError.tsx` shows `chat.texts.agentUnreachable` and `chat.texts.newVersion`. A descriptor is rendered with the `t` of `useLingui()`. Their comments say "the app". After this step the three files are the same in both apps.
- [ ] **Step 5: The specs.** `use-mcp-app.spec.tsx` renders the hook under a `ChatProvider` with the app's chat, and keeps its assertions (the app's host name). The route specs and `Composer.spec.tsx` pass unchanged: they prove the three texts still show, and dictation still listens in French.
- [ ] **Step 6: The catalogs.** `npm run i18n:extract` in each app. Expected: no message added or removed, no translation changed; only the origin of the three messages moves to `chat.ts`. Compare each app's catalogs with `main`: every `msgid` keeps its `msgstr` in the six languages.
- [ ] **Step 7: The parity baseline.** Run `npm run biome:check`, then the parity check. Read its report: `use-mcp-app.ts`, `use-dictation.ts` and `ReplyError.tsx` leave the baseline, `chat.ts` changes its fingerprint, nothing else moves. Record with `-- --update`.
- [ ] **Step 8: Run the gates. Commit** — `refactor: the app's settings and the texts that name it go through the chat object`

---

### Task 2: The slots of `ConversationView`, and one panel at a time

**Files:**
- Modify, in both apps: `components/ConversationView.tsx`, `components/ChatMessageView.tsx`, `components/AssistantMessageView.tsx`, `hooks/use-conversation-panel.ts`, `hooks/use-conversation-panel.spec.tsx`, and the comments that name the app in `McpAppCard.tsx`, `MessageEditor.tsx`, `ResourcePanel.tsx`, `lib/field-text.ts`, `lib/highlighter.tsx`
- Create: `apps/desk/src/features/conversation/components/ConversationPage.tsx`
- Modify: the Desk's `features/conversation/index.ts` and its conversation route; `apps/eval/src/features/campaign-test/components/TesterSessionPage.tsx`; one route spec in each app; `apps/eval/scripts/desk-parity.json`

**Interfaces:**
- Produces, the same in both apps:

```ts
export type ConversationViewProps = {
  conversation: ConversationParamsDto
  agentName: string
  /** The forms the agents filled in during the conversation, which its owner loads. */
  forms: ConversationFormOutputDto[]
  /** What the owner shows in the bar above the conversation, before the chat's own buttons. */
  headerStart?: ReactNode
  /** What the owner shows there after them. */
  headerEnd?: ReactNode
  /** The owner's panel beside the conversation, or `null` while it is closed. */
  sidePanel?: ReactNode
  /** Called when the chat opens one of its own panels: the owner then closes its own. */
  onSidePanelDismiss?: () => void
  /** What the owner adds to a reply, between its resources and its sources. */
  renderReplyExtras?: (message: ChatMessage) => ReactNode
  hasSourcesTool: boolean
}

/** `isOwnerPanelOpen`: whether the owner's panel shows. Opening it closes the chat's panel. */
export function useConversationPanel(isOwnerPanelOpen: boolean): {
  isFormsOpen: boolean
  openedResource: OpenedResource | null
  toggleForms: () => void
  openResource: (resource: OpenedResource) => void
  close: () => void
}
```

- The rule, in both directions. When the owner's panel opens, the hook closes the chat's panel, and it does not come back when the owner's closes. The hook does this while it renders, by comparing `isOwnerPanelOpen` with the value it kept in a state (React's "adjust a state when a prop changes"), never in an effect. When the chat opens the forms or a resource, `ConversationView` calls `onSidePanelDismiss`.
- `ChatMessageView` and `AssistantMessageView` take `renderReplyExtras` (optional) and render its result between the resources and the sources of a reply.
- The Desk's `ConversationPage` owns what the Desk's `ConversationView` built itself: the state of the memory panel, `useConversationForms`, `MemoryButton` as `headerStart`, `ConversationMenu` as `headerEnd`, `MemoryPanel` as `sidePanel`, and `MemoryProposals` (from `savedMemoryIdsOf(message.toolResults)`) as `renderReplyExtras`. The feature's `index.ts` exports it in place of `ConversationView`, and the route renders it with the props it gave `ConversationView`.
- `TesterSessionPage` passes its button as `headerStart`. The other props keep their names.

- [ ] **Step 1: Write the failing spec of the hook**, the same file in both apps: the forms toggle; a resource replaces the forms; the owner's panel opening closes the forms, and closing it leaves no panel; the same with a resource; the chat's panel opens again after the owner's closed.
- [ ] **Step 2: Write the failing route specs.**
  - The Desk, in the conversation's route spec: with the forms open, the memory button closes them and shows the memory; the forms button closes the memory; closing the memory leaves no panel. A reply whose tool saved a fact shows its proposal after its resources and before its sources (compare their positions in the document).
  - Evaluation, in the route spec of a tester's session: with the forms open, "End the session and give feedback" shows the feedback and closes the forms; closing the feedback leaves no panel (this is the chosen change); with the feedback open, the forms button shows the forms and closes the feedback.
- [ ] **Step 3: Implement**, the Desk's files first, then bring Evaluation's to the same text. `ResourcePanel.tsx` takes the Desk's `className` (no `cn` around one value).
- [ ] **Step 4: Run both apps' specs.** The new ones pass; every other route spec passes unchanged.
- [ ] **Step 5: The parity baseline.** `npm run biome:check`, then the parity check. Expected after `-- --update`: the baseline holds only files one app has (`api/mutations.ts`, `ConversationPage.tsx`, `ConversationMenu.tsx`, `ConversationTitle.tsx`, `NewConversation.tsx`, `ReadOnlyConversation.tsx`, `use-conversation-forms.ts`, `use-conversation-title.ts`), `chat.ts`, `index.ts` and `use-mcp-app.spec.tsx`. Any other entry left is a difference to remove, or to report.
- [ ] **Step 6: Run the gates. Commit** — `feat: one panel at a time beside a conversation in Evaluation, as in the Desk`, with a body that names the slots.

---

### Task 3: The Markdown, the package's catalog and its stylesheet

**Files:**
- Move from `apps/desk/src/` to `packages/chat/src/`, and delete Evaluation's copies: `components/shared/Markdown.tsx`, `InlineCode.tsx`, `HighlightedCodeBlock.tsx` (to `components/`), `hooks/use-highlighted-code.ts` (to `hooks/`), `lib/highlighter.tsx`, `lib/field-text.ts` (to the package's `src/`), with any spec they have
- Create: `packages/chat/src/locales/{en,fr,de,it,es,pl}.po`, `locales/index.ts`, `locales/po.d.ts`, `locales/locales.spec.ts`, `packages/chat/lingui.config.ts`, `packages/chat/src/styles/chat.css`, `packages/chat/src/test/render-with-i18n.tsx`
- Modify: `packages/chat/package.json` (exports `./locales` and `./chat.css`; dependencies), `packages/chat/vitest.config.ts`, `packages/chat/src/test/setup.ts`, `packages/chat/src/index.ts`, `package-lock.json`
- Modify, in both apps: `lingui.config.ts`, `src/app/i18n.ts`, `src/app/i18n.spec.ts`, `src/app/i18n.dom.spec.tsx`, `src/styles/global.css`, `src/locales/*.po`, `package.json`, and every file that imported a moved one

**Interfaces:**
- Consumes: the catalog of `packages/app-ui` as the model, file for file: `src/locales/index.ts` (`LOCALES`, `Locale`, `loadMessages`, on `import.meta.glob`), `po.d.ts`, `locales.spec.ts`, `lingui.config.ts`, `src/test/setup.ts`, `src/test/render-with-i18n.tsx`.
- Produces: `@caseai-connect/chat/locales` and `@caseai-connect/chat/chat.css`; from the index, `Markdown`, `HighlightedCodeBlock`, `InlineCode` if an app imports it, and what the apps import of `field-text.ts`.
- Produces, in each app's `src/app/i18n.ts`: one list of the shared catalogs the app loads, `packages/app-ui`'s then `packages/chat`'s, which `activateLocale` and `i18n.spec.ts` both read. `activateLocale` merges them in that order, then the app's own, which wins.

- [ ] **Step 1: Keep the catalogs of `main`** for the comparison of Step 6: each app's `src/locales/*.po` and `packages/app-ui/src/locales/*.po`, copied outside the repository.
- [ ] **Step 2: The package's catalog and its checks.** Create the files of the catalog, empty. Each app's `lingui.config.ts` gets a third catalog (`path: "<rootDir>/../../packages/chat/src/locales/{locale}"`, `include: ["<rootDir>/../../packages/chat/src"]`). `vitest.config.ts` of the package compiles Lingui's macro before the React Compiler, in the order the Desk's `vite.config.ts` uses. `setup.ts` activates English with no catalog.
- [ ] **Step 3: Write the failing specs.** In each app's `i18n.spec.ts`: every language of the app is in each shared catalog's `LOCALES`; a message that any two catalogs the app loads both hold has one translation, every pair compared. In each app's `i18n.dom.spec.tsx`: a text of `packages/chat` shows in French: render `HighlightedCodeBlock` or `Markdown` from the package and find one of its texts by its French accessible name.
- [ ] **Step 4: Move the six files** with `git mv` from the Desk, delete Evaluation's, and rewrite the imports: in the package, the contracts come from `@caseai-connect/chat-contracts` and the package's own modules by relative path; in the apps, from `@caseai-connect/chat`. The Desk's extraction and Evaluation's `RunRecordSheet` import from the package.
- [ ] **Step 5: The stylesheet.** `chat.css` takes, as they are, the `@theme inline` block, the `:root` and `.dark` values and the highlight rules of the Desk's `global.css`, the `@source` of streamdown (same relative depth to the root's `node_modules`), and an `@source` of the package's `src`. Each app's `global.css` keeps Tailwind, `app-ui`'s stylesheet, then `@import "@caseai-connect/chat/chat.css";`, and its comment says where the chat's tokens are.
- [ ] **Step 6: The texts.** `npm run i18n:extract` in the Desk, then in Evaluation: the second run changes nothing in the package's catalog. Write each translation the package's catalog lacks from the catalogs of Step 1, character for character, plural forms included. Then compare with Step 1, by a script kept outside the repository: every `msgid` an app held on `main` has the same `msgstr`, in the six languages, in the app's catalog or in a package's. `npm run i18n:check` passes in both apps.
- [ ] **Step 7: The dependencies.** A dependency only the moved files imported (`streamdown`, `shiki` if no app code imports it any more) leaves the app's `package.json` and joins the package's; `@caseai-connect/app-ui`, `@lingui/react`, `lucide-react`, `cn` and what else the moved files import join the package's too (`@lingui/react` as a peer). knip names what an app no longer uses. The lockfile follows, in place.
- [ ] **Step 8: Verify the look.** Build both apps. Each built stylesheet holds `--text-message`, `--quote-mark`, the `::highlight(caseai-cited)` rule and a class of streamdown's that `main`'s build holds. Each build holds the French text of the package in a chunk.
- [ ] **Step 9: Run the gates.** The parity check passes without a new baseline (the moved files left both apps; `global.css` is still the same in both). **Commit** — `refactor: the Markdown of the chat, its texts and its stylesheet in @caseai-connect/chat`

---

### Task 4: The components move

**Files:**
- Move from the Desk's `src/features/conversation/` to `packages/chat/src/`, and delete Evaluation's copies: every component, hook, helper and spec both apps hold (after Task 2, every file of the feature that is the same in both apps, `form-fields.ts` and its spec included). `components/` to `components/`, `hooks/` to `hooks/`.
- Move to the package's test kit: `writeMessage` (`src/test/message-box.ts`), and a render helper that gives a component Lingui, a query client and a test chat.
- Stay in each app: the files "File structure" lists. `chat-parity.spec.tsx` and its snapshot stay for Task 5.
- Modify: `packages/chat/src/index.ts`, `packages/chat/package.json`, `package-lock.json`, the package's catalogs; in both apps, the files that stay, `package.json`, `src/locales/*.po`

**Interfaces:**
- Consumes: Task 3's catalog, stylesheet and test kit; `createTestChat` and `createChatWrapper`.
- Produces, from the index, what the apps' own files import: `ConversationView` and its props, `ConversationSkeleton`, `Composer` (the Desk's `NewConversation`), `ChatMessageView` (Evaluation's `ReadOnlyConversation`), and the types and helpers they need. An export of today that only moved files imported leaves the index.

- [ ] **Step 1: Prove the copies are the same.** Run the parity check: it passes. List the files of the feature both apps hold: those are the files to move.
- [ ] **Step 2: Move** with `git mv` from the Desk, delete Evaluation's copies, and rewrite the imports: `@caseai-connect/desk-contracts` becomes `@caseai-connect/chat-contracts` (a name `chat-contracts` lacks: stop and report); `@caseai-connect/chat` becomes a relative path; `@/test/...` becomes the package's test kit. A spec that read the app's chat or the app's languages gets a test chat (`createTestChat({ host, speechLanguageOf, ... })`) and activates a language on Lingui's `i18n` with no catalog: the specs of the package read the English source.
- [ ] **Step 3: The apps.** The files that stay import from `@caseai-connect/chat`. Each feature's `index.ts` exports what the routes and the other features import, from the package where it moved (`ConversationSkeleton`).
- [ ] **Step 4: The index.** Export what the apps import, remove what no app imports any more. Check both ways with a script kept outside the repository: every name an app imports from `@caseai-connect/chat` is exported; every exported name has an importer in an app.
- [ ] **Step 5: The texts**, as Task 3's Step 6: extract in both apps, carry the translations from the catalogs of `main`, compare every `msgid` in the six languages, `i18n:check` in both apps. A message both the package and an app's own code show stays in both catalogs.
- [ ] **Step 6: The dependencies**, as Task 3's Step 7: Tiptap, `react-hook-form` and `@hookform/resolvers` if no app code imports them any more, `sonner`, `@caseai-connect/mcp-app-host`, and what else knip names.
- [ ] **Step 7: The specs.** Every moved spec passes in the package, under the React Compiler. Each app's route specs and stories pass, changed by imports only. Counts: each app loses the specs that moved, the package gains them once.
- [ ] **Step 8: Verify the look and the size.** Build both apps. Each built stylesheet holds a class only the chat's components use (`bg-annotation`, `text-message`). The entry chunk of each build stays within 1% of `main`'s (the Desk's is 1,879.60 kB on `main`): a larger one means the index pulled something in, to report.
- [ ] **Step 9: Run the gates.** The parity check passes after `-- --update`, with a baseline that holds only the files one app has and `chat-parity`'s. **Commit** — `refactor: the chat's components of the Desk and Evaluation in @caseai-connect/chat`

---

### Task 5: The end of the parity check, and the packages' own checks

**Files:**
- Delete: `apps/eval/scripts/check-desk-parity.mjs`, `apps/eval/scripts/desk-parity.json`, both apps' `chat-parity.spec.tsx` and `__snapshots__/chat-parity.html`
- Modify: `apps/eval/package.json` (the `check:desk-parity` script and its call in `check`), `.github/workflows/ci.yml` (the parity step; the Desk's chat paths and their comment in Evaluation's filter and skip message; the packages' component check), `packages/chat/package.json` and `packages/app-ui/package.json` (a `check` that runs the typecheck, Biome, `check-component-files` and the specs), `packages/app-ui/vitest.config.ts` (the React Compiler, as `packages/chat`'s), `package-lock.json` if a package gains `@caseai-connect/frontend-config`
- Check, and change only if wrong: `apps/api/Dockerfile` (the `desk-build` and `eval-build` stages copy and install every workspace package `packages/chat` now depends on)

- [ ] **Step 1: Delete** the script, its baseline, the npm script and both parity specs with their snapshots. Ruling of this plan: the snapshot spec goes. It compared two apps, and the route specs and the stories render the same conversation through each app.
- [ ] **Step 2: The packages' checks.** `check-component-files` passes in `packages/chat` and in `packages/app-ui` (its compositions), run from each package's folder. `packages/app-ui`'s specs run under the React Compiler with `panicThreshold: "all_errors"`: a component the compiler refuses is rewritten, or reported.
- [ ] **Step 3: CI.** Remove the parity step and the Desk's paths from Evaluation's filter, its comment and its skip message. The steps that run the packages' specs run their component check too.
- [ ] **Step 4: Search** the repository for `desk-parity`, `check:desk-parity` and `chat-parity`: the only hits left are in `docs/` (Task 6), in `.claude/` (Task 6) and in the plans and specs of `docs/superpowers/`, which are records.
- [ ] **Step 5: Run the gates. Commit** — `chore: the parity check of Evaluation's chat goes, and the shared packages check their components`

---

### Task 6: The docs

**Files:**
- Modify: `docs/frontend/shared-packages.md`, `docs/frontend/conventions.md`, `apps/desk/AGENTS.md`, `apps/eval/AGENTS.md`, `docs/adr/0031-frontend-stack-for-agent-built-apps.md`, the root `CLAUDE.md` if it describes what moved, `.claude/skills/end-feature/SKILL.md` (the sentence about `check:desk-parity`)

- [ ] **Step 1: `shared-packages.md`.** Row `chat`: it holds the chat's components, its Markdown, its catalog and its stylesheet; who imports what (the index, `./locales`, `./chat.css`); its dependencies as `package.json` has them; what it must not hold (a route written by hand, a client of its own, a text outside its catalog, a text that names an app, the app's configuration, what only one app shows). Row `app-ui`: `chat` imports it. The paragraph "The chat is shared in part" says the chat is shared whole, and what stays in each app. The limits on texts name both catalogs, and the list of shared catalogs each app keeps. "Build and checks": the packages' `check`, the end of the parity check. "Adding a shared package": the step about `check:desk-parity` goes. The sentence on the texts of generated shadcn components lists every file of `packages/app-ui/src/components/` that holds one (search them).
- [ ] **Step 2: `conventions.md`.** The folders, the stylesheet (the chat's tokens are the package's), the texts, the tests, and "Reading `apps/web`" if it names the dictation: each sentence the move made false, and no other.
- [ ] **Step 3: Both `AGENTS.md`.** Where each describes the conversation, the copy, the parity command and the files that moved; the reference files that moved; what stays in the app (`ConversationPage`, the slots, the texts in `chat.ts`).
- [ ] **Step 4: ADR 0031.** One amendment line dated 2026-11-27, and the paragraphs on the shared chat say it is shared whole.
- [ ] **Step 5: `end-feature`.** The line of "Evaluation checks" about `check:desk-parity` goes.
- [ ] **Step 6:** Search these files for every mention of what moved (`features/conversation`, `components/shared/Markdown`, `desk-parity`, `global.css`, "copy"). Check every path written exists. **Run the gates. Commit** — `docs: one chat for the Desk and Evaluation, in @caseai-connect/chat`

## What changed during execution

The reviews changed a few things the tasks above describe. The code is the reference:

- A feature's `index.ts` re-exports nothing of `@caseai-connect/chat`: the conventions forbid it. A route or an owner component imports `ConversationView` and `ConversationSkeleton` from the package (Task 4, Step 3 said the index would).
- `host` and the return of `mcpAppSandboxOrigin` take their types from `@caseai-connect/mcp-app-host`, where Task 1 wrote them by hand.
- The owner's panel counts as open only for a value React renders: `null`, `undefined`, a boolean and an empty string all mean closed.
- Each app has `src/features/conversation/chat.spec.tsx`, which pins what its chat object gives: the speech language of each language, the host's name, the sandbox origin of its configuration, and a translation of each of its three texts in each language.
- The package has specs the plan did not list: `ReplyError.spec.tsx` and two cases of `Composer.spec.tsx` show the texts that name the app go through Lingui, and a case of `use-mcp-app.spec.tsx` pins the sandbox origin.
- Each app's "one panel at a time" route spec also opens a resource over the app's own panel.
- Each app's `src/app/i18n.ts` keeps `SHARED_CATALOGS` as a list of `{ locales, loadMessages }`, which `activateLocale` and both tests of `i18n.spec.ts` read.
- `react-dom` is a peer dependency of `packages/chat`: `AnnotationBadge.tsx` imports it.
- The package's stylesheet names the files Tailwind reads (`components/` and `highlighter.tsx`), so its specs, its test kit and its catalogs are left out.
- Both apps' `src/test/render-with-i18n.tsx` are as on `main`: the chat provider Task 1 gave them went once `Composer.spec.tsx` moved. The Desk's `src/test/render-with-query-client.tsx` is deleted: its last user was the parity spec.
- Each app's `.dependency-cruiser.cjs` changed twice, with the product owner's go: `@caseai-connect/mcp-app-host` left its allowlist, and a rule, `packages-by-their-name`, refuses a relative path from an app's `src` into `packages/`.
- The comments of `packages/frontend-config/scripts/check-component-files.mjs` say the shared packages run it too.
- The changelog has an entry for the change of Evaluation's panels.
- Six generated shadcn components of `packages/app-ui` hold an English text that is in no catalog. `docs/frontend/shared-packages.md` lists them. Translating them is a change of its own.

## After this PR

Before the merge, a person checks by hand, in both apps and in French and English: a message sent and its reply streaming, an attachment, a quoted passage and an annotation, the sources of a reply, a resource in its panel, the forms panel, an MCP App card, the dictation button, a thumbs-up and a report, and a change of language. In the Desk: the memory proposals and the memory panel. In Evaluation: a tester's session with its feedback panel, and the read-only transcript.
