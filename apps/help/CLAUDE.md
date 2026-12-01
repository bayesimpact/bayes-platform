# Help Center Rules (Astro — apps/help)

## Scope Confinement: Never Modify Anything Outside `apps/help`

**Rule**: All work on the help center MUST stay inside `apps/help/`. You MUST NOT
create, edit, delete, move, or rename any file outside `apps/help/` — this
includes root config (`biome.json`, `turbo.json`, root `package.json`,
`tsconfig` bases), other apps (`apps/api`, `apps/web`, `apps/agent-widget`), and
shared packages (`packages/**`).

- If a task appears to require a change outside `apps/help/` (e.g. a root config
  tweak, wiring `VITE_HELP_CENTER_URL` in `apps/web`, adding a workspace-wide
  dependency), **STOP and ask the user first**. Do not make the change yourself.
- Explain what the outside change would be and why, then let the user decide
  whether to do it themselves or explicitly authorize you for that one change.
- This applies to every tool that mutates files (Write, Edit, mv/rm via shell,
  formatters run with `--write`, etc.). Read-only inspection of files outside
  `apps/help/` is fine.
- Running commands is fine as long as they do not write outside `apps/help/`.
  Prefer scoping commands to this app (e.g. run Biome as
  `npx biome check --write apps/help`, not on the repo root).

**Rationale**: the help center is a self-contained static Astro app. Keeping all
changes within its folder makes the work reviewable in isolation and avoids
unintended side effects on the rest of the monorepo.

---

# When asked to "make a guide" — the one-shot checklist

This is the authoritative procedure. Follow it end-to-end; the sections below are the
detail. Everything here was learned the hard way — don't skip a step.

1. **Scope.** Only touch `apps/help/`. Anything outside → STOP and ask (§Scope
   Confinement).
2. **Feature & placement.** Map the feature to a `guides-*` sub-category
   (§Guide categories); `order` = next free integer within it; pick EN+FR slugs. Only
   ask the user if the feature name is genuinely ambiguous (several candidates share
   it) — otherwise infer and proceed.
3. **Derive from the CURRENT code — never from memory or an earlier read**
   (§Fidelity method, Phase 0–1). Re-read the real components NOW (the code moves);
   follow imports from the feature's entry component. Write the **render inventory**:
   every screen / dialog / tab / field AND its render condition (feature flag,
   project state). Depict the **fully-provisioned superset** and annotate the
   conditional surfaces — **never silently drop one** (that's how tabs get missed).
4. **Labels & icons verbatim** (§Fidelity Phase 2, §Writing style): copy each label
   from the **EN + FR** locale files; exact Lucide names/paths; keep
   hardcoded-English labels as-is; **neutral** sample data; terminology is always
   **"workspace" / "espace de travail"**, never "project".
5. **Build the walkthrough** = a NEW hand-built `*Walkthrough.astro` with a **unique
   scoped root class**. Copy only the shared **FORM** (208px/680px shell, controls,
   `DUR = 6000`, spot/observe mechanics, the Studio sidebar with the **Settings group
   anchored to the bottom**). Use the **PRODUCT coral palette, pinned locally** —
   never the site's Bayes beige/gold, never global tokens, never real-component
   markup (§Walkthrough animations, §Consistency). **Re-derive the content** (tabs /
   fields / labels / steps) for THIS feature; never copy a sibling guide's content
   without re-verifying it against the code.
6. **Model state consequences** (§Actions have consequences): the animation's state
   must change with the actions — a created agent appears (active) in the sidebar, an
   uploaded document becomes a row, an invited member appears in the Pending invitations section, then in the members grid once they accept, etc.
7. **Write both MDX** (EN + FR) on the skeleton (§MDX skeleton), importing the
   walkthrough; one `### n` sub-section per animation step. **Exhaustive by rule —
   no step omitted** (§Writing style → Level of detail): from the entry point to the
   final result, every screen/dialog/tab/field/label in bold verbatim, serving end
   users *and* AI agents. If it's not in the guide, the AI cannot answer it.
   **If the feature is feature-flagged, add the flag callout** (§Feature-flag
   callout) — a blockquote in both EN + FR telling the reader the feature is optional
   and how to get it enabled.
8. **Verify — the gate** (§Fidelity Phase 5, §Validate): `astro build` **and**
   `astro check` at 0 errors; grep the built HTML for **every** tab/label; **diff the
   tab set (count + order) against the component**; confirm the pages render.
9. **Guard** (§Fidelity Phase 6): header comment in the `.astro` naming the source
   components + the date; re-run the inventory on any later edit.

Golden rule: put nothing in a guide you can't point to in the code (component, locale
key, icon) — and prove it in the Phase-5 check before saying it's done. Conversely,
leave **nothing out**: a guide is complete only when a first-time user could finish
the feature end-to-end from it *and* an AI agent could answer any "where is X / how
do I Y" from its words alone (§Writing style → Level of detail). The **site chrome**
is the Bayes brand DA (§Design System); the **animations** are not — they stay
Studio/coral.

