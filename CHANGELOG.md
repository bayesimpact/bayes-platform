# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project uses [CalVer](https://calver.org/) (YY.MM.Micro) for product versioning.

## [Unreleased]

### Added

- Voice: people dictate their messages and listen to the replies, when the agent picks a speech model for each.
- Speech models: workspaces turn them on, or add their own server, next to the models that write answers.
- Test cases from review campaigns: reviewers who are also evaluators save an agent's answer into a conversation dataset.
- Embedded chat: an agent can greet in the language of its page, set in the Studio and the playground.
- Conversation scope: each conversation of an agent picks one of the tags its settings allow, and searches only those documents.
- Embedded chat: a page gives the widget its conversation scope and the values of the agent's prompt variables.
- (beta) Schedule weekly evaluations that run again only when the production version of the agent changes.

### Changed

- Conversation agents follow shared rules for handling documents, personal data and requests they can only partly fulfill. These rules also apply to existing agents. The MCP server guides authors through testing both useful answers and refusals.

- Agent settings: the Studio opens the full editor in the Playground.
- Chat loader: the Desk, Evaluation and the Playground show the Bayes Impact star while the agent works.
- Agents: conversations now run on the platform's own engine, with the same models, tools and connected apps.

### Fixed

- Chat: retrying a failed reply replaces the error and keeps your message once.
- Test cases: a failed draft of the input can be tried again.
- Evaluation invitations: people with no access yet see their pending invitations in Evaluation and answer them there.
- Review campaigns: an activated campaign opens its invitations step and confirms its activation.
- Review campaigns: testers of a closed campaign see that it is closed, with their sessions, instead of a missing page.
- Embedded chat: the launcher's labels are in French when the page sets French.

### Security

## [26.12.2] - 2026-12-31

### Fixed

- Agents: the list of a project's agents loads quickly when its agents have many categorized conversations.
- Conversation categories: saving an agent's settings or removing a category stays fast with many categorized conversations.

## [26.12.1] - 2026-12-17

### Added

- MCP: AI assistants list, save and reuse the judge instructions of a workspace in evaluation runs.
- Dataset duplication: evaluators copy a conversation dataset with its records but not its runs, in Evaluation and through MCP.
- Evaluation run descriptions: evaluators and AI assistants describe why a run was made or what it showed.
- MCP: AI assistants manage the resource libraries of a project and their links.
- Backoffice agents: staff filter the list by publication, type, model, documents, MCP servers and integration, detailed on each agent's page.
- Gemini zones: managers choose where an agent's Gemini model runs, among the zones the workspace allows.
- Dataset subsets: evaluators group conversation records into named subsets and evaluate one subset alone, in Evaluation and through MCP.
- Dataset record status: evaluators mark conversation records as draft, needing changes or validated, and see where each record comes from.
- (beta) Evaluation run series: evaluators run one evaluation up to 10 times and compare the runs to see how stable the agent is.
- (beta) Gemma 4 thinking: managers turn thinking on or off for agents on Gemma 4 models.
- LLM token burn: dashboards show the tokens used and the cost of every LLM call, per agent and per model.

### Changed

- Workspace models: the backoffice names the platform and custom models more clearly and shows each vendor's logo.
- Side panels: the Desk, Evaluation and the Playground keep several panels open side by side, as tabs.
- Desk sidebar: the hidden sidebar shows when the pointer reaches the left edge of the window, as in Evaluation.
- Resource libraries: each resource shows a picture of its video or image, and YouTube Shorts links show a preview.
- (beta) Playground: each agent links to its page in the Studio, where its analytics, feedback and members stay.

### Fixed

- App installation: a long workspace name no longer overflows the authorization screen.
- Extraction evaluation runs: a run cancelled before it started no longer starts.
- Evaluation and Playground sidebar: a sidebar hidden under the pointer no longer stays in view.
- Log out: users stay signed out and are no longer signed back in at once.

### Security

- Resource library files: a public file link opens only a file uploaded to a resource library.
- PDF conversion: a dependency update patches known vulnerabilities in the PDF converter.
- Container images: each published image includes the operating system security updates of its build day.

## [26.12.0] - 2026-12-04

### Added

- Conversation categories: managers describe each category to guide the classification, and each change is kept as a version.
- Judge instructions: evaluators save the instructions of a run's judge and reuse them in the next runs of the workspace.
- (beta) Agent embed: managers choose between the platform's widget and their own chat on the public API.
- (beta) Agent embed: only the allowed sites of a widget can show it.
- (beta) Agent embed: managers turn the public page on or off, and it stays on for integrations in use.
- (beta) Playground: a new app to try and set up agents, opened from each agent in the Studio.
- (beta) Agent analytics: the category ranking marks the days when the name or the description of a category changed.

### Changed

- Agent model: a change of model keeps the thinking level when the new model accepts it.
- Helm chart: the API serves the chat widget on the host of the new `urls.agentWidget`. `agentWidget.extraUrls` lists other addresses that show the same widget.
- Agent switcher: the Desk and Evaluation group agents by workspace and organization, with keyboard shortcuts.
- Desk and Evaluation: the interface says workspace instead of project.
- (beta) Public chat API 1.7: in widget mode with allowed sites, the API accepts calls from the platform's widget only.

### Deprecated

- API configuration: `WEB_AGENT_EMBED_URL` and `WEB_AGENT_EMBED_EXTRA_URLS`. Use `WEB_AGENT_WIDGET_URL` and `WEB_AGENT_WIDGET_EXTRA_URLS`.

### Removed

- Helm chart: the `web-embed` deployment, its image and `urls.webEmbed`. Set `urls.agentWidget` and move the pages that load the widget.

### Fixed

