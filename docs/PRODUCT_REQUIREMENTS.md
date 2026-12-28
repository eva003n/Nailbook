# Product Requirements — Nailbook

**Version:** 2.0
**Status:** Reviewing
**Last updated:** December 2026
**New here?** Read the [main README](../README.md) first. The evidence is in [RESEARCH.md](./RESEARCH.md).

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
| Poor customer service | Customers loss intereset when they reach out and their is no response |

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
| One salon, with salaried technicians | It matches the business. Booth rental works differently |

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
| **About** | 34, runs a 3-chair salon in Westlands and also works reception | 22, junior technician | 28, marketing executive, visits every 2–3 weeks |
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
| Move or cancel bookings | Yes | Yes | Their own only |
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
| Move, cancel, complete, mark as a no-show, or send an M-Pesa prompt | Yes | No, the owner or receptionist does it |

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
| FR-DB-06 | Moving a booking keeps the old slot until the new one is secured |
| FR-DB-07 | Cancelling or rejecting a booking frees its slot at once |
| FR-DB-08 | If a slot has just been taken, the client keeps their other choices and sees the nearest free times |
| FR-DB-09 | Bookings can't be made or moved without a connection |

**How we prove it:** many simultaneous requests for one slot must produce exactly one booking. This test must pass before every release.

