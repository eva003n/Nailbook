# Database Design — Nailbook

**Version:** 3.0
**Last updated:** December 2026
**Database:** PostgreSQL 18
**New here?** Read the [main README](../README.md) and the [Product Requirements](./PRODUCT_REQUIREMENTS.md) first.

This document explains what we store and the rules on it. It has no code. Exact fields and types live in the Prisma schema, in the `prisma` folder of `apps/packages/core`.

**State:** **Built** exists today. **Change** exists but must be altered. **New** is not built yet.

**Find what you need**

| Question | Section |
|---|---|
| What are the big choices, and why? | [1. Main decisions](#1-main-decisions) |
| How do the pieces connect? | [2. How the data fits together](#2-how-the-data-fits-together) |
| What do we store, and is it built? | [3. What we store](#3-what-we-store) |
| How is double booking stopped? | [4. Calendar entries](#4-calendar-entries-the-no-double-booking-table) and [5. How double booking is prevented](#5-how-double-booking-is-prevented) |
| How is money kept safe? | [6. Payment rules](#6-payment-rules) |
| Which time zone? | [7. Time](#7-time) |
| What does each status mean? | [8. Statuses](#8-statuses) |
| What does the database refuse? | [9. Rules the database must enforce](#9-rules-the-database-must-enforce) |
| What must be fast? | [10. Finding things quickly](#10-finding-things-quickly) |
| How long is data kept? | [11. Keeping and removing data](#11-keeping-and-removing-data) |
| How do we update the live database? | [12. Moving from today's database](#12-moving-from-todays-database) |

---

## 1. Main decisions

| Decision | Why |
|---|---|
| The database itself prevents double booking | Every request passes through it, so nothing can skip the rule |
| All technician time is in one table | One rule then covers bookings, walk-ins, breaks and days off |
| Prices, names and durations are copied onto the booking | Changing a price must not change old bookings |
| One bill can have many payments | Needed for deposits, split payments, tips and refunds |
| Money is stored in whole shillings | M-Pesa doesn't use cents, and it avoids rounding errors |
| Stock and commission are lists of movements, not one total | Every difference can be explained |
| Records are hidden, not erased | We need the history. Privacy requests are handled separately |
| Times are stored in UTC | One clear standard. See [Time](#7-time) |

---

## 2. How the data fits together

```mermaid
flowchart LR
    Client --> Booking
    Booking --> S[Booked services]
    S --> C[Technician's calendar]
    Booking --> Sale
    Sale --> L[Lines]
    Sale --> Payments
    Payments --> Refunds
    L --> St[Stock movement]
    L --> Co[Commission entry]
```

Sales, stock and commission are not built yet. Until then, payments belong to the booking.

1. A **client** makes a **booking**.
2. A booking has one or more **booked services**.
3. Each booked service takes time in a **technician's calendar**.
4. A booking leads to one **sale**, which is the bill.
5. A sale has **lines** (services, add-ons, products) and **payments**.
6. Payments can have **refunds**.
7. Selling a product creates a **stock movement**.
8. A completed, paid service creates a **commission entry**.

---

## 3. What we store

### People

| Table | Holds | Key decisions | State |
|---|---|---|---|
| Users | People who can log in | Owner, technician (`STAFF`) or receptionist. Email is unique, in small letters. The password is empty until the person chooses one. Holds a hash of their one-time link and when it expires, never the link. Turned off, not deleted, so history keeps their name | Built |
| Technicians | People who do nails | Separate from users, because a technician may not need a login. Holds the leave days they get each year | Built |
| Technician skills | Services each one can do | The planned time belongs to the service, so it is the same for everyone | Built |
| Working hours | Each technician's normal week | Nairobi times | Built |
| Changed days | One date with different hours, an extra day, or not working | One per technician and date. Wins over the normal week | Built |
| Time-off requests | Who asked, for when, the type, and the owner's answer | Waiting requests don't block time. An approved one creates a calendar entry. The type is shown only to the owner and that person | Built |
| Clients | Name, contact and preferences | Phone is unique and required. A walk-in who gives no number is served without a client record | Built. Preferences are new |
| Client consents | What each person agreed to and when | Appointments, marketing, photos and health notes are separate. Never overwritten | New |
| Client notes | Preferred shapes and colours, allergies | Allergies are kept apart with stricter access | New |

### Bookings

| Table | Holds | Key decisions | State |
|---|---|---|---|
| Services | What the salon offers | Price, duration, category. Retired, never erased | Built |
| Add-ons | Extras for a service, including removal of old nails | Add price and time. The price and time are copied onto the booking, like a service | New |
| Bookings | One client visit, including a walk-in once it starts | Unique reference and status. Every booking has a client, except a walk-in who didn't agree to be saved. The other details are [listed below](#what-a-booking-remembers) | Built. What is on the client's nails is new |
| Booked services | Services in the visit | Copies of name, price and duration | Built |
| **Calendar entries** | Every block of a technician's time | **Protected against overlap.** See [section 4](#4-calendar-entries-the-no-double-booking-table) | Built |
| Booking history | Every status change | Only added to, never edited | Built |
| Tool-cleaning checks | Who confirmed the tools were cleaned, for which visit, and when | Only added to, never edited. No record means not confirmed, never "not cleaned" | New |
| Opening hours | The salon's normal week | Nairobi times | Built |
| Salon rules | Deposit share, time to pay, free cancellation, shortest notice, days ahead, clean-up, pedicure chairs, automatic approval | One row. Every change goes in the audit log. Bookings copy the values they need, so a change never alters them | Built |
| Walk-in queue | Everyone who walks in, whether they start, wait or leave | Never holds a technician's time. The details are [listed below](#what-a-walk-in-remembers) | Built |
| Accepted policies | The rules the client agreed to | The exact wording and values, the booking and the time. Never edited | Built |

#### What a booking remembers

| Detail | State |
|---|---|
| The deposit due, and whether it was kept | Built |
| When an unpaid hold ends | Built |
| When free cancellation ends | Built |
| Who created it: the website or staff | Built |
| When staff were last alerted | Built |
| The last delay the client was told about | Built |
| What is on the client's nails | New, release 3 |
| When the client arrived | Built. While it is empty after the start time, the client counts as late |
| When the service really ended | Built. An early finish frees the rest of the time |

#### What a walk-in remembers

All of this is built. The rules are in [Walk-ins](./PRODUCT_REQUIREMENTS.md#walk-ins).

| Detail | Why |
|---|---|
| When they came, and who added them | Sets the order, and counts walk-ins by day and hour |
| The services, and any old set to remove | They decide how long the visit takes |
| Name and phone, if given | To call them. [Removed after the day ends](#11-keeping-and-removing-data) unless they agree to be saved |
| The person they asked for, if any | Their wait depends on that person only |
| The time they were first told | To check later whether our waiting times were right |
| When they were called | After 10 minutes the app suggests marking them as left |
| Who was suggested, who was chosen, and why | Shows whether walk-ins are shared fairly |
| The status, and the reason if they left | Shows how much work is lost, and why |
| The booking, once they start | Links the wait to the visit and its payment |

**The current wait isn't stored.** It is worked out from the calendar and the people ahead each time it is shown, so it can't be out of date.

**The reminder about a late client isn't stored either.** The screens work it out from the start time and the arrival, and no message is sent.

**Starting a walk-in** saves the booking, its calendar entry and the queue change together, or not at all. If someone else has just taken that technician, the database refuses it and the client keeps their place in the queue.

**A walk-in's booking starts as approved,** with no deposit and no time limit to pay.

### Money

| Table | Holds | Key decisions | State |
|---|---|---|---|
| Sales | One bill | For a booking, a walk-in or products only. Locked when completed | New |
| Sale lines | What was sold | Service, add-on or product, with discount and technician | New |
| Payments | Money received | Release 2: several per booking, each marked as deposit, balance or full price. Release 3 moves them under a sale and adds tips. Old payments become "full price" | Built. The release 3 part is new |
| Payment attempts | Every M-Pesa try | Only added to, never edited | Built |
| Refunds | Money returned, or due back | Amount, reason and who approved it. Starts as due when the salon rejects or cancels a paid booking, or the client cancels in time, and closes when the owner pays it | Built |
| Payment review list | Money we couldn't match | Stays open until a person resolves it. Today this is a payment status, not its own table | Change |
| Cash sessions | One day's cash | Opening amount, expected, counted, difference | New |
| Tax invoices | eTIMS details per sale | A sale without one is easy to find | New |

### Back office

| Table | Holds | Key decisions | State |
|---|---|---|---|
| Products | Items used or sold | Unit, cost, price and reorder level | New |
| Stock batches | Deliveries | Expiry, and whether the product is TPO-free | New |
| Stock movements | Every change in stock | Always has a reason and a person | New |
| Commission rules | Rates | Have a start date, so the past never changes | New |
| Commission entries | What was earned | Keep the rate used. Reversed by a new entry | New |

### Notifications and records

| Table | Holds | Key decisions | State |
|---|---|---|---|
| Notifications | Every message sent, by SMS, email or push | A unique key stops duplicates. SMS is a new channel, and keeps its delivery result and cost | Built. SMS cost is new |
| Notification preferences, push devices | How to reach people | One person can have several devices | Built |
| Audit log | Who changed what | Saved together with the change itself | Built |

### No longer stored

We removed the WhatsApp chat tables (conversations, sessions and messages). Clients book on the website and get SMS, so nothing used them, and stored chats are personal data we would have to protect for no reason. `WHATSAPP` stays as a notification channel only so that old records can still be read.

---

## 4. Calendar entries: the no-double-booking table

### What each entry says

| Information | Purpose |
|---|---|
| Technician | Whose time it is |
| Start | When it begins |
| End | When the service ends, as shown to people |
| Busy until | The end plus clean-up time, used by the rule |
| Kind | Booking, walk-in, break, time off or salon closure |
| Booked service | Which service it is for, if any |
| Active | Whether it blocks time |

### The rule

> For one technician, no two **active** entries may overlap between their start and their "busy until" time.

| Decision | Detail |
|---|---|
| Enforced by | A PostgreSQL exclusion constraint |
| Touching is allowed | One entry may start exactly when another stops being busy |
| Freeing time | An entry is made inactive, not deleted, so the history remains |
| Several entries | Saved together, or not at all |
| Added by | A hand-written migration, because Prisma's schema can't describe this rule. It was missing from 28 to 29 December 2026, see below |
| Protected by | A test that fails if the rule is ever missing from the database |
| No way around it | The database also refuses an active booking that has no calendar entry, and checks again when a cancelled booking is restored |

> **Fixed on 29 December 2026.** On 28 December the migrations were replaced by one new file, made from the Prisma schema, which left this rule out. A new migration puts it back, and tests on a real database prove it. **Check the live database before the next release:** if it was built from the older migrations, the new files may fail or be skipped. Back it up and look for overlapping bookings first.
>
> **It happened again on 30 December 2026,** and was caught before it was committed. Three migrations had been replaced by one new file, which left out this rule and 11 other checks. The three were put back. **Never replace the existing migrations with a new one made from the Prisma schema.** Always add a new migration after them.

**Why not "one booking per start time"?** That older idea has two faults. It would stop two technicians starting at 10:00, and it would miss a 10:30 booking that overlaps one from 10:00 to 11:00.

**Difference from the research:** the research suggested a separate table for time off. Using one table is safer, because the same rule then stops a day off from clashing with a booking.

---

## 5. How double booking is prevented

### The idea

Everything that uses a technician's time is a **calendar entry** in one table: bookings, walk-ins, breaks and time off. The database refuses any entry that overlaps another active entry for the same technician. No screen, bug or race between two requests can get around it.

### Layers of protection

| Layer | What it does | Can it be wrong? |
|---|---|---|
| 1. Slot list | Shows only free times | Yes. It may be seconds old |
| 2. Check on submit | Checks again and gives a friendly message | Yes. Two requests can pass together |
| 3. **Database rule** | Refuses overlapping entries | **No. This is the guarantee** |

Layers 1 and 2 exist for comfort. Layer 3 must never be removed.

### Decisions

| Question | Decision |
|---|---|
| What is protected? | Each technician's time, not the salon's |
| Does clean-up time count? | Yes. An entry stays busy until its buffer ends |
| Can one booking follow another directly? | Yes. A slot may start at the moment the last one's buffer ends |
| Is clean-up part of a service's duration? | No. They are kept apart, so either can change alone. The values are in the salon rules, see [Service times and slots](./PRODUCT_REQUIREMENTS.md#service-times-and-slots) |
| What if a visit needs two technicians? | It has two entries, saved together or not at all |
| When is "anyone available" decided? | When the booking is saved. If that technician was just taken, the next suitable one is tried |
| Which entries block time? | Only active ones. Cancelled, rejected, expired and no-show entries don't |
| What about breaks and days off? | They use the same table, so they can't clash with a booking either |
| What about salon closures? | They create an entry for every technician |
| What if working hours change? | Affected bookings are listed for the owner to sort out. None are rescheduled silently |
| Are pedicure chairs protected? | Yes, once the owner sets how many there are. The rule needs a count, which an overlap rule can't do, so bookings with a pedicure wait their turn on one shared lock, and the chairs are counted before saving |
| What about a changed day? | It replaces the normal hours for that date. Bookings that no longer fit are listed first |

### What happens when two clients want the same slot

1. Both see 10:00 with Aisha as free.
2. Both press "Confirm" at the same moment.
3. The database accepts one and refuses the other.
4. The second client sees "This time was just taken" and the nearest free times. Their other choices are kept.

### Holding a slot during payment

1. The booking is saved at once, so the slot is already blocked.
2. The client has a limited time to pay the deposit. It is 15 minutes, and [the owner can change it](./PRODUCT_REQUIREMENTS.md#deposits-and-cancellations).
3. If they pay, the slot stays blocked and the owner is asked to approve.
4. If time runs out, the system first asks M-Pesa whether a payment is on its way.
5. If there is no payment, the booking is cancelled and the slot is freed.

The hold is stored in the database, not in Redis, so there is only one source of truth. Expired holds are cleared by the worker, and also whenever someone tries to book that slot, so a stopped worker can't leave a slot stuck.

**If money arrives after the slot was released:** the booking is restored if the slot is still free. If not, the payment goes to the review list for a new time or a refund.

### How we test it

| Test | Expected result |
|---|---|
| 50 requests for one technician and time | 1 booking, 49 polite refusals |
| Two technicians at the same time | Both accepted |
| A booking that overlaps only the clean-up time | Refused |
| A booking and a break saved together | One accepted |
| Rescheduling a booking to a taken slot | Refused, and the old slot is kept |
| A paid deposit just as the hold expires | The payment is kept, with no overlap |
| 50 pedicures at one time with 2 chairs and 3 technicians | 2 bookings |
| Time off approved while someone books the same time | One accepted |

These run against a real PostgreSQL database. A fake one can't prove the rule.

---

## 6. Payment rules

| Decision | Why |
|---|---|
| A sent prompt is not a payment | It only means the phone was asked |
| M-Pesa results are confirmed before money is recorded | The results are not signed, so they could be faked |
| A missing result is checked, not assumed to be a failure | Clients could be charged with nothing recorded |
| Results are recorded **whatever the booking's status** | Ignoring them once left paid clients showing as unpaid |
| Repeated results have no effect | M-Pesa may send the same one twice |
| Every prompt is saved before it is sent, with our own ID, and M-Pesa's result comes back with that ID | M-Pesa may not answer when we send a prompt, so we don't learn its ID. The client can still get the prompt and pay |
| Wrong or unknown payments go to the review list | Money received is never marked as failed |
| Booking status and payment status stay separate | A booking can be approved but unpaid, or cancelled but paid |
| Refunds start as a manual step by the owner | Automatic refunds need extra access and testing |
| Every day is compared with the M-Pesa statement | It catches anything the system missed |

---

## 7. Time

| Decision | Why |
|---|---|
| Stored in UTC | One unambiguous standard |
| Shown in Nairobi time | It is what everyone in the salon uses |
| Opening hours are Nairobi times | "07:00" must mean 7 in the morning in Nairobi |
| Reports use the Nairobi day | Otherwise early-morning records fall on the wrong date |

---

## 8. Statuses

### Booking

| Status | Meaning | Blocks time? | Can become |
|---|---|---|---|
| Pending | Waiting for the deposit or approval | Yes | Approved, cancelled |
| Approved | Confirmed | Yes | Completed, cancelled, no-show |
| Completed | Service done | Yes, as a record | — |
| Cancelled | By client or salon, or the deposit wasn't paid. The reason is saved | No | Pending, only if a late deposit arrives and the slot is still free |
| No-show | Client didn't come | No | — |

Rescheduling a booking keeps its current status and adds a line to its history. The existing "rescheduled" status is therefore kept only for old records.

### Walk-in

| Status | Meaning | Blocks time? | Can become |
|---|---|---|---|
| Waiting | On the list | No | Called, started, left |
| Called | It is their turn | No | Started, left, waiting again |
| Started | In the chair. A booking now exists | Yes, through the booking | — |
| Left | Went without a service, with a reason. This includes people who never joined the list | No | — |

Someone who can start at once goes straight to started. A client who books for later becomes a normal booking.

### Payment

| Status | Meaning |
|---|---|
| Pending | Waiting for a result |
| Successful | Money received |
| Failed, cancelled or expired | No money received |
| In review | Money received, but something doesn't match |
| Refunded | Fully returned. Part refunds are worked out from the refunds list |

**Rule:** a payment never moves from successful to failed.

---

## 9. Rules the database must enforce

| Rule | Protects against |
|---|---|
| No overlapping active entries per technician | Double booking |
| An entry ends after it starts | Broken calendars |
| Booking references are unique | Mixing up clients |
| M-Pesa receipt numbers are unique | Counting a payment twice |
| M-Pesa request numbers are unique | Applying a result to the wrong payment |
| Prices can't be negative, and payments must be above zero | Typing mistakes |
| One changed day per technician and date | Two sets of hours for one day |
| One salon rules row, with sensible limits | Deposits above the price, or a hold of no minutes |
| Notification keys are unique | Sending a message twice |
| A client phone is unique | Duplicate clients |
| A booking without a client must be a walk-in | Bookings nobody can be contacted about |
| A started walk-in has a booking, and each booking belongs to one walk-in at most | Counting a visit twice |
| A walk-in who left has a reason | Lost work that can't be explained |

Everything else, such as cancellation deadlines, is checked by the application because the owner can change it.

---

## 10. Finding things quickly

We keep fast look-ups for the questions asked most often:

| Question | Used by |
|---|---|
| What is in this technician's calendar on this day? | Slot list, calendar |
| Which bookings are waiting for approval? | Dashboard |
| Which unpaid holds have run out? | Worker |
| Which payments are still waiting? | Worker, review list |
| Which paid bookings have waited too long for approval? | Worker, dashboard |
| Which refunds are still due? | Dashboard, payments |
| Who has this phone number or booking reference? | Look-up |
| Which messages are due? | Worker |
| Who is waiting now, and in what order? | Waiting list |
| Which booked clients haven't arrived? | Today, waiting list, worker |
| What happened to this record? | Audit |

Add others only when a real query is slow.

---

## 11. Keeping and removing data

| Data | Kept for |
|---|---|
| Bookings, sales, payments, audit log | 7 years. **To confirm:** the research found support for only 5 |
| Allergy notes | Until the client withdraws consent, or no longer visits. The owner sets the period |
| A walk-in's name and phone, if they didn't agree to be saved | Until the end of that day. They are also removed from any SMS we sent. Phone numbers on payments stay with the financial records |
| The rest of a walk-in record | Same as bookings. It no longer says who the person was, and is what the owner's counts are made from (FR-WK-13) |
| Client identity after a deletion request | Replaced with anonymous details. Financial records stay |

---

## 12. Moving from today's database

Each step can be released and checked by itself. **Steps 1 to 5 are built** and wait to be run on the live database. Steps 6 and 7 belong to later releases.

| Step | What happens |
|---|---|
| 1 | Correct opening hours to mean Nairobi time. Check existing bookings first |
| 2 | Create technicians, with one default technician for old bookings |
| 3 | Turn each current booking into calendar entries |
| 4 | List overlaps. The owner decides who takes each one |
| 5 | Switch on the no-overlap rule |
| 6 | Turn each current payment into a sale with one payment |
| 7 | Remove the old technician text field once nothing uses it |

### Release 2 changes

| Step | What happens | Risk |
|---|---|---|
| 1 | Put back the overlap rule and the calendar check | Fails if bookings already overlap. Run the read-only check first |
| 2 | Add the salon rules with the first-draft values | None |
| 3 | Add the new technician, booking and time-off details | None. Old rows get safe defaults |
| 4 | Allow several payments per booking, and mark old ones as full price | Medium. Test on a copy |
| 5 | Add refunds and accepted policies | None |

### Release 3 changes for walk-ins

| Step | What happens | Risk |
|---|---|---|
| 1 | Check that the overlap rule is in the database | **Stop if it is missing.** Walk-ins depend on it |
| 2 | Allow a booking without a client, only for walk-ins | Medium. Every screen and message that expects a client must cope without one |
| 3 | Add the arrival and end times to bookings | Low. Old bookings stay empty, and only today's bookings are checked for lateness |
| 4 | Add the walk-in queue | None |
| 5 | Add the daily job that removes names and phones | Medium. It can't be undone, so test it on a copy |

**State:** built on 30 December 2026 as two new migrations. These changes must be added by hand-checked migrations that keep the overlap rule. See [section 4](#4-calendar-entries-the-no-double-booking-table).

**Take a backup and rehearse on a copy first.** A read-only check in the shared library lists bookings that overlap or fall outside opening hours. Step 5 fails if any overlap remains, which is what we want.
