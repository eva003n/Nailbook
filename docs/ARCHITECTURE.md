# Architecture — Nailbook

**Version:** 2.0. Updated 31 December 2026 to match the code. The WhatsApp chat was removed: clients book on the website, and messages go out by SMS and email.

This document shows how the parts fit together. The rules themselves are in [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md), and the stored data is in [DATABASE_DESIGN.md](./DATABASE_DESIGN.md).

---

## C4 Level 1: System Context Diagram

```mermaid
C4Context
    title System Context for Nailbook

    Person(customer, "Client", "Books on the website and pays with M-Pesa.")
    Person(staff, "Salon team", "Owner, receptionists and technicians. They run the day in the staff app.")

    System(nailbook, "Nailbook", "Website booking, salon management, messages and M-Pesa payments.")

    System_Ext(daraja, "M-Pesa Daraja API", "Safaricom's payment service.")
    System_Ext(sms, "Africa's Talking", "Sends SMS to clients.")
    System_Ext(email, "Resend", "Sends email to clients.")
    System_Ext(push, "Browser push services", "Show alerts on staff phones and computers.")

    Rel(customer, nailbook, "Books, pays, reschedules and cancels", "Website")
    Rel(staff, nailbook, "Manage bookings, walk-ins and payments", "Staff app")
    Rel(nailbook, daraja, "Sends payment prompts and checks results", "HTTPS")
    Rel(daraja, nailbook, "Delivers payment results", "HTTPS callback")
    Rel(nailbook, sms, "Confirmations and reminders", "HTTPS")
    Rel(nailbook, email, "Confirmations and receipts", "HTTPS")
    Rel(nailbook, push, "Staff alerts", "Web push")
```

---

## C4 Level 2: Container Diagram

```mermaid
C4Container
    title Container Diagram — Nailbook

    Person(customer, "Client", "Uses the website")
    Person(staff, "Salon team", "Uses the staff app")

    Container(web, "Website and staff app", "React, Vite, installable PWA", "One app: the public website, and the staff app under /admin.")
    Container(api, "API", "Node.js, Express, TypeScript", "Checks logins, applies the booking rules and saves changes. Hands slow work to the worker.")
    Container(worker, "Background worker", "Node.js, BullMQ", "Sends payment prompts and messages, and runs the regular checks.")
    ContainerDb(postgres, "PostgreSQL", "Database", "Bookings, clients, payments, messages and the audit log.")
    ContainerDb(redis, "Redis", "Memory store", "Login sessions, rate limits, job queues and live updates.")

    System_Ext(daraja, "M-Pesa Daraja API")
    System_Ext(sms, "Africa's Talking")
    System_Ext(email, "Resend")
    System_Ext(push, "Browser push services")

    Rel(customer, web, "Books and manages appointments", "HTTPS")
    Rel(staff, web, "Uses", "Browser or installed app")
    Rel(web, api, "Requests, with the login cookie for staff", "HTTPS, JSON")
    Rel(api, web, "Live updates for staff", "Server-Sent Events")
    Rel(api, postgres, "Reads and writes", "Prisma")
    Rel(api, redis, "Sessions, limits, new jobs")
    Rel(worker, redis, "Takes jobs, publishes live updates")
    Rel(worker, postgres, "Reads and writes", "Prisma")
    Rel(worker, daraja, "Sends prompts and asks for results", "HTTPS")
    Rel(daraja, api, "Payment results", "HTTPS callback")
    Rel(worker, sms, "Sends SMS", "HTTPS")
    Rel(worker, email, "Sends email", "HTTPS")
    Rel(worker, push, "Sends alerts", "Web push")
```

**Why a separate worker:** M-Pesa, SMS and email can be slow or down. The API saves the booking and answers straight away, and the worker keeps trying. If the worker is stopped, bookings still work, but no prompts or messages go out until it is back.

**Shared rules:** the API and the worker both use the shared library, `apps/packages/core`. It holds the booking, walk-in, payment and message rules, so both follow the same ones.

---

## C4 Level 3: Component Diagram — API

Only the main parts are shown. Each one is a folder in `apps/api/src/modules/v1`, except the login check and the shared library.