- Agent model: a change to a model with other thinking levels no longer fails to save.
- Backoffice: the feature flags of a project open from its page without freezing the browser.
- CSV extraction runs: the column filters of a playground run keep only the matching rows.

### Security

## [26.11.5] - 2026-11-30

### Added

- Agent versions: managers discard the draft and delete old versions from the version history.
- Backoffice languages: the backoffice notifications are available in German, Italian, Spanish and Polish.
- Workspace models: superadmins add self-hosted models on a workspace's own servers for its agents to pick.
- MCP: AI assistants save an agent's draft as a version to evaluate it, and never put it in production.
- Desk languages: the Desk is available in German, Italian, Spanish and Polish.
- Evaluation languages: Evaluation is available in German, Italian, Spanish and Polish.

### Changed

- Agent creation: a new agent starts as a draft, and nothing uses it until someone publishes a version.
- MCP: AI assistants create agents as drafts, with the default instructions of their type when they give none.
- Models: superadmins choose in the backoffice which models each workspace offers, replacing the model feature flags.
- Review campaign report: the campaign's managers read the free-text answers, and the CSV file holds every answer.
- Desk side panels: a panel that opens or grows too wide for the page folds the sidebar.
- Evaluation side panels: a tester's session shows one side panel at a time, as the Desk does.
- (beta) Embedded chat: the message box takes one line when empty and grows with the text.
- (beta) Embedded chat: links in a reply take the color of the widget.

### Fixed

- Knowledge base: a lookup returns the passages around each match and stays within the model's limit.
- Chat: a reply that is too long for the model shows a readable message instead of the provider's error.
- Extraction evaluations: the dataset setup says when a CSV file has no data row.
- CSV extraction and extraction evaluations: a file's columns are those of its header line, whatever its first row holds.
- (beta) Embedded chat: a reply with an interactive card no longer blanks the chat on an http page.
- CSV extraction: a CSV file with no data row or no header line no longer shows "Page not found".
- (beta) Agent orchestration: the default tool name of a sub-agent keeps each accented letter, without its accent.
- (beta) Agent orchestration: the interactive card of a sub-agent that takes over is displayed in the conversation.

### Security

- Studio, Desk and Evaluation pages: another site cannot display them in a frame.
- Conversation attachments: a file is attached only in the conversation it was uploaded for.
- (beta) MCP servers: a workspace's server is called only at a public https address or at an internal host the platform allows.

## [26.11.4] - 2026-11-24

### Added

- (beta) Embedded chat: integrators can let the host page open the links of the chat.

### Changed

- CSV extraction: the Desk asks for confirmation before it stops a run.
- (beta) Embedded chat on phones: the chat opens full screen, follows the keyboard and keeps the page behind still.
- (beta) Embedded chat: the launcher works on pages whose security policy blocks injected styles.
- (beta) Embedded chat: one toast next to the launcher shows the greeting or the start of an unread reply.
- (beta) Embedded chat: visitors can write while a reply is coming, and the message goes out after it.
- (beta) Embedded chat: a reply stays marked as in progress until its cards arrive.
- (beta) Embedded chat: the loader draws the star of the logo while the agent thinks or a card loads.

### Fixed

### Security

## [26.11.3] - 2026-11-23

### Added

- Public chat API 1.6: integrations can show each source next to the sentence it supports.
- Studio languages: the studio is available in German, Italian, Spanish and Polish.
- Agent version in production: managers choose which saved version the app, the embed and the public API run.
- Agent instructions: an advanced mode edits the instructions as a diff with the last saved version.
- Agent models: agents can run on gemini-4-argon, gemini-4-hydrogen and gemini-4-carbon.
- Evaluation app: a new app runs and compares the evaluations of conversation and extraction agents.
- (beta) Agent models: agents can run on Anthropic and OpenAI models.
- (beta) MCP servers: the studio tests the connection to a server, lists its tools and edits its settings.

### Changed

- Agent editor: conversation and extraction agents share one full-page editor that saves the draft automatically.
- Agent version history: the history lists the changed fields, saves the draft as a version and restores a version.
- Review campaigns: a campaign runs on the saved agent version its managers choose.
- Desk agent switcher: users search their agents by project and type, also with Ctrl+K or ⌘K.
- (beta) Agent orchestration and embed: changes to these settings apply in production after a confirmed save.
- (beta) Agent orchestration: managers read the instructions of an agent before they add it as a sub-agent.
- (beta) Embedded chat: a new launcher and window design shows the agent's greeting before the visitor opens the chat.
- (beta) Embedded chat: the chat asks for confirmation before it clears a started conversation.
- (beta) Embedded chat: interactive cards (MCP Apps) show in the language of the widget.

### Deprecated

- Agent models: gemini-3.6-flash retires on 19 November 2026 and gemini-3.7-flash on 28 January 2027.

### Removed

- Review campaigns and evaluations: the Evaluation app replaces their former pages and the tester and reviewer apps.
- Evaluations: a new run evaluates a saved agent version only, in the Evaluation app and through MCP.

### Fixed

- Desk: a pen or touch resize of the sidebar or a side panel stops when the browser cancels the gesture.
- (beta) Interactive cards (MCP Apps): a tool call that failed no longer shows a card.

### Security

- Access rights: a first sign-in needs a verified email, and members no longer reach colleagues' files or agent settings.
- Review campaigns: testers reach a test conversation only while they test its campaign and the campaign is active.
- Message feedback: users leave feedback only on the messages of their own conversations.
- (beta) Interactive cards (MCP Apps): each card runs in an isolated frame, limited to the domains it declares.
- (beta) Interactive cards (MCP Apps): an install can serve the cards of each MCP server from its own web origin.
- (beta) Public chat API 1.5: the HTML of an interactive card comes with the domains the card declares (`csp`).

