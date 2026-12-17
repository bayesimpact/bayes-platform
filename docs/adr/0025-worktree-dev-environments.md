# ADR 0025: One dev environment per git worktree

* **Status**: Accepted. Its sign-in, Dex, was replaced by a profile picker ([ADR 0030](0030-local-sign-in-oidc-picker.md)). The tooling (`wt`, the dashboard) has since moved to the team's internal tools, with its later decisions; this repository keeps the environment it describes.
* **Date**: 2026-10-08
* **Deciders**: Alexis, Jérémie
* **Scope**: Local development: `infra/worktree/`, `infra/database/` (shared stack, `router` profile), `infra/dex/`, the `/worktree-env` skill, `CLAUDE.md`.

---

## 1. Context and problem statement

Several Claude Code sessions and agents work in parallel git worktrees. Until now every worktree
shared the main checkout's database, Redis, ports and URLs: `.worktreeinclude` copied the `.env`
files as they were, and `CLAUDE.md` forbade a second stack. Two branches could not run at once,
a branch's migrations landed in everyone's database, and workers of one checkout could take the
jobs of another. Developers want, for each worktree, what `npm run dev` and
`npm run dev:workers-main` give them in the main checkout, with its own data and URLs, until the
pull request is merged.

The tooling must run on the shared dev VM (reached from a laptop through SSH port forwarding) and
on MacBooks with Docker Desktop. Windows comes later.

## 2. Decision

**Each worktree runs its own compose project of dev containers, routed by one Traefik per
machine on `http://<worktree>.connect.localhost:8800`.**

* **Containers for every dev server.** `infra/worktree/docker-compose.yaml` runs the API, the
  workers, the web app, the agent widget, the help site, the pdf-converter, the three Storybooks, Grafana,
  a Dex and a Redis (`bullmq`) per worktree, from `node:24.21.0-trixie-slim` like production. The
  worktree is bind-mounted at its own path; `node_modules` live in volumes of the project, so the
  same setup works on Linux and on a Mac, whose host binaries are darwin builds. Containers restart
  with Docker, so an environment lives until it is removed.
* **One router for the machine.** The `router` profile of the shared stack runs Traefik on
  `127.0.0.1:8800` and a dashboard at `http://dev.connect.localhost:8800`. Routes come from Docker
  labels. Plain HTTP: Chrome and Firefox resolve `*.localhost` and treat it as a secure context, so
  no certificate has to be trusted. Only one port crosses the SSH tunnel of the VM.
* **Same origin for the API.** `/api` and `/public` of `<worktree>.connect.localhost` go to that
  environment's API, so the web app keeps calling its own origin and CORS stays untouched.
* **Databases copied, never shared.** The `db` step copies `connect` into `connect_wt_<worktree>`
  with `pg_dump | pg_restore` (it works while the main API is connected, which `CREATE DATABASE
  ... TEMPLATE` does not) and creates an empty `connect_wt_<worktree>__test`. The branch's
  migrations run on both at every `up`. The worktree's own `.env` files point host commands at
  them.
* **A Dex per environment.** Local sign-in moves from Auth0 to Dex (see `infra/dex`). Dex only
  accepts exact redirect URIs, so each environment runs its own Dex that lists its own URLs, with
  the people of its database and a local dev password. Accounts are linked by verified email at
  the first sign-in (ADR 0021), so nothing is lost.
* **Separate Redis, traces and emails.** BullMQ reads neither a database index nor a prefix, so
  isolation needs a Redis per environment. Traces go to the Phoenix project `wt-<worktree>` (the
  collector now inserts its default project instead of overwriting it). Emails go to Mailpit.
* **The skill is the only trigger.** `/worktree-env <name>` creates the worktree and its
  environment; `npm run wt -- up` does it in any worktree. The name can be an issue number, so
  `/worktree-env 135` serves `http://135.connect.localhost:8800`. Agent worktrees (`agent-*`) never
  get one.

## 3. Consequences

* An environment costs about 7 GB of memory and about 2 GB of disk. The VM runs several; a 16 GB
  Mac runs one, a 32 GB Mac three. `npm run wt -- stop` pauses one.
* The shared Postgres accepts 500 connections and its services restart with Docker.
  `make db-tests` no longer recreates it outside CI.
* The document bucket of the shared SeaweedFS stays shared: deleting a document in an environment
  deletes the file for the main checkout too.
* The main checkout keeps `npm run dev` on the host, with the shared Dex on port 5556.
* Environments outlive the session that created them. `npm run wt -- cleanup`, run in the
  background by a session start hook, removes an environment, its databases, its worktree and its
  branch once the pull request is merged or closed, only when nothing would be lost: no
  uncommitted change, no commit outside the pull request, nobody working in it. It starts in
  report-only mode.

## 4. Alternatives considered

* **Host processes under a small supervisor, Traefik on host ports.** Lighter, but each worktree
  needs its own block of ports, the processes do not survive a reboot by themselves, and the macOS
  path differs. Rejected for containers, which also give health checks and labels for routing.
* **Kubernetes: a local cluster per machine, a namespace per worktree.** Deleting a namespace
  removes an environment in one command, as `docker compose down -v` does, and routes are named
  per namespace. The rest stays the same work: copying and dropping databases, Dex accounts, the
  `.env` files of host commands, `node_modules` per platform, cleanup after the merge. In exchange,
  every machine runs a cluster, which a 16 GB Mac can hardly afford next to an environment; host
  commands reach each environment's Redis through port mappings or port-forward; and the shared
  stack ends up split between Compose and the cluster. The production chart cannot serve as is: it
  runs production images and cannot mount the source tree. Kubernetes fits another need, preview
  environments per pull request on a remote cluster.
* **Terraform for each environment.** Its Docker provider can describe the same containers, but it
  adds a state per worktree that must outlive it, drifts when a container is stopped or changed by
  hand, and has no logs, exec or file watching. Its PostgreSQL provider copies a database from a
  template, which fails while the source database has open sessions. Terraform stays at the
  machine layer, where it manages the dev VM and the dev bucket.
* **Keycloak.** It accepts wildcard redirect URIs and derives its issuer from the request, but it
  is heavier and the team prefers Dex, which the repository already runs.
* **One Phoenix per worktree.** About 600 MB each; a project per worktree in the shared Phoenix
  gives the same separation.
* **TLS with a local CA.** Needed only if a browser refused `http://*.localhost` as a secure
  context; Chrome 141 and Firefox 142 accept it.
