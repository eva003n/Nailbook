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

To release a new version, or when a check fails on GitHub, use [RELEASE_GUIDE.md](docs/RELEASE_GUIDE.md).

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
| Auth | Sessions in Redis, with a signed cookie | A login can be ended straight away, on every device |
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
| Hosting | Vercel for the website, Render for the API, worker and database |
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
4. **Feature branches** — `feature/`, `fix/` and `chore/` branches start from `dev` and are squashed back into it. Releases go `dev` → `staging` → `main`. See [Branches](.agents/workflow.md#branches) for the rules and the [release guide](docs/RELEASE_GUIDE.md) for the steps.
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
cp apps/web/.env.example apps/web/.env.development
cp apps/packages/core/.env.example apps/packages/core/.env.development
# Fill in all four. The last one is for the migration and seed commands, and needs
# the same PASSWORD_PEPPER as the API.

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
- **Anywhere else**, no sample logins are created. For a new salon, set `OWNER_EMAIL`, `WEB_URL` and, if you like, `OWNER_NAME`, then run the seed as described below. It prints a one-time link, which works for 48 hours. Send it to the owner, who chooses a password that nobody else sees. If it expires, run the seed again for a new one.
- **Everyone else** gets a login from the owner, in Settings > Logins.
- **If the owner forgets their password**, run `pnpm --filter ./apps/packages/core db:owner-link` on the server and send them the new link. Set `OWNER_EMAIL` if there is more than one owner.
- **The link is printed in the log**, so send it soon. It stops working once used.

### Setting up the live database

Do this once for a new, empty database, from your own computer. It is safe to repeat: anything that already exists is skipped.

The folder `apps/packages/core` has three settings files. Git ignores all of them, so they stay on your computer.

| File | What goes in it |
|---|---|
| `.env` | Only `NODE_ENV`. It chooses which file below is used |
| `.env.development` | Your own database |
| `.env.production` | The live database: `DATABASE_URL`, `WEB_URL` and `OWNER_EMAIL`. On Render, use the database's **External** address |

1. In `.env`, set `NODE_ENV` to `production`.
2. In a terminal in that folder, run:

```bash
pnpm exec prisma migrate deploy --config prisma/prisma.config.ts   # creates the tables
pnpm db:seed                                                       # services, hours and the owner's link
```

3. Check that it says "Using production settings". Then open the owner's link and choose a password.
4. **Set `NODE_ENV` in `.env` back to `development`.** Until you do, the commands in this folder use the live database. The ones that can erase data are blocked there.

---

## Connecting SMS, email and M-Pesa

The background worker does all the sending, so **these settings go in the worker**: `apps/worker/.env.development` on your computer, or the host's settings on staging and live. Restart the worker after changing them. `apps/worker/.env.example` lists them all.

| Service | Provider | Settings | If it isn't set up |
|---|---|---|---|
| SMS | [Africa's Talking](https://africastalking.com) | `AT_USERNAME`, `AT_API_KEY`, `AT_SENDER_ID` | The app works, and messages are marked as not sent |
| Email | [Resend](https://resend.com) | `RESEND_API_KEY`, `EMAIL_FROM` | Same |
| Staff alerts | Web push, no account needed | `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Same |
| Payments | [M-Pesa Daraja](https://developer.safaricom.co.ke) | The `DARAJA_` settings below | **The worker won't start**, so nothing is sent |

Never put real keys in a file that git tracks. This repository is public.

### SMS

1. **To test:** create an account, switch to the sandbox and create an API key there. Set `AT_USERNAME` to `sandbox` and leave `AT_SENDER_ID` empty. Messages go to their simulator, a pretend phone in your browser, not to real phones. Open it from the sandbox dashboard, enter the same phone number as the client in your test booking, and keep it open while you test.
2. **To go live:** create a live app and add credit. Set `AT_USERNAME` to that app's username, not your login name or email address, and `AT_API_KEY` to a key created inside the same app.
3. **Apply early for a sender name** (an alphanumeric sender ID), such as `NAILBOOK`. Clients see it instead of a number, but can't reply to it. Reported approval times range from a day to four weeks. Put the approved name in `AT_SENDER_ID`.
4. **A shortcode is different:** it is a short number, such as `20880`, that clients can reply to. `AT_SENDER_ID` accepts one too, but Nailbook doesn't read replies, so a sender name is enough. It has nothing to do with `DARAJA_SHORTCODE`, which is your M-Pesa number.

### Email

1. **To test:** create an API key and set `EMAIL_FROM` to `onboarding@resend.dev`. It [sends only to your own Resend address](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).
2. **To go live:** [add your domain](https://resend.com/docs/add-a-domain) in Resend and copy its records to wherever your domain is managed. Checking them often takes 15 minutes, but can take up to 72 hours.
3. Set `EMAIL_FROM` to an address on that domain, such as `Nailbook <bookings@example.com>`.

### M-Pesa

| Setting | Testing | Live |
|---|---|---|
| `DARAJA_BASE_URL` | `https://sandbox.safaricom.co.ke` | `https://api.safaricom.co.ke` |
| `DARAJA_CONSUMER_KEY`, `DARAJA_CONSUMER_SECRET` | From your sandbox app on the Daraja website | From your live app |
| `DARAJA_SHORTCODE`, `DARAJA_PASSKEY` | The test values shown there | Your paybill number and its passkey |
| `DARAJA_CALLBACK_URL` | Your ngrok address, as below | Your API's address |

- **The callback address is where M-Pesa sends each result.** It must start with `https://`, be reachable from the internet, and end with `/api/v1/webhooks/daraja`.
- **On your computer,** ngrok gives the API a public address. Run `ngrok http 8000`, copy the https address and add the ending above. If the address changes, update the setting.
- **Only a paybill number works today.** A till number needs a small code change first.
- **To go live,** apply on the Daraja website with your paybill number. Then make one small real payment and refund it before opening to clients.

### Staff alerts

Run `pnpm --filter ./apps/worker exec web-push generate-vapid-keys` once for each environment. Give the worker both keys. Set `VAPID_SUBJECT` to a contact for whoever runs the app, such as `mailto:you@example.com`, so Google, Apple or Mozilla can reach you if the alerts cause a problem. Staff never see it. The web app needs the same public key as `VITE_VAPID_PUBLIC_KEY`. Changing the keys later means staff must turn alerts on again.

### Check that it works

1. Make a booking with your own phone number and email address, then approve it. You should get the SMS and the email, or see the SMS in the simulator.
2. Send an M-Pesa prompt from the booking. Its payment should change to paid within a minute or so.
3. If something doesn't arrive, look in the worker's log. It says which message failed and why, or that M-Pesa sign-in failed and why. What to do about each reason is in the [release guide](docs/RELEASE_GUIDE.md#8-m-pesa-prompts-arent-sent).
