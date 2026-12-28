# Design — Nailbook

**Version:** 2.0
**Last updated:** December 2026
**New here?** Read the [main README](../README.md) and the [Product Requirements](./PRODUCT_REQUIREMENTS.md) first.

This document covers how the website and staff app look and behave, and why. It has no code. Exact colours, sizes and fonts live in the web app's main stylesheet, `apps/web/src/index.css`, which is the source of truth for them.

Pictures of every screen are in `docs/screenshots`, in `mobile`, `tablet` and `desktop` folders. The design was **approved in December 2026**. Names, totals and commission rates in them are samples.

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

The visual style is called **Lacquer**. The design source is the Nailbook UI file in Figma.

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
| My booking | View, pay, move or cancel |
| Questions | Common questions about booking, paying and changes |

### Staff app

| Section | Purpose | State |
|---|---|---|
| Today, or My day for technicians | Today at a glance, and what needs attention | Built |
| Calendar | Technicians side by side | Built |
| Bookings | List, details and moving | Built |
| Clients | Details and history | Built. Preferences are new |
| Payments | Money received and the review list | Built |
| Settings | Hours, team, services, messages, alerts | Built. Salon rules are new |
| Walk-ins, checkout | Front desk work | New |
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
| 1. Services | Picks services and add-ons | Total price and time stay visible |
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
- **Needs attention:** bookings to approve, payments to review and low stock. It is hidden when empty.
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
| Moving a booking | Ask before saving. If the time is taken, it returns to where it was |
| No drag-only actions | Everything can also be done with buttons |

### Booking details

- Shows client, services, technician, time, payments and history.
- Shows only the actions that make sense for the current status.
- Calling the client takes one tap.
- Preferences are visible. An allergy note shows as a clear label, with details one tap away.

### Walk-ins

- Asks for as little as possible: services first, name if offered, phone optional.
- Shows who is free, and until when.
- If nobody is free, gives a waiting time to tell the client.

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

- Sent when a booking is approved, moved or cancelled, and as reminders. Email is an extra copy.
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
| Screen readers | Payment results and "time taken" messages are announced |
| Text size | Layouts still work when text is enlarged |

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

| Part | Who it is for | Built | Planned |
|---|---|---|---|
| Website | Clients | Home, questions, booking, my booking | Paying a deposit |
| Staff: every day | Everyone at the salon | Today, my day, calendar, bookings, moving, new booking | Walk-ins, checkout, closing the day, receipts |
| Staff: back office | Mostly the owner | Clients, payments, settings, team, services, notifications | Stock, commission, reports, tax invoices |
| Getting in | Staff | Log in, choose a password, set up a device, loading and offline | None |

### Website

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
| **State** | Built |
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
| **State** | Built |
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

Everything on one page before booking. Nothing is charged here yet.

| | |
|---|---|
| **State** | Built. Deposit lines and rules are planned (release 2) |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 5 |
| **Main actions** | Agree to details being kept and SMS about the booking, Book this time |
| **Other states** | Couldn't send, with nothing lost |
| **Picture** | `07-website-book-review` |

#### Book: pay the deposit

Pays the deposit by M-Pesa while the time is held.

| | |
|---|---|
| **State** | Planned (release 2) |
| **Who can open it** | Everyone |
| **Address** | `/book`, step 6 |
| **Main actions** | Pay, Try again |
| **Other states** | Payment cancelled; hold ran out |
| **Picture** | `08-website-book-pay`, `09-website-book-cancelled`, `10-website-book-expired` |

#### Book: done

Gives the reference and says the salon must still approve.

| | |
|---|---|
| **State** | Built. It says "Your time is kept"; "Deposit paid" is planned (release 2) |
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

The client checks the status, pays the full price once approved, moves or cancels.

| | |
|---|---|
| **State** | Built. Part-payment and the free-change deadline are planned (release 2) |
| **Who can open it** | The client, with reference and phone |
| **Address** | `/my-booking`, after finding it |
| **Main actions** | Pay with M-Pesa, Move it, Cancel it |
| **Other states** | Waiting for approval; check your phone; payment failed; payment being checked; paid; refunded; cancelled |
| **Picture** | `13-website-my-booking`, `14-website-my-booking-cancel` |

### Staff: every day

#### Today

The first screen for the owner and receptionist: today's numbers, who is in the chair, who is next and what needs a decision.

| | |
|---|---|
| **State** | Built. Walk-ins and low stock are planned (releases 3 and 4) |
| **Who can open it** | Owner and receptionist. The receptionist doesn't see money received, money to collect or payments to review |
| **Address** | `/admin/dashboard` |
| **Main actions** | Approve, open a booking, New booking |
| **Other states** | Nothing to approve; closed; offline |
| **Picture** | `16-staff-today` |