[DATABASE_DESIGN.md](./DATABASE_DESIGN.md#5-how-double-booking-is-prevented) explains how it works.

---

## 5. User stories

### Clients

| ID | As a client, I want to… | It is done when… |
|---|---|---|
| US-001 | Book on the website | I can pick services and add-ons, a technician or "anyone available", then a date and time. I see the full price, duration, deposit and rules before confirming. I get a booking reference |
| US-002 | Pay my deposit by M-Pesa | A prompt reaches my phone, the page shows the result, and I can try again if it fails. My receipt number is saved |
| US-003 | Move my appointment | I open my secure link, see only free times, and get a new confirmation. My old slot is released only once the new one is mine |
| US-004 | Cancel my appointment | I see what happens to my deposit before I confirm. My slot is freed and staff are told |
| US-005 | Check my appointment | My link, or my reference and phone number, shows services, time, technician and payment |
| US-010 | Be reminded | I get an SMS 24 hours and 1 hour before, with the salon's name, my time and a link to view, change or cancel |

### Owner and technicians

| ID | As a… | I want to… | It is done when… |
|---|---|---|---|
| US-006 | Owner | Approve bookings | Waiting bookings are counted on the dashboard. One tap opens the details and one more approves. The client is told |
| US-007 | Owner | Move a booking | Only free times are offered, and the client is told |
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

**Release** shows when each item is due. Section 9 explains the releases.

### Bookings

| ID | Requirement | Release |
|---|---|---|
| FR-BK-01 | Clients can book an appointment online | 1 |
| FR-BK-02 | The owner can approve, reject, move or cancel any booking | 1 |
| FR-BK-03 | Technicians see their own bookings in full, and colleagues' bookings without the client's contact details | 1 |
| FR-BK-05 | Every booking has a short, unique reference people can read aloud | 1 |
| FR-BK-06 | Each service has its own duration | 1 |
| FR-BK-07 | Only times within opening hours are offered | 1 |
| FR-BK-09 | Every status change is kept in a history | 1 |
| FR-BK-10 | Bookings are hidden, never erased, when deleted | 1 |
| FR-BK-11 | Walk-ins can be recorded, queued and assigned | 3 |
| FR-BK-12 | Staff have a live calendar | 1 |
| FR-BK-13 | Times offered depend on technician availability, duration and the client's preference | 1 |
| FR-BK-14 | Add-ons change the price and the time needed | 3 |

### Technicians

| ID | Requirement | Release |
|---|---|---|
| FR-TS-01 | Each technician has skills, working hours, breaks and days off | 1 |
| FR-TS-02 | A technician is offered only for services they can do | 1 |
| FR-TS-03 | "Anyone available" picks the qualified technician with the lightest day | 1 |

### Payments

| ID | Requirement | Release |
|---|---|---|
| FR-PM-01 | An M-Pesa prompt is sent for the deposit after the client submits a booking | 2 |
| FR-PM-02 | M-Pesa results are received automatically | 1 |
| FR-PM-03 | The amount paid is checked against the amount due | 1 |
| FR-PM-04 | Receiving the same result twice changes nothing | 1 |
| FR-PM-05 | Every M-Pesa payment keeps its receipt number | 1 |
| FR-PM-06 | The owner can record cash | 1 |
| FR-PM-07 | Payments can be searched by date, client and status | 1 |
| FR-PM-08 | A prompt that couldn't be sent is retried up to twice. A client who declined is never prompted again automatically | 1 |
| FR-PM-09 | One bill can be paid with both cash and M-Pesa | 3 |
| FR-PM-10 | Payments that can't be matched go to a review list | 2 |
| FR-PM-11 | Refunds record the amount, reason and who approved them | 2 |
| FR-PM-12 | Tips are recorded separately from salon income | 3 |

### Notifications

| ID | Requirement | Release |
|---|---|---|
| FR-NT-01 | The client is told when a booking is received | 1 |
| FR-NT-02 | The client is told when it is approved | 1 |
| FR-NT-03 | Reminders go out by SMS 24 hours and 1 hour before | 1 |
| FR-NT-04 | No reminder is sent before 7:00 in the morning. A very early appointment gets only the 24-hour one | 1 |
| FR-NT-05 | The client is told when it is cancelled | 1 |
| FR-NT-06 | The client is told when it is moved | 1 |
| FR-NT-07 | The owner gets a real-time push notification for every booking and payment event. Technicians get one for their own bookings, including when one is given to someone else | 1 |
| FR-NT-09 | Approvals, moves and cancellations go to the client by SMS at once. Clients who gave an email address also get an email | 1 |
| FR-NT-10 | Staff can see which client messages weren't sent, so they can call them | 1 |
| FR-NT-11 | Reminders contain no offers or health details | 1 |
| FR-NT-08 | Failed messages are retried, and never undo a booking or payment | 1 |

### Stock, pay and reports

| ID | Requirement | Release |
|---|---|---|
| FR-IM-01 | Stock levels, retail sales and low-stock alerts | 4 |
| FR-CM-01 | Commission is worked out from completed, paid services | 4 |
| FR-CM-02 | Changing a commission rate never changes past earnings | 4 |
| FR-RP-01 | Reports show income, no-shows, popular services and technician performance | 5 |
| FR-TX-01 | Every completed sale has an eTIMS invoice number, or appears on a "missing invoice" list | 5 |

---

## 7. Salon policies

**These are starting defaults, not final decisions.** They come from the research. The owner should confirm them before release 2, and can change them in settings.

| Policy | Default |
|---|---|
| Deposit | 25% of the price |
| Time to pay the deposit | 15 minutes, then the slot is released |
| Approval | The deposit is paid first, then the owner approves. The slot stays held meanwhile |
| If the owner rejects | Full refund |
| Free cancellation | More than 24 hours before |
| Late cancellation or no-show | The salon keeps the deposit |
| Late arrival | 15-minute grace period |
| If the salon cancels | Full refund |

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
| **2. Deposits** | Part-payment, slot holds, refunds and the review list | Unpaid slots free themselves, and late payments are never lost |
| **3. Front desk** | Walk-ins, add-ons, checkout, split payment, tips and closing the day | One bill can be settled with cash and M-Pesa, and the day's cash is checked |
| **4. Back office** | Stock and commission | A sale lowers stock, and a refund reverses commission |
| **5. Compliance and insight** | eTIMS, full reports, data export and rebooking reminders | No sale is missing an invoice without the owner knowing |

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

1. Are the default policies in section 7 right?
2. Is the salon using a till or a Paybill number?
3. What are the commission rates, and are they before or after discounts?
4. How many technicians and stations are there, and who can do what?
5. What are the yearly turnover and number of staff? They decide tax and data-protection registration.
6. How long must records be kept? Ask the accountant.
7. Which name should appear as the SMS sender? It can have up to 11 characters and must be registered before launch.