## [26.11.2] - 2026-11-16

### Added

- Desk: an open page tells you when a new version is out, and you reload it when you choose.
- Message feedback: users can mark an agent reply as a good answer, and the team sees it with the reports.

### Changed

- Evaluator role: workspace owners and admins can give themselves the evaluator role, or take it away.
- App installs: connected apps show who installed them, and a colleague cannot reconnect an app over its installer.

### Fixed

- Agent creation: a quick double submit creates one agent, and each new agent shows its actions, delete included.
- Review campaigns: transcripts match what testers saw, and the full report and end-of-phase survey open reliably.
- Extraction agents: the edit page shows the version history and save actions once.
- Agent settings: a direct link to an agent's settings or extraction playground opens the page without an error.
- CSV extraction: a CSV with many columns scrolls inside its results table instead of stretching the page.
- Extraction evaluations: run records show each scored field by name, and the run setup scrolls with many fields.
- Conversation evaluations: form-enabled agents fill forms during runs, and reviewers can read the collected fields.
- (beta) MCP servers: a direct link to a project's MCP servers page opens the page without an error.

### Security

- Agents: a person invited to one agent can no longer chat with or run extractions on the project's other agents.

## [26.11.1] - 2026-11-09

### Added

### Changed

### Fixed

- Desk: a new conversation now shows the agent's greeting message before the first message.
- Desk: you can copy a selected passage of a reply again, or choose to annotate it.

### Security

## [26.11.0] - 2026-11-06

### Added

- Apps: an app can tag a document source when it creates it, so agents can target its documents by tag.
- Follow-up questions: an agent can suggest short questions under its answers, which users send with one click.
- Invitations: one invitation gives a workspace role and several agents, accepted once.
- MCP: AI assistants can build evaluation datasets, evaluate agent drafts and read the scores, with the access a person grants.
- Workspace selection: a log out button is now on the page that lists your workspaces.
- (beta) Apps catalog: project owners and admins can browse the apps they can connect, from the Connected apps page.

### Changed

- Invitation emails: written in the inviter's language, English or French, instead of both.
- Sign-in: Studio and the Desk now share one session, so signing in, switching account or signing out applies to both.
- Analytics: conversations count only sessions with a question, and sessions opened without one are shown apart.
- Evaluation: access now comes from an Evaluator role that workspace admins give to members.

### Fixed

- Document import errors: a failed document now shows why it failed, in one readable line.

### Security

- Embedded agents: visitor messages no longer appear in URLs.
- Conversations: long messages now always get a reply, and their text no longer reaches server access logs.
- Server logs: messages people write and sign-in codes stay out of the logs, even with detailed logging turned on.

## [26.10.10] - 2026-10-31

### Added

### Changed

### Fixed

- Documents: PDFs that contain images now embed again instead of failing during text recognition.

### Security

## [26.10.9] - 2026-10-30

### Added

- Version display: the Studio and Desk user menus and the help center footer now show the deployed platform version.
- (beta) Embedding models: projects choose which models embed their documents, such as bge-m3, and each agent which one it searches with.

### Changed

- Embedded agents: an expired conversation now tells the visitor it expired and opens a new one.
- Agents: the answer language now lives in the agent's instructions, which replace the French/English setting.
- Self-hosting: Google Cloud Storage buckets now connect through their S3 API with HMAC keys, replacing the gcs storage mode.
- Desk: a rebuilt Desk replaces the previous one, and lets you quote and annotate passages of a reply.

### Fixed

- Resource libraries: a file that fails to upload now shows an error instead of nothing.
- Resource libraries: the missing link error waits for the form to be sent, and clears once a file is uploaded.

### Security

- Embedded agents: in tag mode, an agent now searches only the documents that carry its tags.

## [26.10.8] - 2026-10-29

### Added

- Backoffice: superadmins can run one-off maintenance jobs and follow their progress from a new Maintenance tab.
- Backoffice: superadmins can grant global roles from a user's page, including a new role that only creates organizations.

### Changed

- Web sources: crawled websites now appear as external sources, and recrawling one goes through the Bayes team.

### Fixed

- Resource libraries: the upload button of a resource being edited now opens the file picker instead of saving the resource.

### Security

## [26.10.7] - 2026-10-28

### Added

- External sources: tag a source, and agents filtering by those tags search all of its documents.

### Changed

### Fixed

- PDF export: the download link of an exported PDF works again with Google Cloud Storage.

### Security

## [26.10.6] - 2026-10-27

### Added

### Changed

### Fixed

- PDF export: exported PDFs are created again when documents are stored in Google Cloud Storage.

### Security

## [26.10.5] - 2026-10-27

### Added

- Agent duplication: copy an agent into a new draft, from its draft or published settings, from the studio or MCP.
- Test cases: save a good or bad agent answer into an evaluation dataset, from the playground or feedback.
- Safety review: list an agent's sessions grouped by category and open one to read it, next to the session id lookup.
- Agents: Qwen3.8-27B is available as a self-hosted model for projects that enable it.
- Agents: Gemma 4 31B is available as a self-hosted model for projects with Gemma models.
- Members: a person can now hold several roles on the same workspace, project or agent.
- Self-hosting: documents can now be stored on any S3-compatible storage.
- (beta) Prompt variables: agents can now declare `{{variables}}` in their instructions, with their values supplied when a session starts.

### Changed

- Agents: Mistral Small 3.2 replaces Mistral Small 3.1.
- Agents: Gemma 4 replaces the retired MedGemma model.
- Apps API: document upload URLs now accept only the declared file size, sent as `Content-Length`.
- Help center: a new look matching the Bayes website, with search and language switch in the header.

### Fixed

