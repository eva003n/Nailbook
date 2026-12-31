# Product Requirements — Nailbook

**Version:** 2.0
**Status:** Reviewing
**Last updated:** December 2026
**New here?** Read the [main README](../README.md) first.

What we have **agreed** to build. The evidence is in [RESEARCH.md](./RESEARCH.md), and ideas still waiting for a decision are in [PROPOSALS.md](./PROPOSALS.md).

**Find what you need**

| Question | Section |
|---|---|
| What is Nailbook, and what problem does it solve? | [1. What we are building](#1-what-we-are-building) |
| How will we know it works? | [2. Goals](#2-goals) |
| Who uses it, and who can do what? | [3. Who it is for](#3-who-it-is-for) |
| How are double bookings stopped? | [4. No double bookings](#4-no-double-bookings) |
| What does each person want to do? | [5. User stories](#5-user-stories) |
| What exactly must be built? | [6. Functional requirements](#6-functional-requirements) |
| What are the salon's rules for clients? | [7. Salon policies](#7-salon-policies) |
| What about speed, access and the law? | [8. Quality requirements](#8-quality-requirements) |
| What comes when? | [9. Releases](#9-releases) |
| What are we not building? | [10. Out of scope](#10-out-of-scope) |
| What must the owner still answer? | [11. Questions for the owner](#11-questions-for-the-owner) |
| Where did an approved proposal go? | [12. Approved proposals](#12-approved-proposals) |

---

## 1. What we are building

Nailbook is a web app for one owner-led nail salon in Kenya. Clients book on the salon's website and pay a deposit by M-Pesa. The owner and technicians run the salon from an installable web app (PWA) on any phone or computer.

**Vision:** a client can book in under 3 minutes without calling, and the owner can see the whole business from their phone.

### The problem

| Today | Result |
|---|---|
| Appointments live in personal messages/threads | Two clients are sometimes promised the same time |
| Reminders are sent by hand | Clients forget, and slots are wasted |
| Payments are checked by hand in M-Pesa | Slow checkout and no clear view of income |
| No shared schedule | Technicians keep asking who is coming |
| Messages go unanswered when the salon is busy | Clients lose interest and book elsewhere |

### Main product decisions

| Decision | Why |
|---|---|
| It is a web app, installable as a PWA | Works on iPhone, Android and laptops with no app store or yearly fee |
| Clients are told by SMS, with email as an extra | Every client gives a phone number, and SMS works on any phone without data |
| Clients never install anything | They won't download an app to book nails |
| Booking happens on the website | A web page shows prices, times and totals more clearly than a phone call |
| **No double bookings, enforced by the database** | It is the main reason clients lose trust |
| Each technician has their own calendar | Several clients can be served at once |
| A deposit is taken at booking | It gives the client a reason to turn up |
| One salon, with salaried technicians | It matches the business. Booth rental works differently. Technicians earn a salary plus commission, [to check in interviews](./PROPOSALS.md#pr-13-pay-agreement-and-earnings) |

---

## 2. Goals

| # | Goal | Target |
|---|---|---|
| G1 | Fewer no-shows | Below 15%, from about 30%. First milestone: down 25% within 3 months |
| G2 | More completed bookings | At least 85% of clients who start booking finish |
| G3 | Payment at booking | At least 90% pay the required deposit |
| G4 | One place for scheduling | All bookings in Nailbook within 60 days |
| G5 | Returning clients | At least 60% book again within 90 days |
| G6 | **Double bookings** | **Zero** |

The 30% no-show figure is an estimate. Measure the real rate before launch, or G1 can't be judged.

---

## 3. Who it is for

| | Grace, owner | Aisha, technician | Wanjiku, client |
|---|---|---|---|
| **About** | 34, runs a 3-chair salon in Westlands and also works reception | 22, technician | 28, marketing executive, visits every 2–3 weeks |
| **Device** | iPhone; plans to add a laptop | Android | Her phone |
| **Wants** | To see everyone's schedule, handle walk-ins, track income, stock and the day's cash | To know her day in advance, see if a client has paid, and trust her commission and tips | To book at any time, choose her technician and pay by M-Pesa |
| **Frustrated by** | No-shows and constantly checking messages | Two clients claiming the same slot | Arriving to find her slot given away |
| **Happy when** | The morning view answers everything without asking anyone | She opens the app and knows her day | She has a confirmed booking within 3 minutes |

A system administrator also looks after hosting and integrations.

### Who can do what

| Action | Owner | Receptionist | Technician |
|---|---|---|---|
| See all schedules | Yes | Yes | Yes |
| Create bookings | Yes | Yes | Yes, for any technician |
| Reschedule or cancel bookings | Yes | Yes | Their own only |
| Approve bookings | Yes | Yes | No |
| Send an M-Pesa prompt | Yes | Yes | Their own bookings only |
| Record cash | Yes | Yes | No |
| Settle a payment in review, or refund | Yes | No | No |
| See whether a client has paid | Yes | Yes | Yes |
| See salon income and what a client has spent | Yes | No | No |
| See commission and tips | Everyone's | No | Their own only |
| Prices, staff, logins, stock and settings | Yes | No | No |
| See clients' contact details | Yes | Yes | Their own clients only |
| Add or edit a client | Yes | Yes | Only while booking |
| Delete a client | Yes | No | No |
| See and resend messages that failed | Yes | Yes | No |

### Logins

A **login** is an account. A **technician** is someone who can be booked. They are kept apart because:

- **A technician may not need a login.** The owner can run the calendar of someone without a smartphone.
- **A login may not belong to a technician**, such as a receptionist, or an owner who doesn't do nails.
- **History stays** when someone leaves: their login is turned off, and their past bookings remain.

**How people get in**

1. Setting up the salon prints a one-time link for the owner, who chooses a password. Whoever installs Nailbook never knows it.
2. The owner adds everyone else in Settings, as a technician or a receptionist, and sends each one a one-time link.
3. Each person chooses their own password. The owner never sees it.

| ID | Requirement | Why |
|---|---|---|
| FR-LG-01 | Only the owner adds, changes or turns off logins. Nobody can create another owner, or change an owner's login, from the app | Someone who gets into the owner's account could change where money goes |
| FR-LG-02 | A link works once, for 48 hours. A new one replaces the last | A link found later in a chat must be useless |
| FR-LG-03 | Only a scrambled copy of a link is stored, and it never appears in logs | A leaked backup must not let anyone in |
| FR-LG-04 | Turning off a login logs the person out at once, on every device, and stops their alerts | Someone who leaves must not keep clients' phone numbers on screen |
| FR-LG-05 | A new password logs out every other device | If a password was stolen, changing it must end the thief's access |
| FR-LG-06 | New passwords have at least 12 characters | Length protects more than symbols, and is easier to remember |
| FR-LG-07 | A forgotten password needs a new link from the owner. The owner's own needs access to the server | There is no public reset to attack |
| FR-LG-08 | Adding a login, new links, changed emails and passwords, and turning a login on or off are recorded with who did it, never with the link or password | The owner can see what happened |

**The receptionist** works with every client and booking, so they see full names and phone numbers. They can take cash, because clients pay at the desk, and each record keeps their name. They don't see totals. A payment in review stays with the owner, because it has to be compared with the M-Pesa statement.

### Why technicians see each other's schedules

- **They book for the whole salon.** When a client calls or walks in, they need to see who is free.
- **They cover for each other** when someone is sick or running late.
- **It answers "who is coming?"** without asking the owner.
- **They are one salaried team.** If technicians rented their chairs and ran their own business, schedules should be private.

My day still opens first and shows only their own appointments.

**The risks:** a technician who leaves could take clients' phone numbers with them, and staff should see only the personal details their work needs. Hiding the calendar wouldn't fix this, because phone numbers also show in bookings and the client list.

**So technicians share the times, but not the contact details.** The API enforces this, not only the screens.

| Technician can | Own bookings | A colleague's bookings |
|---|---|---|
| See the time, service and technician | Yes | Yes |
| See the client's name | Yes | First name only |
| See the client's phone, email and notes | Yes | No |
| Reschedule, cancel, complete, mark as a no-show, or send an M-Pesa prompt | Yes | No, the owner or receptionist does it |

- **Booking for anyone:** technicians can book any client with any technician. They find an existing client by full phone number and see only the first name.
- **Sick cover:** the owner or receptionist moves the booking to the colleague who is covering, who then sees the client's details. This keeps a record of who took over.
- **Giving a booking away:** once a technician moves a booking to a colleague, they no longer see that client's details in it.

---

## 4. No double bookings

This is the most important requirement in the product.

| ID | Requirement |
|---|---|
| FR-DB-01 | A technician can never have two overlapping calendar entries, even if two people press "book" at the same moment |
| FR-DB-02 | The rule covers website bookings, staff bookings, walk-ins, breaks and time off |
| FR-DB-03 | Clean-up time after a service counts as busy time |
| FR-DB-04 | Two different technicians can be booked at the same time |
| FR-DB-05 | A slot is held while the client pays. If they don't pay in time, it is released |
| FR-DB-06 | Rescheduling a booking keeps the old slot until the new one is secured |
| FR-DB-07 | Cancelling or rejecting a booking frees its slot at once |
| FR-DB-08 | If a slot has just been taken, the client keeps their other choices and sees the nearest free times |
| FR-DB-09 | Bookings can't be made or rescheduled without a connection |

**How we prove it:** many simultaneous requests for one slot must produce exactly one booking. This test must pass before every release.

[DATABASE_DESIGN.md](./DATABASE_DESIGN.md#5-how-double-booking-is-prevented) explains how it works.

---

## 5. User stories

### Clients

| ID | As a client, I want to… | It is done when… |
|---|---|---|
| US-001 | Book on the website | I can pick services and add-ons, a technician or "anyone available", then a date and time. I see the full price, duration, deposit and rules before confirming. I get a booking reference |
| US-002 | Pay my deposit by M-Pesa | A prompt reaches my phone, the page shows the result, and I can try again if it fails. My receipt number is saved |
| US-003 | Reschedule my appointment | I open my secure link before the free cancellation time passes, see only free times, and get a new confirmation. My old slot is released only once the new one is mine |
| US-004 | Cancel my appointment | I see what happens to my deposit before I confirm. My slot is freed and staff are told |
| US-005 | Check my appointment | My link, or my reference and phone number, shows services, time, technician and payment |
| US-010 | Be reminded | I get an SMS 24 hours and 1 hour before, with the salon's name, my time and a link to view, change or cancel |

### Owner and technicians

| ID | As a… | I want to… | It is done when… |
|---|---|---|---|
| US-006 | Owner | Approve bookings | Waiting bookings are counted on the dashboard. One tap opens the details and one more approves. The client is told |
| US-007 | Owner | Reschedule a booking | Only free times are offered, and the client is told |
| US-008 | Owner | See today | All technicians appear side by side, in time order, with payment status, and update live |
| US-009 | Owner | See income | I see today, this week and this month, and can list payments by date |
| US-011 | Technician | See my day | My appointments, breaks and gaps show as soon as I open the app, even with no signal |
| US-012 | Owner | Handle a walk-in | The app suggests who can finish before their next booking, or gives a waiting time |
| US-013 | Owner | Manage technicians | I can set skills, working hours, breaks and days off, and am warned if a change affects existing bookings |
| US-014 | Owner | Take final payment | One bill covers services, products, discount and tip, less the deposit. The client can mix cash and M-Pesa |
| US-015 | Owner | Close the day | I see expected and counted cash, and any M-Pesa payment that doesn't match |
| US-016 | Technician | Trust my pay | I can see each service, its commission and my tips |
| US-017 | Technician | Remember a client | I can note shapes, colours and preferences for next time |

---

## 6. Functional requirements

| Area | Numbers | Releases |
|---|---|---|
| [Bookings](#bookings) | FR-BK | 1, 2, 3 |
| [Service times and slots](#service-times-and-slots) | FR-SL | 1, 2 |
| [Technicians](#technicians) | FR-TS | 1, 2 |
| [Payments](#payments) | FR-PM | 1, 2, 3 |
| [Deposits and cancellations](#deposits-and-cancellations) | FR-PM and FR-BK | 2 |
| [Walk-ins](#walk-ins) | FR-WK | 3 |
| [Front desk](#front-desk) | FR-FD | 3 |
| [Notifications](#notifications) | FR-NT | 1, 5 |
| [Clients](#clients-1) | FR-CL | 5 |
| [Hygiene](#hygiene) | FR-HY | 3 |
| [Stock, pay and reports](#stock-pay-and-reports) | FR-IM, FR-CM, FR-RP, FR-TX | 4, 5 |

Logins (FR-LG) are in [section 3](#logins), and double bookings (FR-DB) in [section 4](#4-no-double-bookings).

**Release** shows when each item is due. [Section 9](#9-releases) explains the releases. A missing number was never used or was dropped, and is not reused.

### Bookings

| ID | Requirement | Release |
|---|---|---|
| FR-BK-01 | Clients can book an appointment online | 1 |
| FR-BK-02 | The owner or receptionist can approve, reject, reschedule or cancel any booking | 1 |
| FR-BK-03 | Technicians see their own bookings in full, and colleagues' bookings without the client's contact details | 1 |
| FR-BK-05 | Every booking has a short, unique reference people can read aloud | 1 |
| FR-BK-06 | Each service has its own duration | 1 |
| FR-BK-07 | Only times within opening hours are offered | 1 |
| FR-BK-09 | Every status change is kept in a history | 1 |
| FR-BK-10 | Bookings are hidden, never erased, when deleted | 1 |
| FR-BK-11 | Walk-ins can be recorded, queued and assigned. The rules are in [Walk-ins](#walk-ins) | 3 |
| FR-BK-12 | Staff have a live calendar | 1 |
| FR-BK-13 | Times offered depend on technician availability, duration and the client's preference | 1 |
| FR-BK-14 | Add-ons change the price and the time needed | 3 |
| FR-BK-15 | When booking, the client says what is on their nails now. If it must come off first, removal time and price are added before they choose a time | 3 |
| FR-BK-16 | If a paid booking still waits for approval after 2 opening hours, the owner and receptionist are alerted again. On the day of the visit it is marked urgent, and staff are asked to call the client. It is never cancelled silently | 2 |
| FR-BK-17 | Clients can reschedule or cancel online. After the free cancellation time has passed, they can still cancel but lose the deposit, and must call the salon to reschedule | 2 |
| FR-BK-18 | The owner can switch on automatic approval, so a paid deposit confirms the booking | 2 |
| FR-BK-19 | The client accepts the salon rules before paying, and we keep the exact version they accepted | 2 |

#### Bookings: why

- **FR-BK-15:** an unplanned removal makes every later client wait, and the client is surprised by the price.
- **FR-BK-16:** the client has paid, so silence would feel like losing their money.
- **FR-BK-17:** otherwise a client could reschedule at the last minute to a later day, then cancel for free.

### Service times and slots

| ID | Requirement | Release |
|---|---|---|
| FR-SL-01 | Each service has its own planned time, in steps of 15 minutes. Clean-up is separate | 1 |
| FR-SL-02 | Online start times are every 15 minutes, from the shortest notice up to the furthest day ahead | 1 |
| FR-SL-03 | All free times are shown, with the best-fitting ones suggested first | 2 |
| FR-SL-04 | Online, clean-up must also end by closing time | 2 |
| FR-SL-05 | More pedicures than pedicure chairs can never be booked at once, if the owner sets a number of chairs | 2 |
| FR-SL-06 | The owner can change these rules. A change never alters an existing booking | 2 |
| FR-SL-07 | Staff can tell the next client by SMS that their visit will start late | 2 |

These numbers are **assumptions with a source**, not salon facts. The [interviews](./PROPOSALS.md#interviews) will confirm or change them, so the owner can change them in Settings.

#### Slots: why

Today every service in the starter list takes 2 hours, even a soak-off. Too long wastes the day, and too short makes the next client wait. Nobody had agreed to the other rules either.

**It works when:** clients are seen on time, and technicians have few gaps too short to use.

#### Slots: the numbers

| Rule | Value | Based on | How sure |
|---|---|---|---|
| Start times | Every 15 minutes | Square offers 10, 15, 20 or 30 | Medium |
| Clean-up | 15 minutes | Booksy suggests 15 for a full set. The US EPA says foot basins need 10 minutes of contact, or the time on the label | Medium |
| Shortest notice online | 2 hours | GlamByMariga asks for 2 hours, and Urban Glam House for 1 | Medium |
| Furthest ahead | 30 days | Urban Glam House allows 1 month | Medium |
| Clean-up ends by closing | Yes, online only | **Our guess** | Low |
| Pedicure chairs | Not counted until the owner sets a number | **Unknown.** Only the salon can say | — |
| When to send a delay SMS | Suggested from 15 minutes late | Clients get 15 minutes' grace at both salons above, so the salon gives the same | Low |

Links are in the [research](./RESEARCH.md#what-kenyan-salons-publish).

##### Starting time for each service

"Divine" is Nails By Divine and "Serenity" is Serenity Spa, both in Nairobi.

| Service | Before | Now | Based on | How sure |
|---|---|---|---|---|
| Plain Full Manicure | 2 h | **1 h** | Serenity: 50 min | Medium |
| Gel Polish Application | 2 h | **1 h 15** | Between Serenity (1 h) and Divine (1 h 30) | Medium |
| Gel + Full Manicure | 2 h | **1 h 30** | The longer of the same two | Medium |
| Overlay + Gel | 2 h | **2 h 30** | Divine: 2 h 30 | Medium |
| Overlay Refill | 2 h | **2 h 30** | Divine: 2 h 30 | Medium |
| Overlay Ombre | 2 h | **2 h 45** | Overlay plus 15 min. **The 15 is our guess** | Low |
| Overlay Ombre Refill | 2 h | **2 h 45** | The same | Low |
| Plain Pedicure | 2 h | **1 h 15** | Serenity: 1 h and 1 h 20 | Medium |
| Pedicure + Polish | 2 h | **1 h 30** | Pedicure plus 15 min. **The 15 is our guess** | Low |
| Pedicure + Gel | 2 h | **2 h** | Divine: 2 h. Serenity: 1 h 15 | Medium |
| Acrylic Soak Off | 2 h | **1 h** | Divine: 1 h | Medium |

These change the starter list only. **The owner must check the live list in Settings.**

##### Replacing them with real times

Time 5 visits, take the **second longest**, and round it up to 15 minutes. For example, 70, 75, 80, 85 and 100 minutes gives 85, so plan 1 h 30. Four visits in five then finish on time. [Our test](./RESEARCH.md#how-we-tested-the-rules-r) shows why the average is a bad choice.

Don't write clients' names:

| Service | Technician | Old set to remove? | Client sat down | Service finished | Station clean and ready |
|---|---|---|---|---|---|
| | | | | | |

#### Slots: how times are offered

```mermaid
flowchart TD
    A[Find who can do every chosen service] --> B[Add up the planned times, plus one clean-up]
    B --> C[Take out bookings, breaks and time off]
    C --> D[Take out times when no pedicure chair is free, if the visit needs one]
    D --> E[Keep starts that respect notice, days ahead and closing time]
    E --> F{Right next to another booking, a break, or the start or end of the day?}
    F -->|Yes| G[Suggested]
    F -->|No| H[Also shown]
```

#### Slots: special cases

| Case | What happens |
|---|---|
| Several services in one visit | Times are added, with one clean-up at the end |
| The day is empty | Only the first and last times are suggested. All others are still shown |
| Two clients want the last pedicure chair at once | One gets it. The other sees "This time was just taken" |
| A client reschedules | The visit keeps its length |
| The next client has already been told of a delay | Staff can send a new time, but the same message isn't sent twice |
| The delay SMS fails | Staff see it and call the client |

#### Slots: done when

- A soak-off no longer blocks 2 hours.
- A client can't book online less than 2 hours ahead, but staff can.
- Suggested times appear first and no free time is hidden.
- With 2 chairs, a third pedicure at the same time is refused, even if 50 people press Book together.

**Not included:** Two technicians on one client ([PR-05](./PROPOSALS.md#pr-05-two-technicians-at-once)). [Walk-ins](#walk-ins) have their own rules.

### Technicians

| ID | Requirement | Release |
|---|---|---|
| FR-TS-01 | Each technician has skills, working hours, breaks and days off | 1 |
| FR-TS-02 | A technician is offered only for services they can do | 1 |
| FR-TS-03 | "Anyone available" picks the qualified technician with the lightest day | 1 |
| FR-TS-06 | The owner can change one date for a technician: different hours, an extra day, or not working | 2 |
| FR-TS-07 | A technician can ask for time off and see the answer. Only the owner approves it | 2 |
| FR-TS-08 | Time off has a type: leave, sick or other. Only the owner and that technician see it | 2 |
| FR-TS-09 | The owner sees how many leave days each technician has left | 2 |
| FR-TS-10 | The owner is warned when a week has no rest day | 2 |
| FR-TS-11 | When someone is off at short notice, staff see each affected booking and who is free to take it | 2 |

#### Calendar: why

The calendar treats every week as normal. In real life people swap days, and someone falls sick while clients are on the way.

**Every technician is fully trained**, so a service takes the same planned time whoever does it.

**It works when:** each technician's calendar matches the hours they really work that day.

#### Calendar: the facts behind them

| Rule | Based on | How sure |
|---|---|---|
| 21 working days of leave a year | [Employment Act, section 28](https://www.sheriaplex.com/kenya-acts/1442-section-28-of-employment-act-cap-226-annual-leave) | High for the law. The salon may give more, so the owner can change it |
| One rest day in seven | [Employment Act, section 27](https://www.sheriaplex.com/kenya-acts/1441-section-27-of-employment-act-cap-226-hours-of-work) | High |
| Sick days are counted apart from leave | [Employment Act, section 30](https://www.sheriaplex.com/kenya-acts/1444-section-30-of-employment-act-cap-226-sick-leave) treats them separately | High |
| Sick-day cover list | **Our judgement.** No competitor reviewed mentions it | Low |

We read the law on a legal website, so an advocate should check it. **Nailbook only counts days. It doesn't decide what someone is owed.**

#### Calendar: how it works

##### Asking for time off

```mermaid
flowchart LR
    A[Technician asks] --> B[Waiting]
    B --> C{Owner decides}
    C -->|Refuses, with a reason| D[Refused]
    C -->|Approves| E{Any bookings then?}
    E -->|No| F[Calendar blocked]
    E -->|Yes| G[Owner sorts out each booking first]
    G --> F
```

A request that is only waiting doesn't block the calendar, because it may be refused.

##### Sick today

1. The owner or receptionist marks the technician as off.
2. New bookings with them stop at once.
3. Each affected booking is listed with the colleagues who are free and able to do it.
4. For each one, staff choose: hand it over, reschedule it, cancel it, or call the client.
5. Clients hear about a change only when staff make it.

#### Calendar: special cases

| Case | What happens |
|---|---|
| A booking is handed over | It keeps its length. Colleagues are listed only if the whole visit fits |
| A changed date clashes with bookings | They are listed first, as for normal hours today |
| An extra day when the salon is closed | Refused. The salon's opening hours come first |
| Leave across a normal day off | Only days they would have worked are counted |
| Half a day off | Counts as half a leave day |
| The leave year | January to December. **Our guess**, because the law counts from the start date and we don't store it yet |

#### Calendar: done when

- A technician can ask for time off on their phone, and only the owner can approve it.
- Marking someone sick lists all their bookings that day and changes none of them.
- Other technicians never see that a colleague is sick.

**Not included:** Pay and commission ([PR-13](./PROPOSALS.md#pr-13-pay-agreement-and-earnings)), leaving the salon ([PR-14](./PROPOSALS.md#pr-14-leaving-the-salon)), and different times or prices per technician ([PR-10](./PROPOSALS.md#rejected-proposals), rejected).

### Payments

| ID | Requirement | Release |
|---|---|---|
| FR-PM-01 | An M-Pesa prompt is sent for the deposit after the client submits a booking | 2 |
| FR-PM-02 | M-Pesa results are received automatically | 1 |
| FR-PM-03 | The amount paid is checked against the amount due | 1 |
| FR-PM-04 | Receiving the same result twice changes nothing | 1 |
| FR-PM-05 | Every M-Pesa payment keeps its receipt number | 1 |
| FR-PM-06 | The owner or receptionist can record cash | 1 |
| FR-PM-07 | Payments can be searched by date, client and status | 1 |
| FR-PM-08 | A prompt that we know wasn't sent is retried up to twice. If M-Pesa doesn't answer, it may be on the phone already, so the client decides whether to try again. A client who declined is never prompted again automatically | 1 |
| FR-PM-09 | One bill can be paid with both cash and M-Pesa | 3 |
| FR-PM-10 | Payments that can't be matched go to a review list | 2 |
| FR-PM-11 | Refunds record the amount, reason and who approved them | 2 |
| FR-PM-12 | Tips are recorded separately from salon income | 3 |
| FR-PM-13 | Every refund that is due goes on a list: when the salon rejects or cancels a paid booking, or the client cancels in time. It stays there for the owner until it is paid | 2 |
| FR-PM-14 | The deposit is a share of the price, copied onto the booking | 2 |
| FR-PM-15 | The time is held while the client pays. If they don't pay in time, it is freed | 2 |
| FR-PM-16 | A deposit and the balance are separate payments on one booking | 2 |
| FR-PM-17 | After a late cancellation or no-show the deposit is kept, and the booking says so. The owner can still refund it | 2 |

**Why FR-PM-13:** receptionists can reject bookings and technicians can cancel their own, but only the owner can refund. Without a list, a refund could be forgotten.

### Deposits and cancellations

These numbers are **assumptions with a source**, not salon facts. The [interviews](./PROPOSALS.md#interviews) will confirm or change them, so the owner can change them in Settings.

The requirements are FR-PM-01, FR-PM-13 to 17 and FR-BK-16 to 19, listed above.

**State:** built, on the server and on the screens. Deposits start **switched off**. The owner turns them on under Settings, Booking rules, after two checks: a Kenyan advocate has read the wording, because clients accept it before paying, and a real M-Pesa payment has been tried with Safaricom.

#### Deposits: why

An empty slot can't be sold again. A deposit gives the client a reason to turn up, and clear rules prevent arguments.

**It works when:** at least 90% of clients pay the deposit, and fewer than 15% miss their visit.

#### Deposits: the numbers

| Rule | Value | Based on | How sure |
|---|---|---|---|
| Deposit | **50% of the price**, rounded up to a whole shilling | Urban Glam House, a Nairobi nail salon, and GlamByMariga, a Kenyan beauty studio, both ask for 50%. One vendor advises 20–30% | Medium |
| Time to pay | 15 minutes | GlamByMariga holds for 10 minutes, and Miali for 1 hour. 15 leaves time to try again | Medium |
| Free cancellation or reschedule | Until 24 hours before | GlamByMariga uses 24 hours. A vendor suggests 24 or 48 | Medium |
| Late cancellation or no-show | The salon keeps the whole deposit | Both businesses do this | Medium. **An advocate must check it** |
| If the client cancels in time | Full refund | **Our choice.** It is kinder than Urban Glam House, which never refunds | Low |
| If the salon cancels or rejects | Full refund | GlamByMariga offers a refund or a free reschedule | High |
| Late arrival | 15 minutes' grace. Staff may mark a no-show after 30 | Both businesses use 15 and 30 | High |

**We changed the deposit from 25% to 50%**, because what Kenyan salons really charge is better evidence than a vendor's advice. It is still only two businesses.

**Do deposits work?** A hospital sleep clinic in Singapore saw no-shows fall from 9.1% to 4.3% after asking for one. It wasn't a salon and had no comparison group, so treat it as a hint.

#### Deposits: how it works

```mermaid
flowchart TD
    A[Client accepts the rules and books] --> B[Time held for 15 minutes]
    B --> C{Deposit paid?}
    C -->|No| D[We ask M-Pesa once more]
    D -->|Nothing paid| E[Booking cancelled, time freed]
    D -->|Paid| F
    C -->|Yes| F[Staff alerted, client gets an SMS]
    F --> G{Owner approves?}
    G -->|Yes, or automatic| H[Confirmed]
    G -->|No| I[Full refund goes on the list]
```

#### Deposits: special cases

| Case | What happens |
|---|---|
| Booked less than 24 hours ahead | The free cancellation time has already passed. The client is told **before** paying |
| Money arrives after the hold ends | The booking comes back if the time is still free. If not, it goes to the review list |
| Staff make the booking | No deposit is needed, and nothing expires |
| The client pays the wrong amount | It goes to the review list |
| The price changes later | Existing bookings keep their price and deposit |
| The client cancels at exactly 24 hours | It is still free |
| The rules change | Existing bookings keep the rules the client accepted |
| A booking made before deposits existed | It has no deposit, and is paid in full as before |
| A booking without a deposit is rescheduled late | The client can still do it online, because there is no deposit to protect |

#### Deposits: before launch

- **A Kenyan advocate checks the wording.** The law may require a refund unless the client agreed otherwise before paying, as the [research](./RESEARCH.md#8-deposits-and-no-shows) explains.
- The owner confirms the values in Settings.
- Real M-Pesa payments are tested with small amounts.

#### Deposits: done when

- An unpaid time is free again within a minute of 15 minutes passing.
- A deposit paid at the last second is never lost and never causes a double booking.
- A client sees what they would lose before they press Cancel.
- Every refund due appears on the owner's list.

**Not included:** Automatic M-Pesa refunds, card payments, and the full bill at checkout (release 3).

### Walk-ins

| ID | Requirement | Release |
|---|---|---|
| FR-WK-01 | Any staff member can add a walk-in. Clients can't add themselves | 3 |
| FR-WK-02 | Services are asked first, including any old set to remove. Name and phone are optional | 3 |
| FR-WK-03 | **A walk-in never delays a booking.** The whole visit and clean-up must fit before the technician's next booking or break, and end by closing time | 3 |
| FR-WK-04 | The app suggests who can start soonest. If two people can, it suggests the one with the lightest day | 3 |
| FR-WK-05 | Staff can choose someone else, and tap why: the client asked for them, the technician couldn't, or another reason | 3 |
| FR-WK-06 | The wait counts everyone ahead, is rounded up to 5 minutes, and updates when anything changes | 3 |
| FR-WK-07 | **Waiting doesn't hold time on the calendar. Starting does.** If someone books the time first, the wait gets longer and staff see it | 3 |
| FR-WK-08 | First come, first served. A shorter visit may go first only if nobody ahead waits longer because of it | 3 |
| FR-WK-09 | When it is their turn, staff call them. If they gave a number, they can also get one SMS | 3 |
| FR-WK-10 | After 10 minutes with no answer, the app suggests marking them as left. It never removes anyone by itself | 3 |
| FR-WK-11 | People who leave are counted with one tap: wait too long, no answer, or another reason. This includes those who never joined the list | 3 |
| FR-WK-12 | No deposit. They pay at checkout, in cash or by M-Pesa | 3 |
| FR-WK-13 | They are saved as a client only if they agree, and give a name and phone number. Otherwise, name and number are removed after the day ends, and only the count is kept | 3 |
| FR-WK-14 | **A late client's chair is kept until they agree to move, or staff mark a no-show after 30 minutes.** The app then offers that time to the waiting list | 3 |

**State:** built, on the server and on the screens. Not built yet: a report of walk-ins by day and hour. The numbers for it are already saved.

These rules are a **first draft**. Few come from salon facts, and no Kenyan source shows how many walk-ins come, wait or leave. The [interviews](./PROPOSALS.md#interviews) and a two-week count at the salon will confirm or change them.

#### Walk-ins: why

A walk-in could make a booked client wait, be told the wrong waiting time, or leave without anyone knowing. The [research](./RESEARCH.md#7-walk-ins) shows how other products handle this.

| ID | Why | Based on |
|---|---|---|
| FR-WK-01 | One small salon doesn't need a kiosk | Our judgement |
| FR-WK-02 | The services decide the wait. Some people won't give a number | Copied: FR-BK-15, and Fresha needs no client |
| FR-WK-03 | The booked client paid a deposit for that time | Copied: FR-DB-01 and FR-DB-03. Closing time is our judgement |
| FR-WK-04 | It is quickest for the client, and matches how bookings are shared | Copied: MyTime and FR-TS-03 |
| FR-WK-05 | It shows whether sharing is fair before we build any turn system | Our judgement |
| FR-WK-06 | A wait that is too short loses trust | Copied: Waitwhile counts the queue. Rounding is our guess |
| FR-WK-07 | Holding time for someone who may leave would turn away clients who pay a deposit | Copied: MyTime |
| FR-WK-08 | It uses short gaps without being unfair | Our judgement |
| FR-WK-09 | They may have stepped outside | Copied: Waitwhile alerts clients |
| FR-WK-10 | An empty chair costs money, but staff may know the client is close | **Our guess.** No source gives a number |
| FR-WK-11 | The owner sees how much work is lost, and when | Our judgement. MyTime counts them without a documented reason |
| FR-WK-12 | The client is already here, so there is no no-show to protect against | Our judgement |
| FR-WK-13 | We shouldn't keep personal details we don't need | Our judgement. Ask the advocate |
| FR-WK-14 | They paid a deposit, but an empty chair earns nothing. See [when a booked client is late](#walk-ins-when-a-booked-client-is-late) | Copied: the approved lateness rule. Offering the time to the waiting list is our judgement |

"Copied" means another product does it, or another requirement already says it.

#### Walk-ins: the flow

```mermaid
flowchart TD
    A[Staff choose the services] --> B{Can someone finish, with clean-up, before their next booking?}
    B -->|Yes| C[Start now]
    B -->|No| D[Tell the client the wait]
    D -->|They wait| E[Waiting list]
    D -->|Book for later| F[Normal staff booking]
    D -->|They go| G[Left, with a reason]
    E --> H[Call the client]
    H -->|Here| C
    H -->|No answer| G
    C --> I[Finish, then checkout]
```

#### Walk-ins: an example

It is 14:00. Every visit is followed by 15 minutes of clean-up.

| Technician | Now | Next booking |
|---|---|---|
| Aisha | Free | 15:00, an overlay with gel, busy until 17:45 |
| Njeri | With a client until 14:30, then clean-up until 14:45 | None |

| Client | Wants | What the app says |
|---|---|---|
| First | Plain manicure, 1 h | Not Aisha, who would be busy until 15:15. **Njeri at 14:45, about 45 minutes** |
| Second | Gel polish, 1 h 15 | Njeri is busy until 16:00 with the first client. **Njeri at 16:00, about 2 hours** |

Aisha looks free but can't take either client. Without the app, someone might seat the first one with her and make the 15:00 client wait.

#### Walk-ins: when a booked client is late

The approved rule gives 15 minutes' grace, and staff may mark a no-show after 30. These rules add what happens to the empty chair.

| Minutes late | The booked client | The chair |
|---|---|---|
| 0 to 15 | Grace period. Nothing changes | Kept |
| 15 to 30 | The app reminds staff to call them. They can say they are coming, move to another free time, or cancel | Kept, unless they agree to move or cancel |
| After 30 | Staff decide: keep waiting, or mark a no-show. The app never decides by itself | Freed only by a no-show. The app then shows who on the waiting list fits |

**Why not seat a walk-in while we wait?** The shortest service on our starter list takes 1 hour, plus 15 minutes of clean-up. It can't fit into a 30-minute delay, so the late client would arrive to find someone in their chair. The time is useful only once the booking has moved or ended.

**An example.** A 14:00 overlay with gel is booked with Aisha, who has another client at 17:00.

| Time | What happens |
|---|---|
| 14:00 | The client isn't here. A walk-in who wants a plain manicure joins the list, and is told the wait without counting on Aisha's chair |
| 14:15 | The app reminds staff to call the late client. Nobody answers |
| 14:30 | Staff mark a no-show. Aisha is now free until 17:00 |
| 14:30 | The app offers the walk-in to Aisha: the manicure and clean-up end at 15:45, well before 17:00 |

If the late client arrives at 14:40, after the walk-in has started, **the walk-in isn't stopped.** Staff offer the late client the next free time with anyone who can do the service.

**If they do arrive within 30 minutes,** the app shows whether the full visit still fits before the next booking. If it doesn't, staff can offer a shorter service, a colleague or another time, or [tell the next client about the delay](#service-times-and-slots).

**The deposit.** If a client arrives after being marked a no-show, the salon keeps the deposit and it doesn't count towards the new visit. The owner can make an exception with a refund (FR-PM-17). Decided by the owner on 30 December 2026.

#### Walk-ins: special cases

| Case | What happens |
|---|---|
| The client wants one person only | They get that person's wait, and the shortest wait with anyone else |
| Nobody can finish before closing | The app says there is no time today, and staff can book another day |
| A visit runs over, or ends early | The waits are worked out again. An early finish frees the rest of the time |
| Two staff start clients with the same technician at once | One succeeds. The other is asked to choose again |
| The visit needs a pedicure chair | It waits for a free chair too, if the owner has set how many there are |
| No connection | The list can be read, but nobody can be started, as in FR-DB-09 |
| The salon closes with people still on the list | Staff are asked to mark each one. Nobody carries over to the next day |

#### Walk-ins: done when

- No booked client starts late because of a walk-in.
- No late client loses their chair before 30 minutes, unless they agreed.
- At least 4 in 5 clients start within 10 minutes of the time they were told. **This target is our guess.**
- The owner can see how many walk-ins came, were served and left, by day and hour.

**Not included:** turns and half turns, a kiosk or QR code, joining the queue from home, a waiting-room screen, and a waitlist for full days. Turns come only after the technicians say how they share clients today.

### Front desk

| ID | Requirement | Release |
|---|---|---|
| FR-FD-01 | Checkout makes one bill for services, add-ons, products, discount and tip, less the deposit | 3 |
| FR-FD-02 | The client can get a receipt showing what they paid for, and how | 3 |
| FR-FD-03 | The owner closes the day by counting the cash before seeing the expected amount. Any difference needs a note | 3 |

### Notifications

| ID | Requirement | Release |
|---|---|---|
| FR-NT-01 | The client is told when a booking is received: on the page, and by email if they gave one. From release 2, they also get an SMS once the deposit is paid | 1 |
| FR-NT-02 | The client is told when it is approved | 1 |
| FR-NT-03 | Reminders go out by SMS 24 hours and 1 hour before | 1 |
| FR-NT-04 | No reminder is sent before 7:00 in the morning. A very early appointment gets only the 24-hour one | 1 |
| FR-NT-05 | The client is told when it is cancelled | 1 |
| FR-NT-06 | The client is told when it is rescheduled. If only the technician changes, they are told who it is now, because "rescheduled" would suggest a new time | 1 |
| FR-NT-07 | The owner gets a real-time push notification for every booking and payment event. Technicians get one for their own bookings, including when one is given to someone else | 1 |
| FR-NT-08 | Failed messages are retried, and never undo a booking or payment | 1 |
| FR-NT-09 | Approvals, reschedules and cancellations go to the client by SMS at once. Clients who gave an email address also get an email | 1 |
| FR-NT-10 | Staff can see which client messages weren't sent, so they can call them | 1 |
| FR-NT-11 | Reminders contain no offers or health details | 1 |
| FR-NT-12 | Clients who agreed to marketing are reminded when it is time to book again | 5 |

### Clients

| ID | Requirement | Release |
|---|---|---|
| FR-CL-01 | Staff can note a client's preferred shapes, colours and other preferences | 5 |
| FR-CL-02 | Allergy notes are optional, need clear consent, and are visible only to staff | 5 |
| FR-CL-03 | The owner can export the data held about a client | 5 |

### Hygiene

| ID | Requirement | Release |
|---|---|---|
| FR-HY-01 | Staff can confirm that tools were cleaned before each client. The record keeps who confirmed it and when | 3 |
| FR-HY-02 | The booking page explains how the salon cleans its tools | 3 |
| FR-HY-03 | The receipt shows the check only if staff confirmed it. Otherwise it says nothing about cleaning | 3 |

**Why:** clients fear infection from shared tools, and [no competitor reviewed mentions it](./RESEARCH.md#problems-competitors-leave-unsolved). The record must show what really happened, because a false claim would damage trust.

### Stock, pay and reports

| ID | Requirement | Release |
|---|---|---|
| FR-IM-01 | Stock levels, retail sales and low-stock alerts | 4 |
| FR-CM-01 | Commission is worked out from completed, paid services | 4 |
| FR-CM-02 | Changing a commission rate never changes past earnings | 4 |
| FR-RP-01 | Reports show income, no-shows, popular services and technician performance | 5 |
| FR-TX-01 | Every completed sale has an eTIMS invoice number, or appears on a "missing invoice" list | 5 |

Ideas that are not approved are in [PROPOSALS.md](./PROPOSALS.md). They are not requirements and must not be built.

---

## 7. Salon policies

These are **first-draft values**, approved on 29 December 2026 so that work can start. Each rests on what Kenyan salons publish, where we found it. The interviews will confirm or change them, and the owner can change the values in Settings. Sources: [Deposits and cancellations](#deposits-and-cancellations).

| Policy | Rule |
|---|---|
| Deposit amount | 50% of the price |
| Time to pay the deposit | 15 minutes. Then the slot is released |
| Approval | The deposit is paid first, then the owner approves. The slot stays held meanwhile |
| If the owner rejects | Full refund |
| Free cancellation limit | 24 hours before the visit |
| Late cancellation or no-show | The salon keeps the whole deposit. **An advocate must check this before launch** |
| Rescheduling | Online until the free cancellation time passes. After that, the client calls the salon |
| Nobody has approved a paid booking | Staff are alerted again after 2 opening hours, and call the client if it is still waiting on the day |
| Late arrival | 15-minute grace period. Staff may mark a no-show after 30 minutes, and can then give the time to [someone waiting](#walk-ins-when-a-booked-client-is-late) |
| If the salon cancels | Full refund |

Service times and the rules for offering times are in [Service times and slots](#service-times-and-slots).

An owner who trusts deposits can switch to **automatic approval**, so a paid deposit confirms the booking at once.

Clients must see and accept these rules **before** paying, and we keep a record of what they accepted.

---

## 8. Quality requirements

| Area | Requirement |
|---|---|
| **Correctness first** | If the system can't be sure a slot is free, it refuses the booking. A refused booking is better than a double one |
| **Speed** | A client can finish booking in under 3 minutes on mobile data |
| **Reminders** | At least 95% of those sent are delivered before the appointment |
| **Self-service** | At least 90% of eligible changes are done by the client without calling |
| **Daily check** | Staff can review the day's bookings and payments in under a minute |
| **Works on** | Current iPhone, Android and desktop browsers |
| **Accessibility** | Readable contrast, large touch targets, and never colour alone to show status |

### Legal

| Topic | Decision |
|---|---|
| Data protection | Follow the Kenya Data Protection Act 2019 |
| Consent | Appointment messages and marketing need separate consent |
| Under 18 | An adult makes the booking |
| Allergy notes | Optional, only with clear consent, and visible only to staff |
| Keeping records | Bookings and payments 7 years. **To confirm:** the research found support for only 5 years for tax records |
| Tax invoices | Every sale needs one, whatever the size of the salon |

---

## 9. Releases

Each release is useful by itself. A release starts only when the one before it is stable.

| Release | Focus | Finished when |
|---|---|---|
| **1. Safe bookings** | Fix the payment and opening-hours faults, then build technician calendars and the no-double-booking rule | Two technicians can be booked at 10:00, one technician can't be booked twice, and every payment is recorded |
| **2. Deposits and calendars** | Part-payment, slot holds, accepted rules, automatic approval, refunds and the review list. Also suggested times, one-day changes, time off and sick-day cover | Unpaid slots free themselves, late payments are never lost, no paid booking or refund is forgotten, and each calendar matches the hours that person works |
| **3. Front desk** | Walk-ins, add-ons and removal, the tools-cleaned check, checkout, receipts, split payment, tips and closing the day | One bill can be settled with cash and M-Pesa, and the day's cash is checked |
| **4. Back office** | Stock and commission | A sale lowers stock, and a refund reverses commission |
| **5. Compliance and insight** | eTIMS, full reports, client preferences, allergy notes, data export and rebooking reminders | No sale is missing an invoice without the owner knowing |

Until release 5, the owner issues eTIMS invoices with the tax authority's own tools.

---

## 10. Out of scope

- Card payments
- Booth rental, where technicians run their own business
- Several branches
- Payroll. We provide totals for an accountant
- Loyalty points
- Apps in the App Store or Play Store

---

## 11. Questions for the owner

1. Are the [policies](#7-salon-policies) right? They are first-draft values from what other salons publish.
2. Is the salon using a till or a Paybill number?
3. What are the commission rates, and do they differ by service or person? The working answer is salary plus commission, worked out after discounts. The rate and the hard cases are only assumptions so far. See [PR-13](./PROPOSALS.md#pr-13-pay-agreement-and-earnings).
4. How many technicians and stations are there, and who can do what?
5. What are the yearly turnover and number of staff? They decide tax and data-protection registration.
6. How long must records be kept? Ask the accountant.
7. Which name should appear as the SMS sender? It can have up to 11 characters and must be registered before launch.
8. After the interviews, which of the [open proposals](./PROPOSALS.md#open-proposals) should be built?
9. How are tools cleaned today, and what is the policy on free repairs?
10. How long does each service really take? The timing sheet is in [Service times and slots](#replacing-them-with-real-times).
11. How many pedicure chairs are there?
12. How many leave days does the salon give, and when does its leave year start?

---

## 12. Approved proposals

Approved ideas leave [PROPOSALS.md](./PROPOSALS.md) and become requirements here. This table shows where each one went, because the numbers are never reused. All were approved by the owner on 29 December 2026, except PR-18, approved on 30 December 2026.

| Was | Idea | Now | Interview questions still open? |
|---|---|---|---|
| PR-01 | Ask what is on the client's nails now, and add removal time and price | [FR-BK-15](#bookings) | No |
| PR-02 | Tools-cleaned check before each client | [FR-HY-01 to 03](#hygiene) | No |
| PR-06 | Deposit, 50% of the price | [FR-PM-14](#deposits-and-cancellations) | Yes |
| PR-07 | 15 minutes to pay the deposit | [FR-PM-15](#deposits-and-cancellations) | Yes |
| PR-08 | Free cancellation until 24 hours before | [FR-BK-17](#deposits-and-cancellations) | Yes |
| PR-09 | Salon keeps the whole deposit after a late cancellation or no-show | [FR-PM-17](#deposits-and-cancellations) | Yes |
| PR-11 | Changes to one day, and asking for time off | [FR-TS-06 to 10](#technicians) | Yes |
| PR-12 | Sick-day cover | [FR-TS-11](#technicians) | Yes |
| PR-15 | Real service times | [FR-SL-01](#service-times-and-slots) | Yes |
| PR-16 | Rules for offering times | [FR-SL-02 to 06](#service-times-and-slots) | Yes |
| PR-17 | Telling clients about a delay | [FR-SL-07](#service-times-and-slots) | Yes |
| PR-18 | How walk-ins work | [FR-WK-01 to 14](#walk-ins) | Yes |

**"Yes" means a first draft.** We build it with the best evidence we have, and the [interviews](./PROPOSALS.md#interviews) may change it.
