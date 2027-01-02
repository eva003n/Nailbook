# Design — Nailbook

**Version:** 2.0
**Last updated:** December 2026
**New here?** Read the [main README](../README.md) and the [Product Requirements](./PRODUCT_REQUIREMENTS.md) first.

This document covers how the website and staff app look and behave, and why. It has no code. Exact colours, sizes and fonts live in the web app's main stylesheet, `apps/web/src/index.css`, which is the source of truth for them.

Pictures of every screen are in `docs/screenshots`, in `mobile`, `tablet` and `desktop` folders. The design was **approved in December 2026**. Names, totals and commission rates in them are samples. The deposit, the time to pay and the cancellation rules are [first-draft values](./PRODUCT_REQUIREMENTS.md#7-salon-policies) that the owner can change.

**Find what you need**

| Question | Section |
|---|---|
| What do we aim for? | [1. Principles](#1-principles) |
| Which colours and fonts? | [2. Look and feel](#2-look-and-feel) |
| What pages are there? | [3. Finding your way around](#3-finding-your-way-around) |
| How does a client book? | [4. Booking on the website](#4-booking-on-the-website) |
| How do staff screens behave? | [5. Staff screens](#5-staff-screens) |
| Which words do we use, and how do errors look? | [6. Common behaviour](#6-common-behaviour) |
| What happens offline? | [7. Installing and working offline](#7-installing-and-working-offline) |
| Can everyone use it? | [8. Accessibility](#8-accessibility) |
| Is a design finished? | [9. Checking a design is ready](#9-checking-a-design-is-ready) |
| What does one page do, and is it built? | [10. Page guide](#10-page-guide) |

---

## 1. Principles

| Principle | What it means |
|---|---|
| **Clear first** | Each screen has one main action, in plain words |
| **Fast** | The owner can approve a booking in two taps |
| **Honest** | We never say "confirmed" or "paid" until it is true |
| **Status at a glance** | Time, booking status and payment status show without opening anything |
| **Forgiving** | Risky actions ask first. Mistakes don't wipe the form |
| **For everyone** | Works with one hand, in bright light, on a small phone, and with a screen reader |

---

## 2. Look and feel

The visual style is called **Lacquer**. The design source is the "Nailbook app redesign" design artifact.

| Element | Decision | Why |
|---|---|---|
| Main colour | Plum, with soft petal pinks | Feels like a nail salon without being childish |
| Background | Warm off-white | Easier on the eyes than pure white |
| Headings | Bricolage Grotesque | Gives the brand character |
| Other text | Figtree | Easy to read at small sizes |
| Fonts | Served by our own site | Faster, and no outside service sees visitors |
| Service categories | Nail-shaped colour swatches | Quick to recognise in a busy list |
| Icons | One icon family, Lucide | Consistent |
| Status colours | Green good, amber waiting, red problem, blue information | Familiar, and always with words |

New screens use the existing colours, sizes and components. Nobody adds a one-off colour.

---

## 3. Finding your way around

### Website

| Page | Purpose |
|---|---|
| Home | What the salon offers and its prices, with a clear "Book now" |
| Book | The booking steps |
| My booking | View, pay, reschedule or cancel |
| Questions | Common questions about booking, paying and changes |

### Staff app

| Section | Purpose | State |
|---|---|---|
| Today, or My day for technicians | Today at a glance, and what needs attention | Built |
| Calendar | Technicians side by side | Built |
| Bookings | List, details and rescheduling | Built |
| Clients | Details and history | Built. Preferences are new |
| Payments | Money received and the review list | Built |
| Settings | Hours, booking rules, team, services, messages, alerts | Built |
| Walk-ins | People who come without a booking | Built |
| Checkout | Front desk work | New |
| Stock, commission, reports | Back office | New |

Every page is described in the [page guide](#10-page-guide).

- **Phone:** a bottom bar with at most five items. Everything else is under "More".
- **Tablet and laptop:** a side menu.
- The back button always closes the top panel first.
- Technicians see only what they can use.

---

## 4. Booking on the website

The most important journey. Target: under 3 minutes.

| Step | The client | Design decisions |
|---|---|---|
| 1. Services | Picks services and add-ons, and says what is on their nails now | Total price and time stay visible. Any removal is added here, before a time is chosen |
| 2. Technician | Picks a person or "Anyone available" | "Anyone" comes first, because it offers the most times |
| 3. Time | Picks a day, then a time | Only free times are shown. Full days are marked. Times are grouped into morning, afternoon and evening |
| 4. Details | Gives name and phone, and email if they want a written copy | We say the phone number is used for SMS about the booking. Email is optional. Marketing consent is separate and unticked |
| 5. Review | Checks everything and accepts the rules | Shows price, deposit, balance and cancellation rules together |
| 6. Pay | Approves the M-Pesa prompt | Shows time left on the hold and what to do on the phone |
| 7. Done | Sees the reference and status | Says "Waiting for salon approval" until it is approved |

Going back never loses earlier choices.

### Protecting against double booking

| Situation | What the client sees |
|---|---|
| The time was just taken | "This time was just taken", the nearest free times, and all other choices kept |
| The button is pressed twice | One booking. The button shows it is working |
| The hold runs out | "We couldn't hold this time any longer", with a way to pick again |
| The connection drops | "Checking your booking", never a second attempt without checking |
| No connection | Booking is disabled, with a reason |

We never show a time as booked before the server confirms it.

### Payment messages

| Situation | What the client sees |
|---|---|
| Prompt sent | "Check your phone and enter your M-Pesa PIN" |
| Taking a while | "Still checking with M-Pesa. Please don't pay again" |
| Cancelled or not enough money | The reason in plain words, and "Try again" |
| Paid | The amount and receipt number |
| Paid after the slot was lost | "We received your money. The salon will contact you" |

---

## 5. Staff screens

### Dashboard

- **Today first:** next appointments, then what needs action, then totals.
- **Needs attention:** bookings to approve, payments to review, refunds due (owner only) and low stock. Paid bookings waiting too long come first. It is hidden when empty.
- Technicians see their own day. The owner sees everyone. The full calendar is open to both; [the PRD explains why](./PRODUCT_REQUIREMENTS.md#why-technicians-see-each-others-schedules).
- New bookings appear without refreshing.

### Calendar

| Decision | Detail |
|---|---|
| Layout on a laptop | One column per technician |
| Layout on a phone | One technician at a time, swipe to change |
| Clean-up time | Shown in a lighter shade after each booking |
| Breaks and days off | Clearly different from bookings |
| Unpaid holds | Dashed outline with the time left |
| Rescheduling a booking | Ask before saving. If the time is taken, it returns to where it was |
| No drag-only actions | Everything can also be done with buttons |

### Booking details

- Shows client, services, technician, time, payments and history.
- Shows only the actions that make sense for the current status.
- Calling the client takes one tap.
- Preferences are visible. An allergy note shows as a clear label, with details one tap away.
- Staff can confirm that the tools were cleaned, before starting. It shows who confirmed it and when, and is never filled in for them.
- A paid booking nobody has approved is marked urgent on the day of the visit, with a button to call the client.

### Walk-ins

The rules are in [the requirements](./PRODUCT_REQUIREMENTS.md#walk-ins).

- Asks for as little as possible: services and any old set to remove first, then name if offered. Phone is optional, and saving them as a client is a separate, unticked choice that needs a name and a phone number.
- If someone who gave no number wants to pay by M-Pesa, "Send M-Pesa prompt" asks which number to use. It stays with the payment only.
- Shows who is free and until when, and suggests who can start soonest without delaying a booking.
- If nobody is free, gives a waiting time to tell the client, and says who is ahead.
- Choosing someone other than the suggestion asks why, with one tap.
- The waiting list puts the person whose turn it is first, with one main button to start.
- Anyone who leaves is recorded with a reason, even if they never joined the list.
- A booked client who is late shows first under "Needs attention" on Today, and at the top of the waiting list, from 15 minutes. "They're here" records that they arrived and ends the reminder. It also shows on Today, My day and the booking page from 30 minutes before the visit. After a tap, the lists say "Here" and the booking page says since when. "Mark a no-show" appears only after 30, and the pop-up says what happens to the deposit and the chair. "Keep waiting" is the main button, because a no-show can't be undone.

### Checkout

- One bill, with the deposit already taken off.
- "Left to pay" is the largest number on the screen.
- Cash and M-Pesa can be combined.
- The tip is a separate, optional step and is never pre-selected.

### Closing the day

- Staff count the cash **before** seeing the expected amount, so the count is honest.
- Any difference needs a short note.

---

## 6. Common behaviour

| Topic | Decision |
|---|---|
| Loading | Grey shapes in the layout of the content, not a blank page |
| Empty screens | Say why they are empty and what to do next |
| Errors | Say what happened and how to fix it. No codes or jargon |
| Success | A short message that disappears by itself |
| Errors that need action | Stay until closed |
| Cancel, refund or delete | Always ask, naming the client and the effect |
| Panels | Slide up from the bottom on phones, centred on larger screens |
| Motion | Short and purposeful. Turned off for people who prefer less |

### Status words

Always use these words. Always pair the colour with text.

| Shown to people | Meaning |
|---|---|
| Waiting for deposit | The slot is held until the time runs out |
| Waiting for approval | The deposit is paid and the owner must decide |
| Confirmed | Approved |
| Completed | Service done |
| Cancelled | With the reason |
| No-show | The client didn't come |

Payment has its own label: **Unpaid**, **Deposit paid**, **Paid**, **In review** or **Refunded**.

### SMS to clients

- Sent when a deposit is paid, when a booking is approved, rescheduled or cancelled, and as reminders. Email is an extra copy.
- If only the technician changed, say who the new technician is. Don't say "rescheduled", because the time is the same and the client would be confused.
- Leave out the cancellation reason. Staff type it freely, so it may be private.
- Fit in one message of up to 160 plain characters, with no emoji. Longer ones cost more.
- Start with the salon's name, so it doesn't look like spam.
- Then the day, time and a short link to change or cancel.
- Don't ask people to reply, because messages sent from a business name usually can't receive replies.

### Writing style

- Short, friendly and direct. "Pick a time", not "Select preferred slot".
- Times look like "2:00 PM" and dates like "Thu 5 Jun".
- Money looks like "KSh 1,500".

---

## 7. Installing and working offline

| Situation | Decision |
|---|---|
| Suggesting installation | To staff only, never clients |
| iPhone | Step-by-step pictures, because there is no automatic prompt |
| Android | An install button when the browser offers one, plus step-by-step pictures |
| Description in the install window | "Run the salon's day from one place. See who is next, approve bookings, plan each technician's day, serve walk-ins in turn, and keep track of clients, deposits and M-Pesa payments." It names only what is built, so add checkout, stock, commission and reports when they work |
| Pictures in the install window | Today, Calendar, Bookings and Walk-ins, because they are built and show the daily work. Computers show the desktop pictures. Android phones and tablets show the phone ones, as Chrome has no separate tablet set. iPhone and iPad show none. They are cut from `docs/screenshots`, so replace them when those screens change. The app never saves the list of pictures for offline use, so new ones show after a release |
| After installing | Ask to allow alerts, explain why, then send a test |
| Alerts refused | Explain how to turn them on later. Don't keep asking |
| Offline | A banner says so and shows when the data was last updated |
| Offline actions | Disabled, with the reason. Saving changes for later could cause double bookings |
| Phone storage | Treated as temporary. Nothing exists only on a device |
| Updates | Install by themselves, but never in the middle of a form |
| Logging out | Clears saved client data from the device |
| Back online | The banner goes and the data refreshes |

---

## 8. Accessibility

| Decision | Detail |
|---|---|
| Contrast | Meets WCAG AA |
| Touch targets | At least 44 by 44 pixels |
| Colour | Never the only sign of status |
| Keyboard | Everything can be reached, and the focus is visible |
| Forms | Every field has a visible label, and errors sit beside the field |
| Phone numbers | The same field everywhere, as below |
| Screen readers | Payment results and "time taken" messages are announced |
| Text size | Layouts still work when text is enlarged |

### Phone number field

**State:** built, except in Edit technician and checkout, which have no phone field in the app yet. Picture: `66-phone-field`.

"+254" is fixed in front, so people type only the 9 digits after it. This is because a mistyped number means no M-Pesa prompt and no SMS.

- **Fixed for them:** a first 0 is dropped, a second country code is removed, and spaces are added. Typing or pasting 0712 345 678 still works.
- **Explained beside the field:** too few or too many digits, a number that doesn't start with 7 or 1, or a number from another country. The message shows when they leave the field, not while they are still typing.
- **Never cut short:** a number that is too long stays as typed, so nobody saves a wrong one without noticing.
- **Used on:** Your details, Find your booking, paying from My booking, New booking, the client form, Edit technician when its phone field is built, Walk-ins, the M-Pesa number pop-up, and checkout when it is built.
- **Shown the same way everywhere:** a saved number reads +254 712 345 678 on every screen, never 0712 345 678, so it matches what people typed. A number is never split across two lines.
- **Search boxes are different:** they also find names, so they have no "+254".

---

## 9. Checking a design is ready

- [ ] Works on a small phone, one-handed
- [ ] Has loading, empty, error and offline states
- [ ] Uses the agreed status words
- [ ] Never claims something is booked or paid too early
- [ ] Handles "this time was just taken"
- [ ] Works with a keyboard and a screen reader
- [ ] Works inside the browsers built into social media apps (website only)

---

## 10. Page guide

Every page in the design, in four parts. **Built** pages work today. **Planned** pages are designed but not started, and their menu items stay hidden until they work.

Each picture is in `docs/screenshots` under `mobile`, `tablet` and `desktop`. The pictures show the finished design, so a built page may leave out parts that belong to a later release. The **State** line says which.

| Part | Who it is for |
|---|---|
| [Website](#website-1) | Clients |
| [Staff: every day](#staff-every-day) | Everyone at the salon |
| [Staff: back office](#staff-back-office) | Mostly the owner |
| [Getting in](#getting-in) | Staff |

Each part starts with a list of its pages.

### Website

| Page | State |
|---|---|
| [Home](#home) | Built |
| [Questions](#questions) | Built |
| [Book: services](#book-services) | Built |
| [Book: technician](#book-technician) | Built |
| [Book: time](#book-time) | Built |
| [Book: details](#book-details) | Built |
| [Book: review](#book-review) | Built |
| [Book: pay the deposit](#book-pay-the-deposit) | Built |
| [Book: done](#book-done) | Built |
| [Find your booking](#find-your-booking) | Built |
| [Your booking](#your-booking) | Built |

#### Home

Shows what the salon offers and its prices, and leads to booking.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone |
| **Address** | `/` |
| **Main actions** | Book now, or tap a service to book it |
| **Other states** | Prices failed to load, with Try again |
| **Picture** | `01-website-home` |

#### Questions

Answers common questions about booking, paying, changes and personal details.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone |
| **Address** | `/faq` |
| **Main actions** | Read; go to Book now |
| **Other states** | None |
| **Picture** | `15-website-faq` |

#### Book: services

The client picks up to five services. The total price and time stay visible.

| | |
|---|---|
| **State** | Built. "What's on your nails now?", add-ons and how the salon cleans its tools are planned (release 3) and not drawn yet |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 1 |
| **Main actions** | Pick services, Choose technician |
| **Other states** | Loading; failed to load |
| **Picture** | `02-website-book` |

#### Book: technician

Shows only people who do all the chosen services. "Anyone available" is chosen to begin with.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 2 |
| **Main actions** | Pick a person, Choose a time |
| **Other states** | Nobody does all of the services in one visit |
| **Picture** | `03-website-book-technician` |

#### Book: time

Five days at a time, up to 30 days ahead, each marked Free, Full or Closed. Only free times appear.

| | |
|---|---|
| **State** | Built, with the suggested times first |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 3 |
| **Main actions** | Pick a day and a time, Earlier, Later |
| **Other states** | "This time was just taken", with details kept; no free times; failed to load |
| **Picture** | `04-website-book-time`, `05-website-book-taken` |

#### Book: details

Name and phone, plus email and a note if the client wants.

| | |
|---|---|
| **State** | Built. The choice to receive offers is planned with the consent records |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 4 |
| **Main actions** | Check booking |
| **Other states** | A message beside the field that needs fixing |
| **Picture** | `06-website-book-details` |

#### Book: review

Everything on one page before booking. With deposits on, it shows the deposit and the rules in the salon's own numbers.

| | |
|---|---|
| **State** | Built. The deposit lines and rules show only when deposits are on |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 5 |
| **Main actions** | Accept the rules, agree to details being kept and SMS about the booking, pay the deposit. Without deposits: Book this time |
| **Other states** | Couldn't send, with nothing lost |
| **Picture** | `07-website-book-review` |

#### Book: pay the deposit

Pays the deposit by M-Pesa while the time is held.

| | |
|---|---|
| **State** | Built. Skipped while deposits are off |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 6 |
| **Main actions** | Pay, Try again |
| **Other states** | Payment cancelled; payment being checked; hold ran out; money arrived too late |
| **Picture** | `08-website-book-pay`, `09-website-book-cancelled`, `10-website-book-expired` |

#### Book: done

Gives the reference and says the salon must still approve.

| | |
|---|---|
| **State** | Built. It says "Deposit paid", or "Your time is kept" when deposits are off |
| **Who can open it** | Everyone |
| **Address** | `/book`, after booking |
| **Main actions** | Open my booking, Book another visit |
| **Other states** | None |
| **Picture** | `11-website-book-done` |

#### Find your booking

Opens a booking with its reference and the phone number used. No account needed.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone |
| **Address** | `/my-booking` |
| **Main actions** | Open my booking |
| **Other states** | Not found; wrong phone number |
| **Picture** | `12-website-find-booking` |

#### Your booking

The client checks the status, pays the deposit or what is left, reschedules or cancels.

| | |
|---|---|
| **State** | Built. After the free-change deadline, "Reschedule it" gives way to "Call the salon" |
| **Who can open it** | The client, with reference and phone |
| **Address** | `/my-booking`, after finding it |
| **Main actions** | Pay with M-Pesa, Reschedule it, Cancel it |
| **Other states** | Waiting for approval; check your phone; payment failed; payment being checked; paid; refunded; cancelled |
| **Picture** | `13-website-my-booking`, `14-website-my-booking-cancel`, `54-website-my-booking-late` |

### Staff: every day

| Page | State |
|---|---|
| [Today](#today) | Built |
| [My day](#my-day) | Built |
| [Calendar](#calendar-1) | Built |
| [Bookings](#bookings) | Built |
| [Booking details](#booking-details-1) | Built |
| [Reschedule a booking](#reschedule-a-booking) | Built |
| [New booking](#new-booking) | Built |
| [Walk-in](#walk-in) | Built |
| [Waiting list](#waiting-list) | Built |
| [Checkout](#checkout-1) | Planned (release 3) |
| [Closing the day](#closing-the-day-1) | Planned (release 3) |
| [Receipt](#receipt) | Planned (release 3) |
| [Sick-day cover](#sick-day-cover) | Built |
| [Running late](#running-late) | Built |
| [Ask for time off](#ask-for-time-off) | Built |

#### Today

The first screen for the owner and receptionist: today's numbers, who is in the chair, who is next and what needs a decision.

**"Technicians free" counts people, not chairs.** "1 of 2" means two technicians are at work now and one of them could take a client. Someone on a break, on time off or outside their hours isn't counted. A technician stays busy during clean-up and while waiting for a late client. It says "Closed" when nobody is working. Nobody types this number in: it follows the calendar. It used to say "Free chairs now", but the owner took that to mean real chairs, which are only counted for pedicures, in [Booking rules](#booking-rules). "Technicians free now" was too long for a tablet.

| | |
|---|---|
| **State** | Built, with urgent approvals, refunds due, late clients and walk-ins waiting. Low stock is planned (release 4) |
| **Who can open it** | Owner and receptionist. The receptionist doesn't see money received, money to collect or payments to review |
| **Address** | `/admin/dashboard` |
| **Main actions** | Approve, open a booking, New booking, call a late client, They're here |
| **Other states** | Nothing to approve; closed; offline; a booked client is late |
| **Picture** | `16-staff-today`, `61-staff-today-client-late`, `62-staff-today-arrivals` |

#### My day

A technician's own appointments and breaks. It never shows the salon's income.

| | |
|---|---|
| **State** | Built. Start and finish buttons and commission are planned (releases 3 and 4). See also [Ask for time off](#ask-for-time-off) and [Running late](#running-late) |
| **Who can open it** | Technicians |
| **Address** | `/admin/dashboard` |
| **Main actions** | Open a booking, They're here |
| **Other states** | Nothing booked; login not linked to a technician |
| **Picture** | `18-staff-my-day`, `63-staff-my-day-arrivals` |

#### Calendar

One day with a column for each technician, showing bookings, clean-up time, breaks and time off. Phones show one technician at a time.

| | |
|---|---|
| **State** | Built. Drag to reschedule is not planned. See also [Sick-day cover](#sick-day-cover) |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/calendar` |
| **Main actions** | Change day, open a booking, New booking |
| **Other states** | Closed day; nobody on the team yet |
| **Picture** | `19-staff-calendar` |

#### Bookings

Every booking, to search by client, phone or reference.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/bookings` |
| **Main actions** | Search, filter by today, upcoming, waiting, past or cancelled |
| **Other states** | Nothing found |
| **Picture** | `20-staff-bookings` |

#### Booking details

One visit: client, services, payment, messages and history.

| | |
|---|---|
| **State** | Built. Part refunds (release 2) and the tools-cleaned check (release 3) are planned. The check is not drawn yet |
| **Who can open it** | Everyone on the staff. The owner and receptionist approve and record cash. Only the owner settles a payment in review or refunds. On a colleague's booking, technicians see the client's first name and no actions |
| **Address** | `/admin/bookings/…` |
| **Main actions** | Approve or reject, They're here, take payment, complete, no-show, reschedule, change technician, cancel, add a note, call |
| **Other states** | Paid by a payment that needs checking; cancelled; a walk-in without a phone number |
| **Picture** | `21-staff-booking`, `22-staff-booking-cancel`, `64-staff-booking-arrival`, `65-staff-booking-mpesa-number` |

#### Reschedule a booking

Picks a new time or technician. The old time is kept until the new one is saved.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/bookings/…/reschedule` |
| **Main actions** | Pick a day, technician and time, Reschedule booking |
| **Other states** | Time just taken; no free times |
| **Picture** | `27-staff-reschedule` |

#### New booking

Staff book for someone who called or came in. The owner and receptionist search clients by name or phone. Technicians type the full phone number.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/bookings/new` |
| **Main actions** | Find or add the client, pick services, person and time, Save booking |
| **Other states** | Time just taken; no free times |
| **Picture** | No picture. It follows the walk-in screen, `23` |

#### Walk-in

Starts someone who has no booking, or gives a waiting time.

| | |
|---|---|
| **State** | Built. "Book for later" opens [New booking](#new-booking) |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/walk-ins` |
| **Main actions** | Start now, add to the waiting list, they didn't stay |
| **Other states** | Nobody free yet; someone free now; choosing someone else; no time left today; offline |
| **Picture** | `23-staff-walk-in`, `55-staff-walk-in-start`, `56-staff-walk-in-choose-other` |

#### Waiting list

Who is waiting, whose turn it is, and whether a late client's chair may soon be free.

| | |
|---|---|
| **State** | Built. "Check out" opens the booking, where payment is taken until the checkout screen is built |
| **Who can open it** | Everyone on the staff. Technicians see only the first name of a colleague's client, and can mark a no-show only on their own bookings |
| **Address** | `/admin/walk-ins?tab=waiting` |
| **Main actions** | Start, Send SMS, They left, Call a late client, They're here, Mark a no-show |
| **Other states** | Nobody waiting; someone called with no answer; a booked client is late; offline |
| **Picture** | `57-staff-waiting-list`, `58-staff-walk-in-left`, `59-staff-client-late`, `60-staff-client-no-show` |

#### Checkout

One bill for services, extras, products and tip.

| | |
|---|---|
| **State** | Planned (release 3) |
| **Who can open it** | Everyone on the staff. Technicians can send an M-Pesa prompt for their own bookings, but only the owner and receptionist take cash |
| **Address** | Not decided |
| **Main actions** | Add items, take cash or M-Pesa |
| **Other states** | Prompt sent; part paid |
| **Picture** | `24-staff-checkout` |

#### Closing the day

Checks the cash counted against the cash expected.

| | |
|---|---|
| **State** | Planned (release 3) |
| **Who can open it** | Owner |
| **Address** | Not decided |
| **Main actions** | Enter the count, explain a difference |
| **Other states** | Matches; short; over |
| **Picture** | `25-staff-day-close`, `26-staff-day-close-result` |

#### Receipt

What the client paid for, and how. It mentions tool cleaning only if staff confirmed it.

| | |
|---|---|
| **State** | Planned (release 3). The cleaning line is not drawn yet |
| **Who can open it** | Everyone on the staff |
| **Address** | Not decided |
| **Main actions** | Send, print |
| **Other states** | None |
| **Picture** | `28-staff-receipt` |

#### Sick-day cover

Someone is off at short notice. It lists their bookings and who is free to take each one at the same time, so no client is forgotten.

| | |
|---|---|
| **State** | Built (release 2) |
| **Who can open it** | Owner and receptionist. Only the owner can mark someone off sick or back at work |
| **Address** | `/admin/technicians/…/cover` |
| **Main actions** | Give to a colleague, reschedule, call the client |
| **Other states** | Nobody is free; all covered; nothing to cover |
| **Picture** | `52-staff-sick-cover` |

#### Running late

Texts one client that their visit starts late. The booking time doesn't change, so the calendar stays right.

| | |
|---|---|
| **State** | Built (release 2). Opens over a booking or My day |
| **Who can open it** | Everyone who can open the booking |
| **Address** | `/admin/bookings/…` |
| **Main actions** | Choose 10, 15, 20 or 30 minutes, send the SMS |
| **Other states** | Couldn't send: call the client instead |
| **Picture** | `53-staff-running-late` |

#### Ask for time off

A technician asks for leave, sick time or other time off, and sees the owner's answer and the leave days left.

| | |
|---|---|
| **State** | Built (release 2) |
| **Who can open it** | Technicians with a login linked to their name |
| **Address** | `/admin/time-off` |
| **Main actions** | Send to the owner, withdraw |
| **Other states** | Waiting; approved; not approved, with the reason; login not linked |
| **Picture** | `51-staff-ask-time-off` |

### Staff: back office

| Page | State |
|---|---|
| [Clients](#clients) | Built |
| [Client details](#client-details) | Built |
| [Payments](#payments) | Built |
| [Stock](#stock) | Planned (release 4) |
| [Commission](#commission) | Planned (release 4) |
| [Reports and tax invoices](#reports-and-tax-invoices) | Planned (release 5) |
| [Settings](#settings) | Built |
| [Booking rules](#booking-rules) | Built |
| [Logins](#logins) | Built |
| [Edit technician](#edit-technician) | Built |
| [Change one day](#change-one-day) | Built |
| [Edit service](#edit-service) | Built |
| [Notifications](#notifications) | Built |
| [More](#more) | Built |

#### Clients

Everyone who has booked, with visits and last visit.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff. Technicians see "My clients": people with a booking with them. The owner and receptionist can add one here. Only the owner sees what clients spent |
| **Address** | `/admin/customers` |
| **Main actions** | Search, Add client |
| **Other states** | Nothing found |
| **Picture** | `29-staff-clients` |

#### Client details

One client: contact details, visits and no-shows.

| | |
|---|---|
| **State** | Built. Allergy notes, preferences and data export are planned (release 5) |
| **Who can open it** | Owner and receptionist, and technicians for their own clients. The owner and receptionist can edit. Only the owner sees spending and can delete |
| **Address** | `/admin/customers/…` |
| **Main actions** | Call, Book again, Edit, Delete |
| **Other states** | No visits yet; can't be deleted while they have bookings |
| **Picture** | `30-staff-client` |

#### Payments

Money received and still to collect. Unpaid cancelled bookings are left out.

| | |
|---|---|
| **State** | Built. It includes the list of refunds due. Refunds by amount and M-Pesa statement checks are planned (release 2) |
| **Who can open it** | Owner |
| **Address** | `/admin/payments` |
| **Main actions** | Search, filter, open the booking, check a payment in review |
| **Other states** | Nothing here; payments to review |
| **Picture** | `31-staff-payments` |

#### Stock

What is on the shelf and what is running low.

| | |
|---|---|
| **State** | Planned (release 4) |
| **Who can open it** | Owner |
| **Address** | Not decided |
| **Main actions** | Receive stock, count stock |
| **Other states** | Low; expired |
| **Picture** | `32-staff-stock`, `38-staff-stock-in` |

#### Commission

What each technician earned.

| | |
|---|---|
| **State** | Planned (release 4) |
| **Who can open it** | Owner, and each technician for their own |
| **Address** | Not decided |
| **Main actions** | Choose a period, mark as paid out |
| **Other states** | Nothing earned yet |
| **Picture** | `33-staff-commission` |

#### Reports and tax invoices

How the salon is doing, and any sale without an eTIMS invoice.

| | |
|---|---|
| **State** | Planned (release 5) |
| **Who can open it** | Owner |
| **Address** | Not decided |
| **Main actions** | Choose a period, download |
| **Other states** | Missing invoices |
| **Picture** | `34-staff-reports` |

#### Settings

Opening hours, team, logins, services, messages, alerts, password and colours.

| | |
|---|---|
| **State** | Built. Closed days and the SMS sender name are planned (release 2) |
| **Who can open it** | Owner. Everyone else sees only their own account and device |
| **Address** | `/admin/settings` |
| **Main actions** | Edit hours, add a person, a login or a service, change password, log out |
| **Other states** | Alerts blocked on this device |
| **Picture** | `35-staff-settings` |

#### Booking rules

The numbers behind online booking: deposit, free cancellation, notice, clean-up, pedicure chairs and leave days. They were assumptions, so the owner can change them without a developer.

**The two switches save as soon as they are flipped,** and a message confirms it. The numbers need **Save rules**, because a half-typed number must not count. The switches used to wait for Save rules too, so the owner turned deposits off, didn't press it, and clients were still asked to pay (1 January 2027).

**Clients see a change straight away.** The website asks for the rules again when a page opens, when the client comes back to it, and before they check their booking. If the rules changed, they must accept them again. Bookings already made keep the rules the client accepted.

| | |
|---|---|
| **State** | Built (release 2) |
| **Who can open it** | Owner |
| **Address** | `/admin/settings/rules` |
| **Main actions** | Save rules, turn deposits on or off |
| **Other states** | A number outside its limits |
| **Picture** | `49-staff-booking-rules` |

#### Logins

Who can log in: add someone, send their one-time link, and turn a login off. Opens over Settings, or from a technician's page.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Owner |
| **Address** | `/admin/settings` |
| **Main actions** | Add a login, copy or share the link, change the email, make a new password link, turn the login off or on |
| **Other states** | Hasn't chosen a password yet; turned off; email already used; every technician has a login |
| **Picture** | `44-staff-add-login`, `45-staff-login-link`, `46-staff-manage-login` |

The link is shown once. Closing the page loses it on purpose, and a new one takes two taps.

#### Edit technician

Name shown to clients, login, services, working hours, lunch and time off.

| | |
|---|---|
| **State** | Built. Phone number and commission rate are planned (release 4). It includes answering time-off requests and the leave days left. See [Technicians and their calendar](./PRODUCT_REQUIREMENTS.md#technicians) |
| **Who can open it** | Owner |
| **Address** | `/admin/settings/technicians/…` |
| **Main actions** | Save, add or remove time off |
| **Other states** | Lists bookings the change would affect; time off clashes with a booking |
| **Picture** | `39-staff-edit-technician` |

#### Change one day

Different hours, an extra day, a day off or sick, for one date only. The normal week stays as it is.

| | |
|---|---|
| **State** | Built (release 2) |
| **Who can open it** | Owner |
| **Address** | `/admin/settings/technicians/…/day` |
| **Main actions** | Save this day, go back to usual hours |
| **Other states** | Lists bookings that no longer fit, and saves only after a second press |
| **Picture** | `50-staff-change-one-day` |

#### Edit service

Name, price, length, who does it, and whether clients can book it.

| | |
|---|---|
| **State** | Built. Clean-up time is 15 minutes for every service. The service times shown are samples, see [Service times and slots](./PRODUCT_REQUIREMENTS.md#starting-time-for-each-service). Add-ons are planned (release 3) |
| **Who can open it** | Owner |
| **Address** | `/admin/settings/services/…` |
| **Main actions** | Save, hide from the website, delete |
| **Other states** | Lists bookings the change would affect |
| **Picture** | `40-staff-edit-service` |

#### Notifications

What happened, and messages to clients that were not sent.

| | |
|---|---|
| **State** | Built. Stock alerts are planned (release 4) |
| **Who can open it** | Everyone on the staff. The owner and receptionist also see messages that failed |
| **Address** | `/admin/notifications` |
| **Main actions** | Open, mark all as read, send again, call the client |
| **Other states** | Nothing new |
| **Picture** | `36-staff-notifications` |

#### More

Everything that does not fit in the phone bar.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/more` |
| **Main actions** | Open a page |
| **Other states** | None |
| **Picture** | `37-staff-more`, phones only |

### Getting in

| Page | State |
|---|---|
| [Choose a password](#choose-a-password) | Built |
| [Log in](#log-in) | Built |
| [Set up this device](#set-up-this-device) | Built |
| [Loading, empty, error and offline](#loading-empty-error-and-offline) | Built |

#### Choose a password

Opened from a one-time link, for a first or forgotten password. Saving it logs the person in.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Anyone with a link that still works |
| **Address** | `/admin/set-password#…` |
| **Main actions** | Save and log in |
| **Other states** | Link used, expired or replaced; password too short; the two passwords differ |
| **Picture** | `47-staff-set-password`, `48-staff-link-expired` |

#### Log in

The way into the staff app.

| | |
|---|---|
| **State** | Built. For a forgotten password, it says to ask the owner for a new link |
| **Who can open it** | Salon staff |
| **Address** | `/admin/login` |
| **Main actions** | Log in, show the password |
| **Other states** | Wrong email or password; too many tries |
| **Picture** | `41-staff-login` |

#### Set up this device

Puts Nailbook on the home screen and turns on alerts.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/settings/device` |
| **Main actions** | Install, turn on alerts |
| **Other states** | Already installed; alerts blocked; browser can't show alerts |
| **Picture** | `42-staff-install` |

#### Loading, empty, error and offline

The same look everywhere when there is nothing to show yet. Offline, saved information can be read but not changed.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | Any staff page |
| **Main actions** | Try again |
| **Other states** | See [Installing and working offline](#7-installing-and-working-offline) |
| **Picture** | `43-staff-states`, `17-staff-offline` |