- Review campaigns: test conversations no longer appear among your App conversations.
- Conversations: a reply cut short by a server restart no longer shows a spinner after reload.
- Desk: starting a new session no longer crashes the page.
- Checkboxes now clearly show when they are checked.

### Security

- Dependencies: server libraries and Docker images are updated to patch known vulnerabilities.

## [26.10.4] - 2026-10-18

### Added
- (beta) MCP App cards can now place a message in the chat input, ready for you to review and send.

- App installs: workspace owners and admins can install connected apps themselves, granting only permissions they hold.

### Changed

- App installs: apps installed through the previous flow must be reconnected by a workspace admin, keeping their conversations and documents.

### Fixed
- Sign-in: a sign-in left open for a long time now completes on its own and returns to the last page.
- (beta) MCP App cards: a stray punctuation mark no longer shows up as a reply next to a card.

### Security

## [26.10.3] - 2026-10-15

### Added

### Changed

### Fixed
- Self-hosting: agent replies no longer write a security warning to the error logs on every turn.

### Security

## [26.10.2] - 2026-10-14

### Added
- Safety review: people granted access on an agent can read any of its conversations from a session id.
- Apps: an installed app can let people outside the platform talk to the workspace's agents.
- Apps: the studio now lists the apps connected to a project and can revoke them.
- MCP: AI assistants can list projects, create agents and edit agent drafts with the access a person grants them.

### Changed
- Self-hosting: the Bull Board queue dashboard now runs as its own service, outside the API.

### Fixed
- Conversations: an assistant reply that never ends no longer crashes the server.
- Extraction agents: project members can now upload CSV files and delete the documents they uploaded.
- Studio playground: a new chat now greets with the welcome message of the version being tested.
- Conversations: the form state of an agent without sub-agents no longer says that a sub-agent filled it.

### Security
- Apps: installing an app now only sends its credentials to the app's registered secure addresses.
- Apps: revoking an installation now cuts the app's access at once.
- Review campaigns: testers and reviewers who accept an invitation no longer become members of the campaign's project.
- PDF conversion: dependency updates patch known vulnerabilities in the PDF converter.

## [26.10.1] - 2026-10-07

### Added
- (beta) Agent memory: conversation agents can remember facts about signed-in users, with their approval.

### Changed
- Notifications: the app's notifications now show in the user's language.

### Fixed
- Studio: opening a project page after visiting an agent no longer shows an error.
- Sign-in: network drops and open tabs no longer sign users out, and signing in again returns to the same page.

### Security

## [26.10.0] - 2026-10-07

### Added
- External sources: Studio lists each source with its app, and can delete the source and its documents.
- Kubernetes: the Helm chart can install an optional Phoenix to read LLM traces.
- Sign-in: any OpenID Connect provider, such as Keycloak, can authenticate platform users.
- Embed widget: visitors and host sites can start a new conversation instead of resuming the stored one.
- Invitations: invited people accept in the app, through a link or an email sent when SMTP is configured.
- Project members: each member's page lists every permission their project role grants.
- Project members: owners and admins can switch another member between the admin and member roles.
- (beta) Apps: installed apps can manage the project's document tags.

### Changed
- Traces: LLM traces go to any OpenTelemetry backend, and trace links follow a configurable URL instead of Langfuse.
- Chats: Studio and Desk ask for confirmation before deleting a chat.
- Sign-in: a refused first sign-in now explains why and what to do next.

### Fixed
- Review campaigns: changing the targeted agent of a draft campaign is now saved.
- Review campaigns: reopening the editor now shows the selected campaign instead of the previous one.
- Evaluation: reloading an extraction dataset page no longer shows an error.
- Backoffice: the create organization button is hidden from users without that permission.
- Sign-in: sessions survive network drops and several open tabs, and signing in again returns to the current page.

### Security
- CSV extraction: only the member who created a run can now open it.
- Document tags: a tag can no longer be attached to a parent from another project.

## [26.09.4] - 2026-09-29

### Added
- (beta) Apps: platform staff can install external apps on a project to read it and add documents.

### Changed
- Analytics: conversation categories now show per agent, ranked by volume with their share and daily trend.
- Extraction agents: documents uploaded for a run now use the agent's own upload flow and access rules.

### Fixed
- Analytics: conversations and questions per session now include conversations held in the embedded chat.

### Security

## [26.09.3] - 2026-09-23

### Added
- Usage statistics: a read-only analytics schema gives activity per workspace to dashboards, never a user or a conversation.
- Public chat API: the routes are now versioned under /public/v1/ and documented on the help site.
- Kubernetes: a Helm chart installs the platform anywhere, with bundled Postgres and Redis.
- (beta) MCP servers: connect servers that use OAuth by authorizing access in the browser, alongside API keys.
- (beta) Orchestration: a sub-agent can take the conversation over, then hand back what it collected.

### Changed
- Session titles and categories are now computed after each reply, reliably on every model.

### Fixed
- Forms: an answer already collected is no longer erased when the assistant does not know a later field.
- (beta) Review campaigns: reviewers see a session's form with the version of the form that collected the answers.
- Voice input: microphone transcription now follows the interface language, including French set as fr-FR.
- Navigation: opening a workspace, a new project, another agent or session now lands on the right page when the platform is served under a sub-path.
- Sign-in: an error returned by the identity provider is shown with a retry button instead of reloading endlessly.
- (beta) MCP App cards: the reply text stays visible next to the card, and a failing sibling card no longer reloads the others.
- (beta) Conversations with MCP App cards now open at once, each card showing a placeholder until it is ready.
- (beta) PDF export: more reliable on large documents, download card in the agent's language, files kept as long as the link works.

### Security
- MCP servers can no longer be enabled or disabled on an agent that belongs to another project.
- Security updates of dependencies and base images across all services.

