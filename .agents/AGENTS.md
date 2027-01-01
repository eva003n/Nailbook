# AGENTS.md — Nailbook

Website booking + M-Pesa payments for a Kenyan nail salon — Node.js/Express API,
React 19 PWA, BullMQ workers, and a shared packages library (pnpm monorepo).

**Toolchain:** Node.js `22.21.1` (`.nvmrc`), pnpm `12.16.1`. Worktree defined in `pnpm-workspace.yaml`.

## Coding styles
- TypeScript strict mode, no `any` types
- Use named exports, not default exports

## Client privacy in logs
**Never let a client's private details reach a log.** Many people and services can read logs, and they are kept for weeks. On 1 January 2027 a failed payment wrote a client's full phone number to the live log.

- **Never log** a client's name, phone number, email, notes, health details or M-Pesa details. This covers every level, including debug, and error messages too.
- **Never log things whole** that can hold them: a job's data, a request or reply body, a database record, or a web address with its `?` part.
- **Log IDs instead,** such as the booking, payment or notification ID. List the fields to log one by one, so a new field stays out by default.
- **The logger hides phone numbers and emails as a safety net.** It can't recognise names or notes, so it is never a reason to log them.
- **If the user shares a log with client details,** don't repeat them in replies, commits, pull requests, docs or tests. Use made-up ones, such as `254700000001`.
- **If you find a leak,** tell the user, fix it and add a test that fails if it comes back.

## Commands
Run everything per-app with `pnpm --filter <app> <script>`; `apps/packages/core` is built first and consumed by api + worker.

| Task | Command |
|---|---|
| Install | `pnpm install` |
| API dev | `pnpm dev:api` (or `cd apps/api && pnpm dev`) — port 8000 |
| PWA dev | `pnpm dev:web` (or `cd apps/web && pnpm dev`) — port 5173 |
| Lint (api, web) | `pnpm --filter ./apps/api lint` · `pnpm --filter ./apps/web lint` |
| Typecheck | `pnpm --filter <app> typecheck` (api, web, worker); `pnpm --filter ./apps/packages/core typecheck` |
| Unit / component test | `pnpm --filter <app> test` (api, web, packages/core, worker) |
| Single test file | `pnpm --filter <app> exec vitest run <path/to/file.test.ts>` |
| Single test by name | `pnpm --filter <app> exec vitest run <path/to/file.test.ts> -t "<test name>"` |
| Integration tests | run inside `apps/api` `test` — needs real Postgres (`test`) + Redis up |
| E2E (Playwright) | `pnpm --filter ./apps/web test:e2e` |
| Single E2E spec | `pnpm --filter ./apps/web exec playwright test <path/to/file.spec.ts>` |
| Prisma (schema lives in packages/core) | `pnpm --filter ./apps/packages/core db:migrate` · `db:seed` · `prisma:generate` — all `--config prisma/prisma.config.ts` |

## Repo layout
```
apps/api/src/
  modules/v1/ # auth | bookings | business-hours | calendar | technicians | customers | dashboard | events
              # health | notifications | payments | push-subscriptions | services
              # settings | slots | walk-ins | webhooks
  shared/     # middleware | lib | utils | types

apps/packages/core/src/         # @nailbook/core — shared domain (booking, walkins), utils,
                           # notification schemas; Prisma schema + seed live here (prisma/)

apps/web/src/
  pages/      # site (public website) | dashboard | calendar | bookings | walk-ins | customers
              # payments | notifications | settings | more
  components/ # layout + ui (dumb components)
  hooks/      # useSSE, useOnline, usePushSubscription, data-hooks
  lib/        # api client, auth, schemas, sse, IndexedDB
  store/      # Zustand (auth, ui)
  tests/      # unit | integration | e2e (Playwright)

apps/worker/src/           # ONE background process, a BullMQ Worker per queue
  index.ts       # entry — starts the workers, one graceful shutdown
  lib/           # shared config, logger, redis, prisma, queues, shutdown
  payment/       # M-Pesa STK Push + callback + verification
  notification/  # SMS / email / web-push senders
  booking/       # every minute: frees unpaid times, alerts about waiting approvals, marks whose walk-in turn it is

docs/         # PRD, design, database and research; approved screens in docs/screenshots; page guide in UI_UX_SPECIFICATION.md
```

## Rules by area

| Area | File |
|---|---|
| Backend architecture, DB, API design | [backend.md](./backend.md) |
| PWA conventions, components, routing | [frontend.md](./frontend.md) |
| Booking and payment logic | [domain.md](./domain.md) |
| Testing and git workflow | [workflow.md](./workflow.md) |

## Spec docs (read before acting)
| File | Read when |
|---|---|
| `PRODUCT_REQUIREMENTS.md` | Any feature: scope, rules, salon policies, release order |
| `PROPOSALS.md` | Suggesting or discussing new features. Ideas only: never build one until the owner approves it and it has a requirement number in the PRD. **Never move a proposal into the PRD yourself.** The owner must approve it by its number or name ("I approve PR-13"). A general request such as "write the PRD", "continue" or "build it" is not approval: list the proposals it would need and ask first. Once approved, move it to the PRD, **remove it from this file**, and add it to the PRD's "Approved proposals" table. Unanswered interview questions stay here, under the new requirement number |
| `DATABASE_DESIGN.md` | Schema or query work, slots and double booking, payments |
| `UI_UX_SPECIFICATION.md` | PWA screens, design tokens |
| `RESEARCH.md` | Planning new features; Kenyan market, M-Pesa, tax and privacy background. Research, not a spec: the spec docs win on conflict, and its appendix holds older, partly outdated notes. Find topics in the table at the top |
| `RELEASE_GUIDE.md` | Releases, failed CI checks, CI settings, Node or pnpm upgrades, branch protection, M-Pesa prompts that are not sent. Update it when any of these change |

## Git branches
Work goes `feature/…` → `dev` → `staging` → `main`. The full rules are in [workflow.md](./workflow.md#branches).
- **feature/`<name>`**, **fix/`<name>`**, **chore/`<name>`** - one piece of work each, started from `dev`
- **dev** - finished work, ready to be tried together
- **staging** - like production, for trying a release
- **main** - live code in production. Merging here is a release
- **hotfix/`<name>`** - an urgent fix, started from `main`