#### My day

A technician's own appointments and breaks. It never shows the salon's income.

| | |
|---|---|
| **State** | Built. Start and finish buttons and commission are planned (releases 3 and 4) |
| **Who can open it** | Technicians |
| **Address** | `/admin/dashboard` |
| **Main actions** | Open a booking |
| **Other states** | Nothing booked; login not linked to a technician |
| **Picture** | `18-staff-my-day` |

#### Calendar

One day with a column for each technician, showing bookings, clean-up time, breaks and time off. Phones show one technician at a time.

| | |
|---|---|
| **State** | Built. Drag to move is not planned |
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
| **State** | Built. Part refunds are planned (release 2) |
| **Who can open it** | Everyone on the staff. The owner and receptionist approve and record cash. Only the owner settles a payment in review or refunds. On a colleague's booking, technicians see the client's first name and no actions |
| **Address** | `/admin/bookings/…` |
| **Main actions** | Approve or reject, take payment, complete, no-show, move, change technician, cancel, add a note, call |
| **Other states** | Paid by a payment that needs checking; cancelled |
| **Picture** | `21-staff-booking`, `22-staff-booking-cancel` |

#### Move a booking

Picks a new time or technician. The old time is kept until the new one is saved.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/bookings/…/move` |
| **Main actions** | Pick a day, technician and time, Move booking |
| **Other states** | Time just taken; no free times |
| **Picture** | `27-staff-move` |

#### New booking

Staff book for someone who called or came in. The owner searches clients by name or phone. Technicians type the full phone number.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Everyone on the staff |
| **Address** | `/admin/bookings/new` |
| **Main actions** | Find or add the client, pick services, person and time, Save booking |
| **Other states** | Time just taken; no free times |
| **Picture** | No picture. It follows the walk-in screen, `23` |

#### Walk-in

Seats someone who has no booking, or gives a waiting time.

| | |
|---|---|
| **State** | Planned (release 3) |
| **Who can open it** | Everyone on the staff |
| **Address** | Not decided |
| **Main actions** | Start now, add to the queue |
| **Other states** | Nobody free |
| **Picture** | `23-staff-walk-in` |

#### Checkout

One bill for services, extras, products and tip.

| | |
|---|---|
| **State** | Planned (release 3) |
| **Who can open it** | Everyone on the staff |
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

What the client paid for, and how.

| | |
|---|---|
| **State** | Planned (release 3) |
| **Who can open it** | Everyone on the staff |
| **Address** | Not decided |
| **Main actions** | Send, print |
| **Other states** | None |
| **Picture** | `28-staff-receipt` |

### Staff: back office

#### Clients

Everyone who has booked, with visits and last visit.

| | |
|---|---|
| **State** | Built |
| **Who can open it** | Owner and technicians. Technicians see "My clients": people with a booking with them. The owner and receptionist can add one here. Only the owner sees what clients spent |
| **Address** | `/admin/customers` |
| **Main actions** | Search, Add client |
| **Other states** | Nothing found |
| **Picture** | `29-staff-clients` |

#### Client details

One client: contact details, visits and no-shows.

| | |
|---|---|
| **State** | Built. Allergy notes, preferences and data export are planned (release 5) |
| **Who can open it** | Owner, and technicians for their own clients. Only the owner sees spending and can edit or delete |
| **Address** | `/admin/customers/…` |
| **Main actions** | Call, Book again, Edit, Delete |
| **Other states** | No visits yet; can't be deleted while they have bookings |
| **Picture** | `30-staff-client` |

#### Payments

Money received and still to collect. Unpaid cancelled bookings are left out.

| | |
|---|---|
| **State** | Built. Refunds by amount and M-Pesa statement checks are planned (release 2) |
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
| **State** | Built. Salon rules, closed days and the SMS sender name are planned (release 2) |
| **Who can open it** | Owner. Everyone else sees only their own account and device |
| **Address** | `/admin/settings` |
| **Main actions** | Edit hours, add a person, a login or a service, change password, log out |
| **Other states** | Alerts blocked on this device |
| **Picture** | `35-staff-settings` |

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
| **State** | Built. Phone number and commission rate are planned (release 4) |
| **Who can open it** | Owner |
| **Address** | `/admin/settings/technicians/…` |
| **Main actions** | Save, add or remove time off |
| **Other states** | Lists bookings the change would affect; time off clashes with a booking |
| **Picture** | `39-staff-edit-technician` |

#### Edit service

Name, price, length, who does it, and whether clients can book it.

| | |
|---|---|
| **State** | Built. Clean-up time is 15 minutes for every service. Add-ons are planned (release 3) |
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
| **Other states** | See section 7 |
| **Picture** | `43-staff-states`, `17-staff-offline` |