## [26.09.2] - 2026-09-08

### Added

- Self-hosting: one Docker image can serve the web app and the API together, configured by environment variables.
- (beta) Priority calls: agents on Gemini 3.x models can now enable the priority tier from the Model tab.
- Agents can run on gemini-3.7-flash and gemini-3.8-flash.
- Public agent banner: an optional notice pinned above the conversation on the public page and in the widget.
- Public page link: the Embed tab shows the shareable URL that serves an agent without a host website.
- (beta) PDF export: agents can turn markdown into a downloadable PDF with a built-in MCP server in every workspace.

### Changed
- (beta) Links and downloads inside MCP App cards now open in a new tab.

### Fixed
- Refreshing the page during a reply no longer loses the answer.
- An interrupted reply can be sent again.

### Security
- Security updates of dependencies and base images across all services.
- Deleting a document or purging a conversation now also removes its file and rendered page images from storage.

## [26.09.1] - 2026-09-02

### Added

### Changed

### Fixed
- Agents no longer confuse the day and month of today's date.

### Security
- Only platform superadmins can update terms documents.

## [26.09.0] - 2026-09-01

### Added
- Backoffice staff can review user roles and browse a catalog of role permissions.
- Conversation retention: conversations are kept 30 days by default, configurable per workspace.
- (beta) Gemma and MedGemma agents accept PDF documents in chat and extraction.
- (beta) Embedded public chat shows the MCP App UI for tools that provide one.

### Changed

### Fixed
- Improved detection of tool calls leaked into agent replies.
- The chat widget hint no longer blocks clicks on the page underneath.
- (beta) The MCP Servers tab on the agent editor shows translated labels and each server's saved state.
- Chat shows an error message instead of an empty reply when the model fails.
- Agent replies no longer show a leaked internal tool-call tag; the platform hides it and still runs the tool.
- Agent and session pages display correctly on small screens.
- Opening a workspace no longer intermittently shows an unexpected error page.

### Security

## [26.08.0] - 2026-08-25

### Added
- Agents now have a draft and a published version of their settings.
- Studio playground: each agent reply shows a version badge.
- Studio playground: a version picker in the header selects the settings version for new messages.
- Studio extraction agents: each run shows a version badge.
- Studio extraction agents: a version picker selects the settings version for a run.
- Extraction evaluations: a version picker selects the agent settings version for a run.
- Extraction evaluations: each run shows the settings version it ran with.
- Extraction evaluations: the run history is a table with one row per run.
- Extraction evaluations: selected runs can be compared side by side.
- Back-office administrators can create an organization from the organizations panel.
- Embedded (public) agent sessions get a session title and categories, support form filling, and count in the category analytics.
- Agents that run a retiring model show a banner with the retirement date and the replacement model.
- (beta) Conversation chat shows the MCP App UI for tools that provide one.

### Changed
- Access control moves to a unified roles-and-permissions model (WIP).
- Conversation agents report the session title, categories, and cited sources in one mandatory report, enforced by the platform.
- Gemini models use the EU endpoint again; only gemini-3.6-flash uses the global endpoint (not available in the EU region).
- gemini-2.5-flash and gemini-2.5-pro retire on 30 September 2026.
- The Gemini 3.x models are available to every project.
- Form agents are now merged with conversation agents.

### Fixed
- Agent editor: restoring a version updates the form fields immediately.
- Scanned PDF documents now import with their extracted text.
- Agent editor no longer crashes when the page reloads while the settings load.
- CSV extraction runs from the Studio playground no longer show in the Desk app, and vice versa.
- New CSV extraction runs are personal.
- Studio no longer crashes when a project opens right after onboarding restarts.

### Security
- Cross-origin browser calls to authenticated endpoints are now limited to the platform's own domains.

## [26.07.3] - 2026-07-24

### Added
- (beta) MCP Servers: connect external MCP tool servers to a project and enable/disable them per agent (conversation and form).
- (beta) Evaluations: compare conversation-evaluation runs — select runs from the run history and open a side-by-side comparison of their settings and summary scores, plus a per-record table showing how each run scored on every case (best score highlighted); runs now carry a short id shown in the history, on the run report, and on the comparison, and clicking it opens that run in a new tab; the run-history, run-report, and comparison pages use a wider full-width layout for their tables.
- (beta) Evaluations: optional judge instructions per conversation-evaluation run — add extra grading guidance in the run dialog and the LLM judge applies it on top of the expected output when scoring; the instructions used are shown on the run report and, when they differ, in the run comparison

### Changed
- (beta) Evaluations: conversation-agent evaluation moved from the Studio into the Evaluation app — build datasets of input/expected-output records (add them inline one after another or paste a batch as CSV), run them against a chosen version of an agent's settings in the background, and follow each run's scores (rated 0–5 by an LLM judge whose model you pick per run) live on its own report page; the run's "view agent" panel shows the exact settings version that was scored, and existing Studio evaluations are migrated into a "Studio evaluations" dataset per project

### Fixed
- Conversation agents answer from their knowledge base instead of from memory: the retrieval tool was renamed and its description rewritten so that smaller models stop skipping the lookup and inventing an answer
- Extraction runs: the run page updates live after cancelling a run, and refreshes when switching runs
- Extraction document uploads are capped at 25 MB, with files over the limit rejected upfront
- (beta) Evaluations: conversation and extraction runs now execute the agent exactly as the Studio does — same master prompt and same tools (document retrieval, sources, resource libraries, MCP servers, sub-agents) — so evaluation scores reflect the agent's real behaviour; previously evaluated agents ran with a legacy prompt and no tools at all
- (beta) Evaluations: cancelling and retrying conversation-evaluation runs is now reliable — a cancelled run can no longer restart itself, a failed retry no longer leaves records stuck, and the run page updates live after a retry instead of freezing on "pending"
- Renaming an agent no longer creates an extra settings version in the agent's history
- Tags management panel: the tag list scrolls, so long or nested tag lists stay reachable
- French UI: the "Add library" button on an agent's Resources tab is now translated
- Markdown (`.md`) files can be uploaded as documents, like other plain-text formats
- Extraction agents accept Markdown and plain-text documents, in addition to PDF, images and CSV
- Tester feedback form: the submit and back buttons no longer stretch full-width, fixing the layout on smaller screens

