# Backend Rules

## Hard rules

- **Schema first.** Update `prisma/schema.prisma` before writing any service logic. Run `pnpm prisma migrate dev`.
- **Schema layout.** `schema.prisma` is grouped by topic: people, clients, services, technicians, bookings, payments, notifications, audit. Each enum sits above the models that use it. Put new ones in their group, so everything about a topic can be read in one place.
- **Commit every migration** with the schema change it belongs to, and never edit one that has run. CI and deployment build the database from them, and the rule that prevents double bookings exists only there.
- **After a schema change,** run `prisma:generate` and rebuild core. The API and worker read the built version, so until then they still see the old schema.
- **No hard deletes.** Set `deletedAt = now()`. Global Prisma middleware filters soft-deleted rows automatically — never add `deletedAt: null` to individual queries.
- **Audit every state change.** Write to `audit_logs` inside the same DB transaction as the mutation. Example:

```typescript
await prisma.$transaction([
  prisma.booking.update({ where: { id }, data: { status: "APPROVED" } }),
  prisma.auditLog.create({
    data: {
      entity: "Booking",
      entityId: id,
      action: "STATUS_CHANGE",
      fromStatus: "PENDING",
      toStatus: "APPROVED",
      actorId,
      actorType: "USER",
    },
  }),
]);
```

- **Queue all external calls.** STK Push, email — enqueue via BullMQ. Never call external APIs inline in a request handler.
- **UTC in DB, EAT in UI.** Store all datetimes as UTC. Use `date-fns-tz` with `Africa/Nairobi` for slot generation. The PWA handles EAT display.
- **Validate env at startup.** Each app's `config.ts` checks its settings with Zod. The process won't start if a required one is missing, blank or clearly wrong. Keep `config.ts` and `.env.example` the same, and remove a setting nothing uses.
- **Idempotent callbacks.** Webhook handlers check for duplicate processing before acting (see [domain.md](./domain.md) for specifics).

## Redis key naming

Format: `<APP_NAME>:<process>:<store>:<key>` — e.g. `Nailbook:api:session:<sid>`, `Nailbook:api:ratelimit:<limiter>:<ip>`.

- `<APP_NAME>:<process>:` (api | worker) is applied **once**, by the ioredis `keyPrefix` set in each process's `lib/redis.ts` (with a trailing colon). Never repeat it when building keys or setting a store's `prefix` — use only `<store>:` (e.g. `session:`, `ratelimit:<name>:`).
- **BullMQ is the exception:** it rejects ioredis `keyPrefix`. Queues and workers use the unprefixed `queueRedis` / `bullConnection` and namespace through BullMQ's `prefix` option: `<APP_NAME>:bull:<queueName>`. Producer (`createQueues`) and consumer (`createWorker({ prefix })`) must use the identical prefix, otherwise jobs are never consumed.

## Error handling

Throw typed `AppError` subclasses — never generic `Error`:

```typescript
next(new BookingConflictError()); // 409
next(new PaymentFailedError(code)); // 402
next( new NotFoundError("Booking")); // 404
```

Global error handler maps to: `{ error: { code, message, details } }`.  
Never expose stack traces or internal messages in production responses.

## Auth

| Role | Permissions |
|---|---|
| `OWNER` | Everything |
| `RECEPTIONIST` | Every client and booking, approvals, cash and failed messages. No income, refunds, prices, logins or settings |
| `STAFF` | A technician: the shared schedule, and their own clients and bookings |

The full table and the reasons are in `docs/PRODUCT_REQUIREMENTS.md`, section 3.

- Enforce with `requireRole("OWNER", …)`. For client details use `seesAllClients` and `forViewer`, not a role check of your own.
- Every admin page needs `authenticate` and a role, the BullMQ board included: its jobs hold phone numbers.
- Sessions live in Redis. `endSessions(userId)` logs someone out everywhere. Call it whenever a password changes or a login is turned off.
- One-time links: store `hashLoginToken(token)` only, return the token once with `Cache-Control: no-store`, and keep it after the `#` in links so it never reaches a log.
- `STAFF` in history, audit and notification records means anyone who isn't the owner. The record's user id says who.
- Webhook endpoints skip the login check — so never trust what they send. Daraja results aren't signed: the worker asks Daraja before believing "paid".

## Convention: Routes → Controllers → Services

***NB:*** **Routes wire, middleware guards, controllers orchestrate, services execute.**

