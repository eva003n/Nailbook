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

### Branch naming
```
feat/bookings-reschedule
fix/payments-duplicate-callback
chore/db-reminder-index
```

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
- No WIP commits to `main`.
- Squash-merge PRs.
- CI must pass (typecheck + lint + tests) before merge.

## Adding a new feature — checklist
1. Update the relevant spec doc in `docs/`.
2. Update `prisma/schema.prisma` if schema changes needed → `pnpm prisma migrate dev`.
3. **API:** schema → service → route → job/notification → integration test.
4. **PWA:** API hook → component → route → responsive check (mobile + desktop).