### Security

## [26.07.2] - 2026-07-16

### Added
- Visual output-schema editor: set an optional min/max range on number fields, allow enum and array types

### Changed
- Branding is now file-based: `public/theme/` contains `theme.css`, `logo.svg`, and `favicon.svg` — replace these files to rebrand the app, no env vars needed
- Agents delegating to a sub-agent share the recent conversation, so sub-agent replies stay on topic

### Fixed
- Agent version history now shows the diff on the first open instead of a blank panel

### Security

## [26.07.1] - 2026-07-15

### Added
- (beta) Gemini 3.1 Flash Lite & Gemini 3.5 Flash available for all Agents
- Agent editor shows the settings version history: browse versions, compare changes, restore in one click
- Agent session chat shows a live activity timeline while the assistant is streaming, with descriptive per-tool statuses and a check once each step completes
- Agent session chat has a message navigator to jump to any earlier message in the thread
- Form agents have a visual output-schema editor: add fields, choose a type, mark them required, and drag to set the question order the assistant follows — with a toggle to let the assistant choose the order instead, and a raw-JSON advanced mode as a fallback

### Changed
- Onboarding screen automatically refreshes pending invitations every 30 seconds, so newly received invitations appear without a manual page reload
- Agent session chat has a better message-scroller
- Agent editor saves each configuration tab independently, so editing one tab no longer requires re-saving the whole agent; switching tabs with unsaved edits prompts to discard them
- Backoffice feature flags are now managed through a searchable dialog with side-by-side Available/Enabled columns, reachable from both the projects list and the project detail page
- Terms acceptance submit button stays disabled until both the general conditions and privacy policy are accepted

### Fixed
- Editing a single agent tab no longer clears the agent's greeting message
- Agent temperature is returned as a number instead of a string, matching the API contract
- Submitting a message in an agent session no longer jumps the transcript to the first message
- Accepting the terms now advances past the terms screen instead of leaving the user stuck on it

### Security

## [26.06.17] - 2026-06-30

### Added
-  (beta) Mistral Small 3.1 available for all Agents
### Changed

### Fixed
- (temp) skip page markdown from web crawl list HTTP responses to avoid HTTP 500 errors.

### Security

## [26.06.16] - 2026-06-29

### Added

### Changed

### Fixed

### Security

## [26.06.15] - 2026-06-26

### Added
- Studio conversation session view surfaces the form results produced by delegated form sub-agents, opened in a side sheet from the relevant message

### Changed
- Conversation agent system prompts use the agent's configured prompt directly, without prepending a hardcoded identity header
- Sub-agent Langfuse traces are grouped under the parent run's session, and the parent's tool-call event carries a direct link to the sub-agent trace
- Form agent prompt instructs the agent to ask one question at a time, extract multiple field values from a single answer, and update fields when the user revises a previous answer
- `fillForm` tool instructions explain that the agent can pass `getFormState: true` (including alongside partial field updates) to retrieve the current form state, and should only send fields that are new or have changed

### Fixed
- Langfuse generations report cached prompt tokens (Vertex/Gemini `cachedContentTokenCount`), so context-cache hits and savings are visible instead of being dropped
- Agent system prompts place the current date at the end instead of the start, so the stable instructions form a byte-identical prefix that Vertex implicit context caching can reuse across runs (including sub-agent runs invoked via a parent agent)
- Listing sub-agents for a non-conversation parent agent returns an empty list instead of failing with an error

### Security

## [26.06.14] - 2026-06-25

### Added
- Agents can delegate to a form agent as a sub-agent: the parent passes the user's latest answer, and the form sub-agent fills the form and replies with the current form state and the next question to ask
- Agents can delegate to a conversation agent as a sub-agent: the parent passes the user's latest answer, and the conversation sub-agent answers using its own tools and replies to the parent agent
- Sub-agent runs are recorded as their own Langfuse trace, linked back to the parent agent's trace

### Changed

### Fixed

### Security

## [26.06.13] - 2026-06-25

### Added

### Changed

### Fixed
- Form agent session: collected values panel was not visible on desktop

### Security

## [26.06.12] - 2026-06-24

### Added

### Changed

### Fixed
- Campaign tester UI is now mobile-friendly
- Accepting an invitation no longer resets the user's role to a lower permission level

### Security

## [26.06.11] - 2026-06-24

### Added
- Successful extraction runs display their duration on the result page

### Changed
- Extraction agent runs use extended, configurable network timeouts so long-running document extractions are less likely to time out

### Fixed

### Security

## [26.06.10] - 2026-06-24

### Added

### Changed
- Extraction runs are processed in the background through a dedicated queue, so submitting a run returns immediately and multiple runs are handled reliably without blocking the request

### Fixed
- Extraction run status resumes streaming after a page reload, so a pending run no longer stays stuck on "pending" once it completes

### Security

## [26.06.9] - 2026-06-23

### Added
- Extraction runs have a dedicated result page (like CSV runs), accessible from the history list

### Changed
- Extraction status updates in real-time

### Fixed

### Security

## [26.06.8] - 2026-06-22

### Added

### Changed