---

# Design System: the Bayes one, vendored (light-only)

The help center's chrome is **the Bayes design system itself**, the one bayesimpact.org and the
decks wear: not a look-alike. Its source of truth is the private
`bayesimpact/website` repo (`packages/ui` = @bayes/ui, `packages/brand` = @bayes/brand, and the
site's `src/styles/doc-page.css`). This repo cannot depend on it, so
`scripts/sync-bayes-ui.mjs` copies what the help center uses into **`src/vendor/bayes-ui/`**
(tokens, self-hosted fonts, `components.css`, `lang-switcher.css`, `document.css`,
`doc-page.css`) and **`public/brand/`** (the marks), and the copy is committed.

- **Never edit `src/vendor/` or `public/brand/` by hand.** Change the file in `website`, merge
  it there, then run `node scripts/sync-bayes-ui.mjs` from `apps/help` (it reads `website`'s
  `origin/main` from `../website` next to this repo, or `WEBSITE_REPO_DIR`).
  `node scripts/sync-bayes-ui.mjs --check` says whether the copy is stale. `src/vendor` is
  excluded from Biome (`apps/help/biome.json`) because it is formatted as upstream wrote it.
- **No colour or font is written in this app's chrome.** Use a token (`var(--bg)`,
  `var(--ink)`, `var(--card)`, `var(--muted)`, `var(--border-soft)`, `var(--gold-bg)`,
  `var(--accent-orange)`, `var(--font-display)`…) or a Tailwind utility, whose colour names
  `global.css` maps onto those tokens (`bg-background` = `--bg`, `text-foreground` = `--ink`,
  `bg-card`, `bg-secondary`/`bg-muted` = `--cream`, `text-muted-foreground` = `--muted`,
  `border-border` = `--border-soft`, `bg-primary`/`border-primary` = `--accent-orange`). A
  missing token is added in `website` first. The one exception is the system monospace stack
  for code, which @bayes/ui does not provide.
- **Orange is punctuation** (eyebrows, the active rule, the focus ring), never a fill or body
  text. The gold marker highlight is `.hl` (the `highlight` frontmatter / `home.highlight`).

## Page layout = the site's document pages (/platform, /sectors)

- **Header**: `Header.astro` is the site's bar (`.site-nav`: fixed, 72px) with the help
  center's own tools in place of the marketing menu: logo + "Help center", search, "Back to
  the app", the globe language switcher (`lang-switcher.css`), and on article pages the
  burger that opens the sidebar. It stays independent of bayesimpact.org's pages because the
  same image serves every install.
- **Footer**: `Footer.astro` mirrors bayesimpact.org's footer (website ▸
  `src/layouts/BaseLayout.astro`): brand block, the four-column site menu, the copy line. When
  the site's footer changes, update this one in step.
- **Home**: `.dp` page, a `.gp-hero.dp-hero` with `SectionHead as="h1"` (title, lead, search,
  category index), then one `section.band.b-paper` per top-level category opening on a
  `SectionHead` (pill = category label, title = its description), sub-categories as `.dp-sub`,
  guides as `DocCards` (`.cards` / `.card`).
- **Article**: `DocsLayout.astro`: a `.gp-hero` (breadcrumb as the eyebrow, `.gp-title`,
  `.gp-lede`, reading-time pill), then one white band holding sidebar, prose and table of
  contents. `SectionHead.astro` must keep the website's markup, since the styles are vendored.