```mermaid
C4Component
    title Component Diagram — API

    Container(web, "Website and staff app")

    Container_Boundary(api, "API") {
        Component(public, "Public", "Module", "What the website uses. No login: a client gives their booking reference and phone number.")
        Component(login, "Login check", "Middleware", "Checks the login session and the person's role.")
        Component(auth, "Auth and team", "Modules", "Login, logout, one-time password links and staff logins.")
        Component(bookings, "Bookings and slots", "Modules", "Free times and the whole life of a booking.")
        Component(walkins, "Walk-ins", "Module", "The waiting list.")
        Component(salon, "Salon set-up", "Modules", "Services, technicians, calendar, hours, settings and clients.")
        Component(payments, "Payments", "Module", "Asks for payment prompts, lists payments and records refunds.")
        Component(webhooks, "Webhooks", "Module", "Receives M-Pesa results and queues them.")
        Component(notifications, "Notifications", "Module", "Saves messages and queues them for sending.")
        Component(events, "Events", "Module", "Live updates for open staff screens.")
        Component(core, "Shared library", "TypeScript", "The booking, walk-in, payment and message rules.")
    }

    ContainerDb(postgres, "PostgreSQL")
    ContainerDb(redis, "Redis")
    System_Ext(daraja, "M-Pesa Daraja API")

    Rel(web, public, "Client requests")
    Rel(web, login, "Staff requests")
    Rel(login, redis, "Reads the session")
    Rel(login, bookings, "Lets signed-in staff through")
    Rel(auth, redis, "Starts and ends sessions")
    Rel(public, bookings, "Books, reschedules, cancels")
    Rel(public, payments, "Pays")
    Rel(bookings, core, "Applies the rules")
    Rel(walkins, core, "Applies the rules")
    Rel(core, postgres, "Saves")
    Rel(salon, postgres, "Saves")
    Rel(bookings, notifications, "Tells people")
    Rel(notifications, redis, "Queues messages")
    Rel(payments, redis, "Queues prompts")
    Rel(daraja, webhooks, "Payment results")
    Rel(webhooks, redis, "Queues results")
    Rel(redis, events, "Passes on changes")
    Rel(events, web, "Live updates")
```

---

## Logging in and staying logged in

Staff log in with a **session**, not a token. The session is kept in Redis, and the browser holds only a signed cookie that scripts can't read. This lets the salon end a login at once, on every device, which a token would not.

```mermaid
sequenceDiagram
    actor Staff
    participant App as Staff app
    participant API
    participant Redis
    participant DB as PostgreSQL

    Staff->>App: Email and password
    App->>API: Log in
    API->>Redis: Is this login locked?
    API->>DB: Find the person and check the password
    API->>Redis: Save a new session
    API-->>App: Who they are, and the session cookie

    Note over App,API: The browser sends the cookie with every request

    App->>API: Any staff request
    API->>Redis: Read the session, and check it wasn't ended
    alt Session is good
        API-->>App: The answer
    else No session, or it was ended
        API-->>App: Not logged in
        App->>Staff: Shows the login page
    end
```

- **A login ends after 30 minutes without the app open,** and 12 hours after logging in at the latest. An open staff screen renews it every 30 seconds, so nobody is logged out in the middle of their work.
- **Five wrong passwords** lock that login for 30 minutes.
- **Changing a password** ends that person's other sessions. **Turning a login off** ends all of them. Their live updates stop too.
- **Requests that change something** are refused if they come from a website that isn't on the allowed list.
- **Clients have no login.** They see a booking with its reference and their phone number.

---

## Sequence Diagram: A client books on the website

This shows a booking that needs a deposit. Without one, the booking is saved, the salon is alerted straight away, and no prompt is sent.

```mermaid
sequenceDiagram
    actor Client
    participant Web as Website
    participant API
    participant DB as PostgreSQL
    participant Queue as Job queue (Redis)
    participant Worker

    Client->>Web: Chooses services, technician and day
    Web->>API: Ask for free times
    API->>DB: Read hours, bookings and time off
    API-->>Web: Free times
    Client->>Web: Gives name and phone, accepts the rules
    Web->>API: Create the booking
    API->>DB: Save it as waiting for approval, and hold the time
    alt Someone else just took the time
        DB-->>API: Refused
        API-->>Web: That time is taken, pick another
    else The time is free
        API->>Queue: Send a deposit prompt
        API-->>Web: Booking reference, and pay-by time
        Queue->>Worker: Send the prompt
        Note over Client,Worker: Paying is shown in the payment diagram below
    end
    Web->>API: Keeps checking the booking until it is paid
```