### Fixed
- Agent extraction PDF upload correctly shows the last extraction result after upload completes
- Deleting an extraction run requires confirmation
- Uploaded documents now appear in the extraction document list after upload (CSV uploads were not refreshing the list)

### Security

## [26.06.7] - 2026-06-19

### Added

### Changed

### Fixed
- Users without admin or owner permissions can upload documents in the agent extraction app

### Security

## [26.06.6] - 2026-06-19

### Added
- Extraction documents and evaluation dataset files now share a single list where each item can be opened in a details panel and deleted individually or in bulk
- The document details panel now displays file sizes in a human-readable format (e.g. "22.3 MB")

### Changed

### Fixed
- Memberships, feedback, and embed settings now reload reliably when switching between agents or projects

### Security

## [26.06.5] - 2026-06-18

### Added
- Documents can now be selected in bulk from the documents list, then deleted, tagged, or untagged in a single action
- Back-office now has dedicated tabs for Users, Projects, Organizations, and Agents, each with list and detail views

### Changed
- Single-document uploads now upload directly to storage via the same presign/confirm flow as bulk uploads, removing the previous API-side file size limit
- Resource create/edit forms now validate inline against the same rules as the API and show per-field character counters

### Fixed
- Back-office user list no longer causes out-of-memory crashes; DB queries have been optimised and agent memberships are no longer eagerly loaded
- Back-office search now correctly filters users, projects, and organizations by name instead of returning unrelated results
- Attaching a document in chat now only offers file types the backend actually accepts
- Duplicate document chunks are no longer included when retrieving sources for the LLM context
- Failed resource and resource-library saves now show the actual error from the server instead of a generic message

### Security

## [26.06.4] - 2026-06-17

### Added
- Resource libraries: create and manage libraries of resources (files and links) in the Studio, then attach them to agents so the resources are injected into the agent's prompt
- Agents can surface resources from their attached libraries directly in the chat, displaying them as cards to the user
- Resource files can be downloaded from the chat
- Extraction history: CSV extraction runs can be opened directly from the history dialog, navigating to the corresponding run's results
- The crawling queues (URL crawling and web source embeddings) are now visible in the Bull dashboard for monitoring and debugging

### Changed
- Agent creation is now a single dialog where you pick the agent type and name, replacing the previous multi-step flow
- Document search (RAG) mode descriptions have been rewritten in plain, user-friendly language
- Source tag badges on the agent Sources tab now show tooltips describing each tag
- The "public-documents" tag now displays an in-app description explaining that its sources can be downloaded from the chat
- The web sources page now has a dedicated title and description
- Records left running when an extraction run is cancelled now show a distinct "Cancelled" status instead of being marked as errors

### Fixed

### Security

## [26.06.3] - 2026-06-16

### Added
- Sources tagged "public-documents" can be downloaded from the chat sources panel

### Changed

### Fixed

### Security

## [26.06.2] - 2026-06-12

### Added

### Changed
- Extraction records are processed in parallel, speeding up runs
- Cancelling an extraction run is now faster, especially for large runs.

### Fixed
- Reviewers can now reopen completed review campaigns from the Reviewer app and consult sessions, reviews, and reports in read-only mode

### Security

## [26.06.1] - 2026-06-12

### Added
- Exctraction agent can handle CSV file
- Embed widget display mode: configure each agent's chat widget to appear as a floating bubble (modal, default) or a side drawer, set per embed config from the Studio
- In-platform help chat: a chat lets users ask questions about the platform directly from within the app

### Changed
- Workers can run as separate CPU and GPU pools: each worker instance now selects which queues it consumes via the required `WORKER_QUEUE_NAMES` env var (fails fast if unset or unknown), instead of every instance consuming all queues
- Workers ship as two Docker images — a CPU image (no Docling) and a GPU image (Docling/Torch included) — built from the `cpu-workers-runtime` and `gpu-workers-runtime` targets

### Fixed
- Chat responses no longer display partially or crash the app when the browser's auto-translate feature is active
- Agent Sources tab now reacts correctly to RAG mode changes
- The "Tags" rag mode option is now hidden in the dropdown when the project has no document tags
- Tester review-campaign sessions now show the actual submitted result for form-based agents instead of an empty placeholder, and the session list refreshes automatically when a form is submitted
- Testers no longer get stuck on an endless loading screen after starting or opening a session in a review campaign

### Security

## [26.06.0] - 2026-06-04

### Added
- Organization owners and admins can now rename their organization directly from the onboarding page
- Workspace administration page (general settings + agent categories management)
- Manage agent categories per workspace directly from the Studio (add / delete)
- Evaluation extraction runs can be scoped to a subset of dataset records: choose to run against the entire dataset or a specific number of records (1 to N)
- Evaluation extraction datasets can be renamed after creation via a dialog
- Evaluation extraction run detail page has a "View Agent" button showing the agent's model, temperature, language, document search mode, system prompt, and output schema
- Evaluation extraction runs can be deleted from the run history
- Evaluation extraction datasets can be deleted from the dataset list
- Evaluation extraction run detail page shows how long a finished run took
- Users can now edit their display name from the user menu

### Changed
- Evaluation extraction dataset column roles can be assigned in bulk: select multiple columns and apply a role (target / input / reference / ignore) to all of them at once
- Evaluation extraction run CSV results are available for download even when the run is cancelled
- Workspace name can be edited from the new Admin page instead of a dialog in the header
- Agent categories management moved from the Backoffice to the workspace Admin page
- New agents have all project categories pre-selected by default
- Evaluation extraction run records are indexed by run and status, speeding up queries for large runs

### Fixed
- Importing large evaluation extraction datasets no longer times out: records are now inserted in bulk instead of one row at a time
- Agent deletion reliably soft-deletes all related records within the transaction
- Project deletion reliably soft-deletes all related records within the transaction