- Check desktop and 375px after any layout change; the sidebar and the table of contents
  stick under the 72px bar.

## Hard rules

- **Light-only. NEVER reintroduce dark mode.** No `.dark` block, no `dark:`
  utilities, no `@custom-variant dark`, no `prefers-color-scheme`, no theme toggle.
  It was removed on purpose. (The platform itself has no user light/dark toggle
  either — its "theme" is a brand *colour* key, `coral`.)
- **Orange = punctuation, gold = accent.** Don't turn buttons or links orange.
- Match bayesimpact.org / `@bayes/ui`; when in doubt, look at those files.

## Walkthrough animations are the EXCEPTION — they use the PRODUCT palette

Every `*Walkthrough.astro` widget is a **hand-built replica** that declares the
platform palette (coral `--primary`, neutral greys) on its **own scoped root class**
(`.msw` / `.anw` / `.caw` / …), so the site-wide Bayes beige/gold rebrand never leaks
in — the animation must look like **apps/web / `packages/ui`** Studio, NOT the brand
DA. Do NOT restyle animations to beige/gold, and do NOT mix in a different form:
every widget shares the same shell (208px sidebar, 680px height — save the non-Studio
exception in §Walkthrough component spec), controls, `DUR = 6000`, and mechanics (see
"Consistency" below). A one-off that uses global
tokens or the real component markup will clash with the other guides — don't.

---

# Fidelity method — derive from the real components, verify, never copy blind

Animations are hand-built HTML replicas of the platform. They drift and miss things
(conditional tabs, renamed fields, per-tab behaviour) unless authored against the
**current** code with a verification gate. Follow this every time.

## Per-animation procedure

- **Phase 0 — Freshness.** Re-read the target components **now** — the code moves
  (merges, refactors). Never trust an earlier read. From the feature's entry
  component, follow the imports to the components that actually render.
- **Phase 1 — Render inventory (before any HTML).** Write the real structure:
  route(s), screens/dialogs, and for every container (e.g. a tab list) **list EVERY
  item AND its render condition** (always / feature-flag X / project-state Y).
  Depict the **fully-provisioned superset** and annotate the conditional ones —
  never silently drop a conditional surface (that's how the orchestration/embed
  tabs got missed).
- **Phase 2 — Labels & icons verbatim.** Copy each label from the **EN + FR** locale
  files (note where from); exact Lucide names/paths; keep hardcoded-English labels
  as-is; neutral sample data.
- **Phase 3 — Cut the steps.** One step per action/screen, covering **every**
  inventory item. An inventoried surface with no step is a gap to fill.
- **Phase 4 — Build.** Reuse only the shared shell/mechanics/CSS; **re-derive the
  content** (tabs, fields, labels, steps) for THIS feature — never copy a sibling
  guide's content without re-verifying it against this feature's code.
- **Phase 5 — Verify against the code (the gate).** 1:1 checklist inventory→replica;
  **diff the tab set (count + order) against the component**; grep the built HTML for
  every tab label; `astro build` + `astro check` at 0 errors.
- **Phase 6 — Guard.** Record the source components + date in a header comment in the
  `.astro` file; re-run Phase 1 on any future edit.

**Golden rule:** put nothing in an animation you can't point to in the code
(component, locale key, icon) — and prove it in the Phase-5 checklist before finishing.

## Actions have state consequences

The animation's state must evolve with the actions, like the real app:

- Creating an agent → it appears in the **AGENTS** sidebar list and becomes the
  **active** item from the editor steps on (see `navNewAgent` in the agent
  walkthroughs: a hidden nav item revealed + `.on` once `step.page` is an editor
  page).
- Uploading a document → a new table row; inviting a member by email → a card in the
  **Pending invitations** section, and a member card once they accept; etc.

Model these per step (reveal/activate elements as the flow progresses) — a static
sidebar/table through a create flow is a fidelity bug.

## Studio sidebar layout (all walkthroughs)

The **SETTINGS** group (workspace name + Evaluations / Analytics / Sources / Members
/ Admin) is anchored to the **bottom**: the AGENTS list fills the space and pushes it
down, mirroring the platform (`SidebarContent` is `flex-1`). Implement with
`.grp-label.stack { margin-top: auto }`. The active nav item uses
`bg-sidebar-accent`.

