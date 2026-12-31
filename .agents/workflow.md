# Testing & Workflow

## Testing

### What to test where
| Type | Scope | DB |
|---|---|---|
| Unit | Pure functions: slot engine, phone normalisation | None |
| Integration | API modules end-to-end | `wannysnails_test` (real PostgreSQL) |
| Component | React components and hooks | None (React Testing Library) |

### Rules
- Test files colocated with source: `foo.ts` → `foo.test.ts`.
- Always mock every external API, such as Daraja and email.
- Never mock: Prisma, Redis (use real instances in integration tests).
- No snapshot tests in the PWA — they break too easily and catch nothing useful.

## Git workflow

### Branches

```mermaid
flowchart LR
  F["feature/… fix/… chore/…"] -->|"squash"| D[dev]
  D -->|"merge commit"| S[staging]
  S -->|"merge commit"| M["main (live)"]
  H["hotfix/…"] -->|"urgent fix, merge commit"| M
  M -.->|"bring the fix back"| D
```

| Branch | What it is for | Starts from | Merges into |
|---|---|---|---|
| `feature/…`, `fix/…`, `chore/…` | One piece of work. Short-lived, deleted after merging | `dev` | `dev` |
| `dev` | Finished work, ready to be tried together | | `staging` |
| `staging` | Trying a release before clients see it, with test payments | | `main` |
| `main` | What clients use. The website and API go live automatically from here, so every merge is a release | | |
| `hotfix/…` | A fix that can't wait for the next release | `main` | `main`, then `main` into `dev` |

Name a branch after the work: `feature/bookings-reschedule`, `fix/payments-duplicate-callback`, `chore/db-reminder-index`. Commit types stay short (`feat`, `fix`), as below.

### Commit format
[Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope): description`, then an optional body and optional footers, each after a blank line.

```
feat(bookings): add reschedule endpoint
feat(web): add booking detail screen
fix(payments): handle duplicate Daraja callback
fix(web): fix SSE reconnect on network restore
chore(db): add index on reminders.scheduled_at
```
Scope = module name (`bookings`, `payments`, `web`, `db`, etc.).

- **Types:** `feat` (new feature) and `fix` (bug fix) are set by the standard. We also use `docs`, `refactor`, `test`, `perf`, `style`, `build` (dependencies, packaging), `ci` and `chore`.
- **Description:** lower case, says what the commit does ("add", not "added"), no full stop.
- **Body:** explain why, when the description doesn't make it obvious.
- **Breaking change:** put `!` before the colon, or add a `BREAKING CHANGE: what breaks` footer.
- **One change per commit.** If it fits two types, make two commits.
- **No AI attribution.** The author is the person whose git identity is configured.

### Rules
- Change `staging` and `main` only through a pull request. GitHub enforces this and a passing CI, for the owner too. The steps are in [RELEASE_GUIDE.md](../docs/RELEASE_GUIDE.md).
- Squash pull requests into `dev`. Everywhere else, use a merge commit: squashing between long-lived branches makes them drift apart and conflict again and again.
- CI must pass (typecheck + lint + tests) before merge. It runs on `dev`, `staging` and `main`, and on pull requests to them.
- No unfinished work on `dev`, `staging` or `main`.

## Adding a new feature — checklist
1. Update the relevant spec doc in `docs/`.
2. Update `prisma/schema.prisma` if schema changes needed → `pnpm prisma migrate dev`.
3. **API:** schema → service → route → job/notification → integration test.
4. **PWA:** API hook → component → route → responsive check (mobile + desktop).
