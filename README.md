# Nailbook — Nail Salon Booking and Management

## Nailbook in one minute

Nailbook runs a nail salon in Kenya. It has two faces, served by one web app:

| Who | What they use | What they do |
|---|---|---|
| **Clients** | The public website | Pick services, a technician and a time, then pay a deposit by M-Pesa |
| **Owner and technicians** | An installable web app (PWA) | See the day's schedule, approve bookings, take payment, manage the salon |

Clients get confirmations, changes and reminders by SMS, plus email if they give an address. Staff get push notifications.

**The promise the whole system is built on: a technician is never booked twice for the same time.**

---

## Reading Order

New to the project? Read these in order.

| Step | Read | You will learn |
|---|---|---|
| 1 | This page | The words, the rules and how to run it |
| 2 | [PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | Who we build for, what we build and in what order |
| 3 | [UI_UX_SPECIFICATION.md](docs/UI_UX_SPECIFICATION.md) | How the website and app look and behave |
| 4 | [DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | What we store, and how double booking is prevented |
| 5 | [RESEARCH.md](docs/RESEARCH.md) | The evidence behind the decisions. Read it when you need to know why |
| 6 | [PROPOSALS.md](docs/PROPOSALS.md) | Ideas waiting for a decision, and the interview questions. Approved ideas move to the product requirements |

Steps 2 to 4 hold decisions, not code. The research is background: the decisions win if they differ.

---

## Words we use

| Word | Meaning |
|---|---|
| **Client** | A person who gets their nails done. The code says "customer" |
| **Technician** | A salon employee who does nails. Some older code says "stylist" |
| **Service** | Something a client can book, with a price and a duration |
| **Add-on** | An extra attached to a service, such as nail art. It adds price and time |
| **Booking** | One client's visit. It can include several services |
| **Calendar entry** | A block of one technician's time: a booking, a walk-in, a break or time off |
| **Buffer** | Short clean-up time after a service, also blocked in the calendar |
| **Hold** | A slot kept for a client while they pay the deposit |
| **Reschedule** | Change a booking to another day or time. We say this, not "move", because it is clearer to clients and staff. Giving a visit to another technician is "change technician" |
| **Walk-in** | A client who arrives without a booking |
| **Sale** | One bill. It can have several payments |
| **STK Push** | The M-Pesa prompt that appears on the client's phone |
| **Daraja** | Safaricom's M-Pesa API |
| **eTIMS** | The Kenya Revenue Authority's electronic invoice system |
| **PWA** | A web app that can be installed from the browser, with no app store |

---

## Rules that must never break

1. **The database decides whether a slot is free.** Screens and checks help, but only the database has the final say.
2. **No bookings are created offline.**
3. **A payment is never thrown away.** If it can't be matched, a person reviews it.
4. **Money already recorded is never edited.** Corrections are new entries.
5. **Times are stored in UTC and shown in Nairobi time.** This includes opening hours.
6. **Every change to a booking or payment records who did it and when.**
7. **Client data is private.** Phone numbers and health notes never go into logs.

---

## What exists today

Release 1, safe bookings. Last checked by running it on 26 December 2026.

| Area | State |
|---|---|
| Website booking, with a choice of technician | Built |
| Clients can find, reschedule, cancel and pay for their booking | Built |
| Technicians, their services, hours and time off | Built |
| Calendar, with two technicians working at once | Built |
| Database protection against double booking | Built |
| Staff app: today, bookings, clients, payments, settings, notifications | Built |
| M-Pesa prompt for the full price, or a deposit first | Built. Deposits are switched off until the owner turns them on. Tested against a stand-in, not yet with Safaricom |
| SMS to clients, with email copies | Built. They need provider accounts before anything is sent |
| Booking rules, changes to one day, time-off requests, sick-day cover, running-late SMS, refunds due | Built |
| Walk-ins, checkout, stock, commission, reports, eTIMS | **Not built** |

The [page guide](docs/UI_UX_SPECIFICATION.md#10-page-guide) lists every page, who can open it, and whether it is built.

---

## Your first day

- [ ] Read the documents above in order
- [ ] Run the project using the quick start below
- [ ] Book an appointment on the website as a client
- [ ] Log in to the staff app, approve the booking and reschedule it
- [ ] Install the staff app on your phone
- [ ] Find the matching folder for each part listed under System Overview

---

## Goals and Features

Targets, features and the release each one belongs to are in [PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md).

---

## System Overview

| Part | Job | Folder |
|---|---|---|
| **Web app** | The client website and the staff PWA | `apps/web` |
| **API** | Receives every request, applies the rules, saves data | `apps/api` |
| **Worker** | Slow or scheduled work: payments and messages | `apps/worker` |
| **Core library** | Booking rules and the database schema | `apps/packages/core` |
| **PostgreSQL** | The permanent record, and the judge of whether a slot is free | — |
| **Redis** | Job queue, sessions and rate limits | — |

- Browsers talk only to the API.
- Calls to M-Pesa, SMS and email always go through the queue, so a slow outside service never blocks a booking.
- If the database is down, bookings are refused. A refused booking is better than a double one.

---

## Technology Stack

### Backend
| Layer | Technology | Reason |
|---|---|---|
| Runtime | Node.js 22 LTS | Async I/O, large ecosystem |
| Framework | Express.js | Lightweight, well-understood |
| Language | TypeScript | Type safety, better DX |
| ORM | Prisma | Type-safe DB access, migrations |
| Database | PostgreSQL 16 | ACID, relational integrity |
| Cache / Sessions | Redis 7 | Fast, pub/sub, session TTL |
| Queue | BullMQ | Reliable job processing on Redis |
| Auth | JWT + refresh tokens | Stateless, works across devices |
| Logging | Pino + pino-http | Structured JSON logs |

### Frontend (PWA)
| Layer | Technology | Reason |
|---|---|---|
| Framework | React 18 | Component model, large ecosystem |
| Build tool | Vite | Fast dev server, optimised builds |
| PWA | vite-plugin-pwa (Workbox) | Service worker, manifest, offline cache |
| Routing | React Router v6 | URL-based navigation and modals |
| Icons | Lucide React | Consistent, tree-shakeable icon set |
| HTTP client | Axios + Tanstack query  | REST API calls |
| Real-time | EventSource (SSE) | Live booking and payment updates |

### External Services
| Service | Provider |
|---|---|
| Payments | Safaricom M-Pesa Daraja API |
| SMS | Licensed Kenyan provider, to be chosen. Africa's Talking is the first candidate |
| Email | Resend |

### Infrastructure
| Component | Technology |
|---|---|
| Hosting | Railway / Render |
| Container | Docker |
| CI/CD | GitHub Actions |
| Monitoring | Better Stack (Logtail + Uptime) |
| Error Tracking | Sentry |

---

## Repository Structure

```
wanny-s-nails/
├── apps/
│   ├── api/                        # Express REST API + SSE
│   │   ├── src/
│   │   │   ├── modules/            # Feature modules
│   │   │   │   ├── auth/  bookings/  business-hours/  customers/
│   │   │   │   ├── dashboard/  events/  health/  notifications/
│   │   │   │   ├── payments/  push-subscriptions/  services/
│   │   │   │   └── slots/  webhooks/
│   │   │   ├── shared/             # lib/ (config, queues, redis, prisma),
│   │   │   │                       # middleware/, types/, utils/
│   │   │   └── app.ts
│   │   ├── test/                   # Integration test helpers + setup
│   │   └── (vitest.config.ts, eslint.config.js, tsconfig.*)
│   ├── packages/                   # Container for shared TypeScript library packages
│   │   └── core/                   # @nailbook/core
│   │       ├── prisma/             # Prisma schema + migrations + seed
│   │       └── src/
│   │           ├── booking/        # application/, domain/, infrastructure/, ports/
│   │           ├── notification/   # NotificationService + templates/
│   │           ├── services/       # recommendation, slots
│   │           ├── lib/            # queues/, workers/ (base + DLQ)
│   │           ├── generated/      # Generated Prisma client
│   │           └── utils/  types/
│   ├── web/                        # React PWA
│   │   ├── src/
│   │   │   ├── pages/              # dashboard, bookings, customers, payments,
│   │   │   │                       # settings, notifications, Login
│   │   │   ├── components/         # layout/, ui/, NotificationBell, PushOptIn
│   │   │   ├── hooks/  lib/sse/  store/  types/
│   │   ├── tests/                  # e2e/, integration/, unit/
│   │   └── public/                 # icons/, images/, offline.html
│   └── worker/                     # ONE background process running the BullMQ workers
│       └── src/
│           ├── index.ts            # entry point + single graceful shutdown
│           ├── lib/                # shared config, logger, redis, prisma, queues
│           ├── payment/            # STK push / callback / payment verification
│           └── notification/       # email and push senders
├── docs/                           # All specification + reference docs
├── assets/                         # Shared assets
├── .github/workflows/              # CI/CD + Playwright pipelines
├── vitest.workspace.ts             # Vitest workspace across apps, packages/core, worker
├── pnpm-workspace.yaml
├── docker-compose.yml              # + docker-compose.dev.yml
├── ecosystem.config.js             # PM2
└── README.md
```

---

## How to keep these documents useful

- The product, design and database documents hold **decisions, not code**. Exact fields, types and values live in the code.
- Write what was decided and why, in plain words.
- Change the document in the same pull request as the decision.
- Mark each item as **Decided**, or as **Default** when the owner still has to confirm it.

---

## Development Workflow

1. **Documentation first** — All features are specified in docs before any code is written.
2. **Schema first** — Database schema is finalised before writing service logic.
3. **API contract first** — API shapes are agreed before frontend work begins.
4. **Feature branches** — `feature/`, `fix/` and `chore/` branches start from `dev` and are squashed back into it. Releases go `dev` → `staging` → `main`. See [Branches](.agents/workflow.md#branches).
5. **CI gates** — Tests, linting, and type-check must pass before merge.
6. **Staging before production** — Every release is deployed to staging and smoke-tested first.

---

## Local Development Quick Start

```bash
# Prerequisites: Node.js 22.21.1 (see .nvmrc), Docker Desktop, pnpm

git clone https://github.com/eva003n/Nailbook.git
cd Nailbook
pnpm install

# Environment files
cp apps/api/.env.example apps/api/.env
cp apps/worker/.env.example apps/worker/.env.development
# Fill in both. Also create apps/packages/core/.env, which the migration and
# seed commands read. It needs NODE_ENV=development, DATABASE_URL, and the same
# PASSWORD_PEPPER as the API.

# Start PostgreSQL and Redis
docker compose -f docker-compose.dev.yml up -d postgres redis

# Prepare the database and build the shared library
pnpm --filter ./apps/packages/core prisma:generate
pnpm --filter ./apps/packages/core db:migrate
pnpm --filter ./apps/packages/core db:seed
pnpm --filter ./apps/packages/core build

# Run each in its own terminal
pnpm dev:api                        # API on http://localhost:8000
pnpm dev:web                        # Website and staff PWA on http://localhost:5173
pnpm --filter ./apps/worker dev     # Background worker
```

### Logins

- **On your computer**, the seed creates sample logins, listed in `apps/packages/core/prisma/seed.ts`. It does this only when `NODE_ENV` is `development` and the database is local.
- **Anywhere else**, no sample logins are created. For a new salon, set `OWNER_EMAIL`, `WEB_URL` and, if you like, `OWNER_NAME`, then run the seed. It prints a one-time link, which works for 48 hours. Send it to the owner, who chooses a password that nobody else sees. If it expires, run the seed again for a new one.
- **Everyone else** gets a login from the owner, in Settings > Logins.
- **If the owner forgets their password**, run `pnpm --filter ./apps/packages/core db:owner-link` on the server and send them the new link. Set `OWNER_EMAIL` if there is more than one owner.
- **The link is printed in the log**, so send it soon. It stops working once used.

For M-Pesa local testing, use ngrok to expose the webhook endpoint:

```bash
ngrok http 8000
# Copy the https URL
# Set DARAJA_CALLBACK_URL in apps/api/.env and apps/worker/.env.development
```