## Agent editor reference (verified 2026-11-16 — RE-VERIFY before reuse)

Source of truth: `AgentCreator.tsx` (dialog), `AgentActions.tsx` and
`AgentMoreActions.tsx` (agent page), `AgentEditor.tsx` (sections, sheets and their
conditions), `AgentEditorPageView.tsx` (layout), `AgentEditorSaveStatus.tsx`,
`sheets/AgentEditorSheet.tsx`, `AgentSettingsHistorySheet.tsx` and each `tabs/*Tab.tsx`.

- **Create:** New Agent dialog → **Agent type** [Conversation / Extraction / Form] →
  **Name** (≥3 chars) → **Create** → navigates to the editor. Conversation is the
  default type. **Form is not an agent type**: it creates a conversation agent with
  the **Form filling** tool on (`agent-form.shared.ts`).
- **Agent page:** **Edit** (`settings-2` icon) with a **Draft** badge or the published
  version (`v3`), then a **More** menu (`ellipsis`) with **Duplicate** and **Delete**.
  Cards: New Chat, Feedback, App (Production, once published), Evaluation, Members.
- **Editor = a page of its own**, outside the Studio layout: its left menu (Back, agent
  name, *Edit Conversation/Extraction Agent*) replaces the Studio sidebar. Walkthroughs
  show it with the `.esb` menu and the `in-editor` class on `.shell`.
- **Draft sections save by themselves** (no Save button): a status at the top right
  reads **Saving…**, **Draft saved**, **Version n · published** (no draft) or
  **Unsaved changes** + **Retry**. Document tags, resource libraries and conversation
  categories are saved on the agent itself: they apply at once.
- **Conversation** sections: General, Model, Sources, Tools, then **Conversation
  categories** (only if the project has categories). Under **More**: **MCP Servers**
  (flag `agent-mcp`, a section whose switches apply at once), **Orchestration** (flag
  `agent-orchestration`) and **Embed** (flag `agent-embed`). Orchestration and Embed
  open a full-page sheet with **Cancel/Close** and **Save**, then the **Apply these
  settings now?** confirmation: they apply in production, outside the draft.
- **Extraction** sections: General, Model, **Output**; MCP Servers under More when the
  project has non-built-in servers.
- **Manage versions** (bottom of the menu) opens the full-screen version history:
  versions list, three comparisons, changed fields, **Save version** on the draft,
  **Restore this version** on older ones.
- **General** fields: Name, **Greeting** (conversation only, count with a 2,000 max),
  **Instructions** (count; **Advanced mode** diff with the published instructions once
  they differ), Prompt variables (flag `agent-prompt-variables`). No Locale field. ·
  **Model:** Answer generation (Model + its options such as Temperature), Priority
  calls (flag), Document search (embedding model, conversation only). · **Sources:** a
  **Documents** section (Answer source + Document Tags), then a **Resource libraries**
  section (**Add library** hardcoded EN, **Manage libraries**). · **Tools:** Form
  filling, Suggest follow-up questions, Memory (flag `agent-memory`).

---

# Guide Authoring Playbook

Every feature guide is **two paired artifacts** that must stay identical in
**form** (only the content differs — see "Consistency" below):

1. A bilingual MDX doc: `src/content/docs/en/<slug>.mdx` + `src/content/docs/fr/<slug>.mdx`
2. A paired animated walkthrough component: `src/components/<Feature>Walkthrough.astro`

References to copy from (most complete first): `DocumentsWalkthrough.astro`,
`ResourceLibrariesWalkthrough.astro`.

## One-shot recipe

This expands step 3–8 of the master checklist above. **A source doc is NOT required**
— but do NOT reconstruct from memory: **derive the flow from the CURRENT `apps/web`
code every time** (re-read it now — it moves), following the Fidelity method
(inventory → verbatim labels → verify). Only ask the user if the feature name is
genuinely ambiguous (several candidates share it). If a doc *is* provided, follow it
exactly; otherwise infer from the code and proceed without asking.

1. **Read the real UI** in `apps/web` (read-only) and reconstruct the flow:
   the feature's route(s), page component(s), dialogs/sheets, table columns, row
   `⋮` actions, bulk actions, empty state, and locales
   `apps/web/src/**/locales/*.{en,fr}.json`. Never guess a label — take exact
   EN + FR strings and the exact icons from the code.