### Security

## [26.05.3] - 2026-05-29

### Added
- (beta) Agent orchestration: configure conversation agents with sub-agents and delegate runtime tasks to them as tools

### Changed

### Fixed
- Allow entering commas in comma-separated form fields
- Remove Gemma 4 thought tokens

### Security

## [26.05.2] - 2026-05-27

### Added
- Display evaluation extraction run metrics in Bull Board
- Retry failed evaluation extraction runs from the UI
- Require users to accept General Conditions of Service and Privacy Policy before accessing the app
- Manage General Conditions of Service and Privacy Policy from the Backoffice
- (beta) Medgemma 1.0 available for all Agents
- (beta) Gemma 4 available for all Agents
- (beta) Web sources crawling
- (beta) Embed a conversation agent as a chat widget on any external website

### Changed

### Fixed
- Recover stuck evaluation extraction worker jobs after rebooting
- Langfuse trace
- Paginate user list in Backoffice
- Paginate organization list in Backoffice

### Security

## [26.05.1] - 2026-05-05

### Added
- Allow to reprocess documents after a timeout

### Changed

### Fixed
- Hide FYI column in evaluation matching

### Security

## [26.05.0] - 2026-05-04

### Added
- Conversation and form agents can now send an optional greeting as the first message of a new session
- Link to Help Center
- Track user activities for further auditing
- Define agent document RAG modes — off, all, or tagged
- Add tag selection before document upload (single and batch)
- Bull board UI for queue monitoring
- Copy chat messages to clipboard
- Warn before closing or refreshing the tab during document uploads
- List pending invitations
- Add a backoffice
- (beta) Display analytics per agent (sessions per day)
- (beta) Medgemma available for Conversational Agent
- (beta) Agents can connect to external MCP servers for additional tools
- (beta) Evaluate extraction agents against datasets
- (beta) Project-level agent categories and category analytics
- (beta) Review campaigns: invite testers and reviewers to evaluate an agent with structured feedback, blind reviews, factual question marking, and aggregate reporting with CSV export

### Changed
- Agent configuration is now organized into tabs (General, Model, Sources, and Form or Output) for easier editing
- New user interface to list organizations, workspaces, agents, sessions
- Unified observability: structured logging, request tracing, error alerting, and queue health monitoring via GCP
- Only list sessions belonging to the selected agent
- Expand document upload dropzone to cover the entire page

### Fixed
- Form result panel now scrolls when it has more fields than fit on screen
- Restricted access to Studio mode for non-admin users

### Security

## [26.04.2] - 2026-04-08

### Added

### Changed

### Fixed
- Form agent messages were sent to the LLM in wrong order, causing incoherent conversations when filling form fields

### Security

## [26.04.1] - 2026-04-03

### Added
- (beta) Analytics

### Changed

### Fixed
- Bad agent session listing (avoid 404 errors on some agent sessions)

### Security

## [26.04.0] - 2026-04-01

### Added
- Agent sessions can be deleted

### Changed
- Expanded RAG document MIME support to include Word, Excel, PowerPoint, and additional image formats (TIFF, BMP, WebP), alongside PDF/CSV/plain text.

### Fixed

### Security
- Update dependencies to address security vulnerabilities

## [26.03.1] - 2026-03-27

### Added
- In-app invitations: invite and remove users from agents and projects with role-based access
- Role-based authorization: define rights levels between users and admins across organizations, projects, and agents
- New navigation UI with breadcrumbs, organization/project selector, and agent member management
- Multi-file upload: upload up to 400 files at once with progress indicators
- Default prompt and schema for new agents
- Agent-scoped document tag filtering for conversations
- Document processing with Docling for extracting content from PDFs and other file formats
- (beta) Medgemma available for Extraction Agent
- (beta) Sources tool: display document sources used by the AI directly in chat messages

### Changed
- Renamed "Project" to "Workspace" across the application

### Fixed
- Race condition causing infinite streaming status
- Scroll issue in feedback modal

### Security
- Added Trivy vulnerability scanning for API and workers Docker images
- Added Gitleaks workflow for secret detection in commits

## [26.03.0] - 2026-03-13

First public release of Bayes Platform, open-sourced under the MIT license.

### Added
- AI agents: create conversation and extraction agents with configurable prompts, models, and JSON schemas
- Agent sessions: chat with AI agents, with real-time SSE streaming and tool message display
- Form-filling agents: LLM-powered form completion with side panel UI
- Document management: upload, tag, and organize documents per project
- RAG pipeline: PDF embedding generation, storage, and LLM tool to query embeddings with tag-based filtering
- Document embedding status: display processing state of uploaded documents
- Agent feedback: collect and review user feedback on agent messages
- File attachments: upload PDFs and images as chat messages for AI analysis
- Dictaphone: voice input for agent conversations
- Multi-tenant architecture: organizations, projects, and membership-based access control
- User onboarding: smoother first-time setup with automatic organization creation
- CLI for user/org import: bulk import users and organizations from CSV
- Async job processing: BullMQ-based worker system for background tasks (document processing, embeddings)
- Observability: Langfuse tracing integration for agent sessions
- Internationalization: English and French support with automatic locale discovery
- Theming: configurable color themes (coral, blue) with environment variable support and dynamic favicon
- Studio mode: admin interface renamed from "admin" with nav menu switch
- GCP deployment: full production pipeline with Cloud Run, Cloud SQL, and GCS storage
- Open-source release: MIT license, README, and GCP installation guide
- (beta) Evaluation system: create evaluations with LLM-generated reports

### Fixed
- Missing embedding models in production
- Workers not correctly launched in production
- Onboarding redirect when no project exists