| Layer | Responsibility | Contains |
| --- | --- | --- |
| **Routes** (`*.routes.ts`) | controller reference ONLY (controller already wrapped with asyncHandler)` |
| **Controllers** (`*.controller.ts`) | Parse validated request, call services, send response | Read `req.validated`, call service, use response helpers |
| **Services** (`*.service.ts`) | All business logic and DB operations | Prisma queries, validation rules, transaction handling |

Never put business logic in routes.
Never access the database from routes.
Never send `res.json()` from services — return data to controllers.
Keep controllers small and stateless.

## Middleware ordering

Apply middleware in this order for each route:

```
authenticate → requireRole → idempotencyMiddleware → validate(schema) → asyncHandler(controller)
```

- `authenticate` always comes first after the HTTP method.
- `requireRole` comes after authentication.
- `idempotencyMiddleware` goes between auth and validation for state-changing POST/PUT/PATCH/DELETE routes.
- `validate(schema)` runs **after** auth and **before** the controller handler.
- `asyncHandler` is always the final wrapper on the the controller.

## Controller convention

- **Keep routes thin:** move request handling into `*.controller.ts` files and keep `*.routes.ts` for wiring only.
- **Controller signature:** Controllers are exported functions wrapped with asyncHandler, not raw async functions.
- *****
```typescript
// ✅ Correct
export const getBooking = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    ...
  }
);

// ❌ Wrong — never wrap with asyncHandler inside controller
export async function getBooking(req: Request, res: Response) {
  const booking = await bookingsService.getById(req.params.id as string);
  success(res, booking);
}
```

- **Consistency:** follow this pattern for all modules (auth, bookings, customers, services, payments, webhooks, etc.).

## Validation

- **Always use the `validate()` middleware** from `shared/middleware/validate.middleware.ts` for request validation. It validates `body`, `params`, and `query` in a single pass and sets `req.validated`.
- **Never use inline `safeParse` in controllers.** The `validate()` middleware eliminates duplicated boilerplate.
### Zod schema rules
- `lib/schemas` = shared DTOs (frontend + backend)
- `${module}*.schema.ts` = backend validation only
- frontend never touches backend schemas
- controllers use domain schemas only
- schemas are never defined inside routes

```typescript
// In *.routes.ts
import { createBookingSchema } from "./bookings.controller.js";
router.post("/", authenticate, validate(createBookingSchema), bookingsController.createBooking);
```

- **Controller reads `req.validated`:**

```typescript
export const createBooking = asyncHandler(async(req: Request, res: Response, next: NextFunction) =>{
  const input = req.validated!.body as CreateBookingInput;
  const booking = await bookingsService.create(input);
  created(res, booking);
})
```

## Service convention

Services are plain object literals — not classes:

```typescript
export const bookingsService = {
  async create(input: CreateBookingInput) { ... },
  async list(filters: ListFilters) { ... },
};
```

- Accept a strongly typed input interface, never raw `Request` objects.
- Return typed data to the controller — never send HTTP responses.
- Validate business rules (status transitions, slot availability, etc.) and throw typed `AppError` subclasses on violation.
- Use `include: { ... }` with `select` to avoid over-fetching. Always include related entities with `select` for ID + name only:

```typescript
include: {
  customer: { select: { id: true, name: true, phone: true } },
  service: { select: { id: true, name: true } },
}
```

## Pagination

Use `parsePagination` from `shared/utils/pagination.ts` and the `paginated` response helper from `shared/utils/response.ts`:

```typescript
import { parsePagination } from "../../shared/utils/pagination.js";
import { paginated } from "../../shared/utils/response.js";

export const listBookings = asyncHandler(async(req: Request, res: Response, next: NextFunction) =>{
  const { page, limit, sort } = parsePagination(req.query as Record<string, unknown>, {
    sort: "appointmentAt:asc",
  });
  const result = await bookingsService.list({ page, limit, sort });
  paginated(res, result.items, result.total, result.page, result.limit);
})
```

## Response helpers

Always use the standard response helpers from `shared/utils/response.ts`:

| Helper | Use case | HTTP Status |
| --- | --- | --- |
| `success(res, data)` | Single resource or list | 200 |
| `created(res, data)` | Resource created | 201 |
| `noContent(res)` | Successful deletion, no body | 204 |
| `paginated(res, data, total, page, limit)` | Paginated list | 200 |

Never call `res.status().json()` directly in controllers — always go through these helpers.
## Logging (Pino)
Use the shared logger (`shared/lib`), structured with an `event` name. Never log client details or payment secrets. The rule is in [AGENTS.md](./AGENTS.md#client-privacy-in-logs).

When an outside service fails, log why in safe words: no answer, refused with a status, or could not connect. Don't replace the cause with a general message, and don't log the service's reply.

## Adding an endpoint

1. Check it matches a requirement in `PRODUCT_REQUIREMENTS.md`.
2. Define Zod validation schema(s) in the controller file.
3. Implement: route → controller service → Prisma → audit log.
4. Add integration test against `wannysnails_test` DB.