2. **Get exact icons.** For any Lucide icon you're unsure of, fetch it verbatim
   from `https://unpkg.com/lucide-static@0.576.0/icons/<name>.svg` (lucide-react
   is pinned to `^0.576.0`). Never simplify or redraw an icon.
3. **Copy `DocumentsWalkthrough.astro`** → new `<Feature>Walkthrough.astro`.
   Rename the root class prefix everywhere (e.g. `dsw` → `xxw`), swap `STRINGS`,
   the page markup, and the `steps` array. Keep every structural/CSS value.
4. **Write both MDX files** on the skeleton below (EN + FR). Pick the guide
   **sub-category** that matches the feature (see "Guide categories" below) as
   `category`, set `order` = next free integer *within that sub-category*, and
   `updated` = today (ISO).
5. **Build & verify** (see "Validate"). Confirm the `##` skeleton and the
   component's `DUR`/`grid-template-columns` match the sibling guides.

## Deriving the flow & cutting the steps (no doc)

Reconstruct the ordered actions from the code and cut **one animation step per
discrete action or screen** — fine-grained, like the existing guides
(resource-libraries = 10, documents = 8 steps). The recurring
shape to look for and reuse:

1. Open **Sources** in the sidebar (backdrop = workspace overview, spot Sources).
2. Select the feature's sub-item (spot it).
3. Primary action on the (empty) page — the top-right button (spot it).
4. The create/upload **dialog**: fill fields / add tag, then confirm (spot confirm,
   observe the fields).
5. The **result** row in the table — wait for `Embedding Status` = Ready where
   relevant (observe the status).
6. Per-row **`⋮` menu** (View / Edit / Download / Delete as applicable)
   — spot the dots.
7. Secondary flows the feature actually has: expand a row, **tag** it (Edit → Add
   tag → Update), **bulk-select** + toolbar (Add tag / Remove tag / Delete),
   **select-all** via the header checkbox, manage **Tags** (Create tag …), attach
   to an agent, etc. Include only what exists in the code; add a numbered step per
   real action.

Keep the backdrop for steps 1–2 = the workspace overview (reuse the `overview`
page markup from `DocumentsWalkthrough.astro`). Mirror the sidebar exactly and set
the active sub-item to the current feature.

## MDX skeleton (identical order, both languages)

```
---
title: <Feature>
description: <one line>
category: <guide sub-category id — see "Guide categories">
order: <next integer within that sub-category>
updated: <YYYY-MM-DD>
---

import <Feature>Walkthrough from "@/components/<Feature>Walkthrough.astro"

<Intro para 1 — what it is>
<Intro para 2 — where it lives: "under Sources…", "belongs to the workspace">

## <Concept>            ← how it works / how agents use it — BEFORE the animation
<one short paragraph>

## The full flow at a glance
The walkthrough below replays every step in the real interface. Use **Prev / Next**
to move at your own pace; each step highlights the button to click and the area to
watch.

<<Feature>Walkthrough lang="en" />   (lang="fr" in the FR file)

## Step by step
### 1. <action>   ← one numbered subsection per animation step, exact button labels
…

## Tips
## Troubleshooting
```

FR headings are fixed translations: `## Le parcours complet en un coup d'œil`,
`## Étape par étape`, `## Conseils`, `## Dépannage`. The concept heading is
feature-specific (e.g. `## Comment les agents utilisent les documents`).

**Extra `##` sections are allowed, additively.** Beyond this spine a guide MAY add
feature-specific sections when the feature has real content that doesn't fit the
canonical ones: one or more extra **concept** `##` *before* the walkthrough (as in
apps-overview), and/or feature sections *after* `## Step by step` and before
`## Tips` (e.g. `## Version history`, `## What happens at runtime`). Extras must carry
genuine content (not padding), be mirrored EN + FR, and **never reorder, rename, or
replace a canonical section**.

## Feature-flag callout (MANDATORY when the feature is flagged)