- **Double booking is stopped by the database itself,** not only by the app. Two people pressing Book at the same moment can't both get the time.
- **If the deposit isn't paid in time,** the worker first asks M-Pesa whether it was, then cancels the booking and frees the time.

---

## Sequence Diagram: Staff approve a booking

```mermaid
sequenceDiagram
    actor Staff as Owner or receptionist
    participant App as Staff app
    participant API
    participant DB as PostgreSQL
    participant Queue as Job queue (Redis)
    participant Worker
    actor Client

    App->>API: Opens the live updates connection
    API-->>App: A booking has changed
    App->>API: Loads the bookings again
    Staff->>App: Opens the booking and approves it
    App->>API: Approve
    API->>API: Check the session and the role
    API->>DB: Mark as approved, with history and audit log
    API->>Queue: Confirmation messages now
    API->>Queue: Reminders for 24 hours and 1 hour before
    API-->>App: Updated booking
    API-->>App: Live update to every open staff screen
    Queue->>Worker: Send the messages
    Worker->>Client: SMS, and email if we have an address
```

- **The owner can switch on automatic approval.** Then a paid deposit approves the booking without this step.
- **A live update only says that something changed.** The app then loads the new details from the API.
- **Before sending a reminder,** the worker checks that the booking is still confirmed for the same time. Reminders that would arrive before 07:00 aren't sent.

---

## Sequence Diagram: An M-Pesa payment

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API
    participant Queue as Job queue (Redis)
    participant Worker
    participant Daraja as M-Pesa Daraja
    participant DB as PostgreSQL

    API->>Queue: Send a prompt
    Queue->>Worker: Take the job
    Worker->>Daraja: Send the prompt
    alt Daraja accepts it
        Daraja-->>Worker: Checkout number
        Worker->>DB: Save the attempt
        Worker->>Queue: Check again in 90 seconds
        Daraja->>Client: Prompt on the phone
    else Daraja refuses or is down
        Worker->>Queue: Try again, up to 3 tries in all
        Worker->>DB: After the last try, mark as failed
    end

    Client->>Daraja: Enters their PIN
    Daraja->>API: Result
    API-->>Daraja: Received
    API->>Queue: Save the result
    Queue->>Worker: Take the job

    alt The result says paid
        Worker->>Daraja: Is this true?
        Daraja-->>Worker: Yes
        Worker->>DB: Record the payment and keep the time
        Worker->>Client: SMS and email
    else Not paid
        Worker->>DB: Record why
        Note over Client: The website offers to try again
    end
```

- **Anyone could send a fake result,** because Daraja doesn't sign them. So "paid" is believed only after asking Daraja directly.
- **If no result arrives,** the worker asks Daraja after 90 seconds, then every 10 minutes. After two hours the owner is asked to check their M-Pesa statement.
- **The same result can arrive twice** and is recorded once.
- **Money received is never marked as failed.** If something doesn't match, such as the amount, the payment waits for the owner to decide.

---

## Regular jobs

The worker runs these by itself.

| How often | What it does |
|---|---|
| Every minute | Frees times whose deposit wasn't paid, alerts staff about paid bookings nobody has approved, and keeps the walk-in list right |
| Every 10 minutes | Asks M-Pesa about prompts that never got an answer |

---

## What is kept in Redis

Every name starts with the app's name, so two apps can share one Redis. **The API and the worker must have the same `APP_NAME`,** or the worker never sees the API's jobs.

| Name | What it holds |
|---|---|
| `<APP_NAME>:api:session:…` | Login sessions |
| `<APP_NAME>:api:ratelimit:…` | How often an address has made a request |
| `<APP_NAME>:api:auth:…` | Wrong passwords, locked logins and ended sessions |
| `<APP_NAME>:bull:<queue>` | The two job queues, `payments` and `notifications` |

Live updates pass through a Redis channel called `events`. They aren't stored. The rules for adding a new name are in [backend.md](../.agents/backend.md#redis-key-naming).