Some features only render when a **feature flag** is enabled on the project — the
Phase-1 render inventory records this (§Fidelity Phase 1). Flags live in `apps/web`:
grep `feature="<key>"` and `hasFeature("<key>")` (e.g. in `StudioRoutes.tsx`,
`SidebarFooterChildren.tsx`, `AgentEditor.tsx`, the `*Button.tsx` gates). Known
flags that gate a documented feature: `project-analytics`,
`evaluation` (Evaluations **and** Evaluation dashboard), `agent-orchestration`,
`agent-embed`, `agent-mcp`.

If the guide's feature is behind a flag, you **MUST** add a **blockquote callout**
right after the intro/placement paragraph (before the first `##` heading, or before
any existing disambiguation blockquote), in **both** EN and FR. It states the feature
is optional and how to get it enabled — flags are set platform-side, so the reader
must ask the Bayes team (a workspace admin cannot toggle them). Tailor the "if you
don't see it" locator to the feature (sidebar item / workspace-card button / editor
tab), and reuse the exact bold label from the locales.

Templates (adapt the feature name + locator, keep the form byte-consistent):

```
> **Optional feature — ask to have it enabled.** <Feature> is turned on per
> workspace. If you don't see <exact bold locator> in Studio, the feature isn't
> enabled for your workspace yet — contact the Bayes team to request it.
```
```
> **Fonctionnalité optionnelle — à faire activer.** <Fonctionnalité> s'active espace
> de travail par espace de travail. Si vous ne voyez pas <repère exact en gras> dans
> Studio, c'est que la fonctionnalité n'est pas encore activée pour votre espace de
> travail — contactez l'équipe Bayes pour en faire la demande.
```

When the guide's intro already says "It's an optional feature", keep that sentence
and still add the callout — the sentence states the fact, the callout states the
**action** (how to get it turned on). Shorten the callout's opening to
**`> **Ask to have it enabled.**`** / **`> **À faire activer.**`** in that case to
avoid repeating "optional".

## Guide categories (a `guides` parent with nested sub-categories)

Categories form a **two-level tree** (`src/i18n/categories.ts`): a top-level
category has no `parent`; a sub-category sets `parent`. The **`guides`** parent
holds no docs itself — every guide is filed under one of its sub-categories, which
mirror the Studio left-nav groups and render as indented sub-headers under
**Guides** in the sidebar and home page. Pick the `category` id that matches the
feature:

- **`guides-agents`** — Agents (creating/configuring agents). *Registered, no guide
  yet.*
- **`guides-sources`** — Sources & knowledge (Documents, Resource libraries,
  tags).
- **`guides-team`** — Team & access (members, access by email, roles, Admin settings).
- **`guides-eval`** — Evaluation & insights (Evaluations, Review campaigns,
  Analytics). *Registered, no guide yet.*

`order` on a sub-category sorts it within Guides; `order` in a doc's frontmatter
sorts it within its sub-category. Only categories that ultimately contain a doc are
shown (`groupByCategory` builds the tree from the docs present), so the parent and
any still-empty sub-category never produce an empty section. To open a **new**
sub-category, add its entry to `categories.ts` (`parent: "guides"`, bilingual label
+ description, an `icon` from `Icon.astro` — add the Lucide glyph there if missing)
in the same commit as the guide.

## Writing style

### Level of detail (non-negotiable)

Guides are read by **two audiences at once**, and must serve both fully:

- **End users** following along click-by-click in the real UI — they need every
  concrete action named.
- **AI agents** answering questions from the guide text alone — they can only state
  what the text says, so anything omitted becomes an answer they cannot give.

Therefore:

- **No step may be omitted or glossed over.** Document the flow from the very first
  entry point to the final result — how the user *gets to* the feature (which app /
  card / sidebar item / button, with its exact label and icon), every screen, dialog,
  tab, field, toggle, dropdown option, and confirmation, and what happens after each
  action. If clicking something opens a dialog, the dialog is its own step. If a page
  has three tabs, all three are covered. "Obvious" intermediate steps are still
  written — the AI agent and the first-time user do not find them obvious.
- **Numbered `### n` sub-sections track the walkthrough steps — 1:1 by default.**
  You MAY fold a short run of *adjacent, closely-related* animation steps (e.g. the
  `⋮` row menu + bulk-select + select-all) into one numbered step — but only when the
  fold drops **no** content: every action, screen, dialog and label those steps show
  must still appear, in bold, in that step's prose. Never the reverse: a paragraph
  must not describe a screen the animation doesn't show, and no animated action may be
  left undocumented. A screen shown in the animation whose content appears in **no**
  prose step is a gap to fix.
- **Every on-screen label appears verbatim and in bold** — buttons, tabs, fields,
  menu items, empty-state text, status badges, validation messages — in both EN and
  FR, taken from the locale files (§Fidelity Phase 2). Never paraphrase a label.
- **Name the exact control**: "click **Run Evaluation** (top right)", not "start the
  run". State where it is (top-right, in the row's `⋮` menu, in the editor header)
  and what it does.
- **Cover conditional and edge surfaces**, not just the happy path: empty states,
  disabled/greyed buttons and why, feature-flag-gated screens (annotate them as
  optional/"if enabled"), and the **Troubleshooting** entries for each way a step can
  stall or fail.
- Keep prose **tight** — exhaustive coverage does not mean verbose sentences. Short,
  direct, label-dense; use numbered/bulleted sub-lists inside a step when it has
  several fields.

**Litmus test before finishing:** could a user who has never opened the feature
complete it end-to-end from the guide alone, and could an AI agent answer "where is
X / how do I do Y" for every X and Y in the feature, using only the guide's words? If
not, a step or label is missing.

### Other rules

- **Terminology: always "workspace" / "espace de travail"**, never "project" /
  "projet".
- **Keep platform-hardcoded English labels as-is** even in FR (e.g. **Add library**
  / its **Search libraries…** /
  **No libraries found**). Flag these in the text when useful.
- **Neutral sample data** — no vertical inferred (see root CLAUDE.md). Use generic
  names (`handbook.pdf`, `example.com`, "Getting started"), not the doc's own
  domain samples (e.g. medical "Patient 1").
- Cross-link sibling guides where relevant (`/en/documents`, `/fr/documents`).

## Walkthrough component spec (what MUST be identical across all guides)

- **Isolation**: wrap everything in a unique root class (`.rlw` / `.wsw` / `.dsw`
  / …). All CSS is scoped under it. Declare all design tokens locally on that
  class **and** a `:global(html.dark) .<prefix> { … }` dark override so the widget
  follows the site's light/dark toggle. Do NOT add a theme toggle.
- **Shell** (platform `variant="inset"`): `grid-template-columns: 208px 1fr;
  height: 680px`. Left sidebar (see below) + inset card (`.inset`) with a top bar
  (`panel-left` toggle) + dotted `.canvas` + a coral `.fab`.
  - **Exception — non-Studio surfaces.** A walkthrough for a screen that isn't inside
    the Studio sidebar layout — the app launcher, login/onboarding, and the full-page
    Evaluation / Test / Review dashboards — MAY drop the 208px sidebar and use its own
    `.frame` layout. It MUST still keep the **680px height** and every other shared
    element (controls, `DUR = 6000`, spot/observe mechanics, coral palette). This
    exception is limited to genuinely non-Studio views; **every walkthrough of a
    Studio page keeps the `208px 1fr` / 680px shell.**
- **Controls**: **Prev / Next** buttons + `Step X / N` counter + clickable dots +
  play/pause + a progress bar. `const DUR = 6000` (the `progress i.run` CSS
  `var(--dur, 6000ms)` default MUST match).
- **Mechanics**: pages are absolutely-stacked `.page` divs cross-faded via
  `data-active`; `.spot-on` = pulsing coral ring on the **button to click**;
  `.observe-on` = dashed coral outline on the **zone to watch**; `.subwrap.open`
  expands the Sources sub-menu; the active sidebar item is toggled per step;
  honor `prefers-reduced-motion`; **always full page, never zoom**.
- **Data flow**: a `lang` prop selects from a `STRINGS = { en, fr }` table
  (server-rendered text). A `steps` array of `{ page, sources, nav, spot,
  observe, text }` (text from `s.steps[i]`) + `labels` are passed to the client
  script via `<script define:vars={{ steps, labels }}>`. Query the DOM scoped to
  the root (`root.querySelector`), not globally.
- **Icons & logo — exact, never simplified**: use the exact Lucide path for the
  icon the real component uses; use the real brand logo copied verbatim from
  `apps/web/src/common/components/themes/Logo.tsx` (coral `#f18c6e` path + black
  `#010101` circles, with `.logo svg { stroke:none }` + explicit `fill`). SVGs
  injected at runtime via `innerHTML` do NOT receive scoped styles (they render
  `fill:black`) — keep every SVG **static in the template**.

## The Studio sidebar (identical in every walkthrough)

- Header: real Logo + org **Bayes Impact Demo** + **Studio** (coral).
- `AGENTS` group (+ `plus`): **Bayes Assistant** (`bot-message-square`),
  **Conversation Agent** (`bot-message-square`), **Extraction Agent**
  (`scan-text`), **Form Agent** (`form`).
- Settings group: workspace name **Demo** + **Settings/Paramètres**; **Evaluations**
  (`list-checks`, chevron) · **Analytics** (`bar-chart-3`) · **Sources**
  (`database-zap`, chevron) ▸ **Documents** (`file`) /
  **Resource libraries** (`library-big`) · **Members** (`users`) · **Admin**
  (`settings-2`).
- User footer: **Alex Martin** / `alex.martin@example.com` (`chevrons-up-down`).
- Sample identity is fixed: org `Bayes Impact Demo`, workspace `Demo`, user
  `Alex Martin` / `alex.martin@example.com`.

## Icon map (feature → exact Lucide name)

conversation agent `bot-message-square` · extraction `scan-text` · form `form` ·
Documents `file` · Resource libraries `library-big` ·
Sources group `database-zap` · Evaluations `list-checks` · Analytics `bar-chart-3`
· Members `users` · Admin `settings-2` · Review campaigns `megaphone` · new/add
`plus` · close `x` · back `arrow-left` · card arrow / next `arrow-right` · chevrons
`chevron-right` / `chevron-down` · user `chevrons-up-down` · sidebar toggle
`panel-left` · row menu `ellipsis-vertical` · view `info` · edit `pencil` · delete
`trash-2` · download `file-down` · upload `upload-cloud` ·
tags (button) `tags` · single tag `tag` · external link `external-link` · check
`check`.

## Known hardcoded-English labels in the product (keep them as-is)

- Resource library picker: **Add library**, **Search libraries…**, **No libraries
  found** — `apps/web/.../ResourceLibraryPicker.tsx`.

## Consistency (hard rule)

All guides share the **exact same form**, only content differs: the MDX `##`
skeleton, the component shell (208px sidebar, 680px height), controls, `DUR = 6000`,
highlight mechanics, theme handling, terminology, and sample identity must be
byte-for-byte consistent with the existing guides — save the three documented
exceptions: the **non-Studio shell** (§Walkthrough component spec), **additive extra
`##` sections** (§MDX skeleton), and **step folding** (§Writing style → Level of
detail). When adding one, diff its skeleton and its `DUR`/`grid-template-columns`
against the siblings.

## Validate (Astro build; `npx` is NOT on PATH)

```
node ../../node_modules/astro/astro.js build   # run from apps/help; node at "C:\Program Files\nodejs"
```

Then confirm: build is 0-error; the new pages exist in `dist/{en,fr}/<slug>/`; the
component root class appears in the built HTML; the `##` skeleton and component
constants match the sibling guides. `astro check` also works for type-checking.

---

# API reference pages (Developers category)

The pages `public-chat-api*.mdx` document the public chat API for external
integrators. They are reference pages, not walkthrough guides:

- **Apply**: the EN/FR pair with identical slugs, the frontmatter schema (plus
  `apiVersion`), the category registry, design tokens, neutral sample data, and the
  `astro build` + `astro check` gate.
- **Do not apply**: the "make a guide" checklist, the walkthrough component, the MDX
  skeleton with `## Step by step`, and the Studio fidelity method. There is no UI to
  replicate.
- **Source of truth**: `packages/api-contracts/src/public-chat/`, the public chat
  controller and guards, and `public-contract.spec.ts`. Never the old `docs/` file.
- These pages are part of the frozen public contract (`docs/public-api-contract.md`):
  editing them needs a maintainer's go and the `public-contract-approved` label, and
  their `apiVersion` must equal `PUBLIC_API_VERSION`.
