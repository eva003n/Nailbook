# Research — Nailbook

**Last updated:** 30 December 2026

The facts behind our decisions: Kenyan nail salons, competitors, M-Pesa, tax and privacy. **This is research, not a spec.** Where it disagrees with [the requirements](./PRODUCT_REQUIREMENTS.md), the requirements win. It is not legal or tax advice.

**Scope:** one owner-led nail salon in Kenya with salaried technicians. Booth rental and card payments are out of scope.

**Find what you need**

| Topic | Section |
|---|---|
| The main findings, and what we did about them | [1. Summary](#1-summary) |
| What other systems do | [2. What a complete system needs](#2-what-a-complete-system-needs) and [3. Kenyan competitors](#3-kenyan-competitors) |
| People who do nails | [4. Technicians](#4-technicians) and [5. Pay and commission](#5-pay-and-commission) |
| The calendar | [6. Service times and slots](#6-service-times-and-slots) and [7. Walk-ins](#7-walk-ins) |
| Clients | [8. Deposits and no-shows](#8-deposits-and-no-shows) and [9. SMS to clients](#9-sms-to-clients) |
| Money and products | [10. M-Pesa payments](#10-m-pesa-payments) and [11. Stock](#11-stock) |
| The law | [12. Tax and privacy rules](#12-tax-and-privacy-rules) |
| Running the business | [13. Reports](#13-reports) and [14. App and connection](#14-app-and-connection) |
| Technical notes from December 2026 | [15. How to store the data](#15-how-to-store-the-data), [16. Problems found in the code](#16-problems-found-in-the-code) and [17. Recommended build order](#17-recommended-build-order) |
| What we still don't know | [18. Decisions for the owner](#18-decisions-for-the-owner) and [19. Still to verify](#19-still-to-verify) |
| Older notes and learning links | [Appendix](#appendix-earlier-notes) |

**How sure each claim is**

| Tag | Meaning |
|---|---|
| **[P]** | Read on the primary source (KRA, ODPC, European Commission, Apple) |
| **[S]** | Secondary source: news, consultancy, vendor or open-source project |
| **[C]** | Checked in this repository's code |
| **[R]** | Recommendation or inference, not a sourced fact |

Notes about our own app describe it **on the date given**, and much has been built since. For what exists today, see [the database design](./DATABASE_DESIGN.md) and [the page guide](./UI_UX_SPECIFICATION.md#10-page-guide). `BOOKING_WORKFLOW.md`, `PAYMENT_WORKFLOW.md`, `SECURITY.md` and ADRs are older documents that were removed. They are in git history.

---

## 1. Summary

| Finding | What we did about it |
|---|---|
| **Paid bookings might not have been recorded.** On 26 December, prompts could be sent only for approved bookings, but results were ignored unless the booking was completed or a no-show ([details](#16-problems-found-in-the-code)) | Payments are now recorded [whatever the booking's status](./DATABASE_DESIGN.md#6-payment-rules) |
| **The biggest missing piece was the technician.** The system treated the salon as one chair, so a 3-chair salon could take only one booking at a time | Each technician now has [their own calendar](./PRODUCT_REQUIREMENTS.md#technicians) |
| **Payment needs a ledger, not one payment per booking.** Deposits, balances, split payments, tips, refunds and retail sales didn't fit | A booking can have several payments. Bills that mix cash and M-Pesa come in release 3 |
| **Service times were wrong.** Every service was set to 2 hours, even a soak-off | [First-draft times](./PRODUCT_REQUIREMENTS.md#starting-time-for-each-service), to replace with timings from the salon |
| **Two Kenyan beauty businesses ask for a 50% deposit** | Our deposit went from 25% to 50%. It is still only two businesses |
| **Tax invoicing applies to small salons too.** KRA says everyone in business must be on eTIMS, not only VAT-registered businesses. WebpinnPOS says it doesn't support it yet, and no other competitor reviewed mentions it on the pages read | Planned for release 5. [PR-03](./PROPOSALS.md#pr-03-record-etims-invoice-numbers-at-checkout) suggests an earlier first step |

---

## 2. What a complete system needs

The last column is what our app had on **26 December 2026** **[C]**. Technicians, deposits and other parts were built after that.

| Area | What it must do | Status then |
|---|---|---|
| Online booking | Services, slots, booking reference, look-up by reference and phone | Built |
| Add-ons | Extras that change price and duration (nail art, French tips, removal) | Missing; only separate services |
| Technicians | Own calendar, skills, shifts, breaks, days off | Missing; `stylist` is free text |
| Walk-ins | Queue, wait estimate, next available technician | Missing |
| Deposits | Part-payment that holds the slot | Missing; always charges the full price |
| Checkout (POS) | Services + products, discounts, tips, split payment, receipt | Missing; only "mark as paid" |
| Cash control | Opening float, cash count, end-of-day differences | Missing |
| Stock | Quantities, usage, low-stock alerts, expiry | Missing |
| Commission and tips | Rules, monthly statement per technician | Missing |
| Client records | History, preferences, allergies, photos | Partial: history and notes only |
| Reminders | 24-hour and 1-hour messages, replies to cancel or reschedule | Specified; check end to end |
| Reports | Revenue, no-shows, technician and service performance | Partial: dashboard totals |
| Tax invoices | eTIMS invoice per sale | Missing |
| Privacy | Consent, export, deletion, breach process | Partial |

---

## 3. Kenyan competitors

### Prices and main features

All features and prices are the vendors' own claims **[S]**. "—" means not mentioned on the page read, not that it doesn't exist.

| Product | Price per month | Deposits | POS | Stock | Commission | Tips |
|---|---|---|---|---|---|---|
| [Podium](https://podium.co.ke/) | KSh 4,500–8,500 | — | Yes | Yes | Yes | Yes |
| [Miali](https://www.miali.app/ke) | KSh 0–1,495, plus KSh 10 per confirmed online booking | Paid plans | — | — | [Estimates only](https://www.miali.app/solutions/nail-salons) | — |
| [Mauzify](https://www.mauzify.co.ke/) | KSh 0–4,999 | Coming soon | — | — | — | — |
| [DMly](https://dmly.io/ke/salons/) | In USD, not on page | Yes, 1–99% per service | — | — | — | — |
| [Styled By Us](https://styledbyus.co.ke/blog/introducing-styled-by-us) | Not stated | Yes | — | Yes | Yes | — |
| [WebpinnPOS](https://webpinnpos.com/blog/nail-salon-booking-system-kenya) | Not on page | Yes | Partial | — | — | — |

**What this means [R]:**

- Podium has the closest full feature set, but its page doesn't describe booking deposits.
- Nobody reviewed offers eTIMS or mentions split payment, so those are possible ways to stand out. [WebpinnPOS](https://webpinnpos.com/pricing) says it doesn't support eTIMS yet, and lists a partial offline mode.
- Useful ideas to copy: Miali releases a slot if the deposit isn't paid within 1 hour, Styled By Us uses a 15-minute grace period for lateness, and DMly fills cancelled slots from a waitlist.

### Features each competitor pitches for nail salons, and why

Read on the vendors' own pages on 29 December 2026 **[S]**. These are marketing claims, not proof that a feature works. The reasons are the vendors' own. Hair, barber and spa features are left out.

#### WebpinnPOS

Source: [nail salon guide](https://webpinnpos.com/blog/nail-salon-booking-system-kenya)

| Feature | Why it exists |
|---|---|
| Calendar per technician | Technicians have different skills. Clients pick a favourite or the next free slot |
| Add-ons at booking | Much of a nail salon's income is extras such as art per finger, French tips and extra length. Slot time and price adjust, so there are no surprises or under-quoting |
| M-Pesa deposit | A missed 90-minute gel appointment can't be resold at short notice, and the technician sits idle |
| SMS reminders | It says forgetting is the biggest cause of no-shows not related to price |
| Shareable link | Clients book from Instagram or WhatsApp without an app |
| Booking reports | Show which technicians and services are most in demand |

#### Miali

Source: [nail salon page](https://www.miali.app/solutions/nail-salons), [Kenya page](https://www.miali.app/ke)

| Feature | Why it exists |
|---|---|
| Walk-ins and bookings on one calendar | Bookings fill the morning and walk-ins arrive all afternoon, so everyone sees what's coming |
| Refill reminders | It learns each client's usual gap, such as 3 weeks, and prompts a rebooking before the gel lifts |
| Digital punch card | "After 5 gel sets, the next one is free" rewards regulars, and can't be lost like paper |
| Photos per service, plus client inspiration photos | The technician knows the look before the client sits down |
| Time and price per service | Manicures, pedicures and acrylics take different times. Clients can book two together |
| Technician hours and commission estimates | Show what each technician brought in and roughly earned. It doesn't run payroll |
| Deposit, with the slot released after 1 hour | Unpaid bookings don't block the chair |
| Bring-a-friend discount | Word of mouth brings in much of the business |

#### Mauzify

Source: [nail studio page](https://www.mauzify.co.ke/nail-booking-software)

| Feature | Why it exists |
|---|---|
| Price and duration per set (classic, gel, acrylic, BIAB) | Clients book the right appointment, so the studio stops running over |
| One booking link | Ends evenings lost to "is this slot still free?" messages |
| Automatic slot locking | Two clients can't take the same time |
| M-Pesa deposit (coming soon) | It says deposits remove most weekend no-shows |

#### Styled By Us

Source: [introduction](https://styledbyus.co.ke/blog/introducing-styled-by-us)

| Feature | Why it exists |
|---|---|
| 15-minute grace period plus deposit | Clients arrive 45 minutes late for builder gel or chrome art |
| WhatsApp booking assistant | A technician with builder gel on their hands can't reply, so the client books elsewhere |
| Automatic M-Pesa prompt | Asking for a deposit by hand feels awkward and distrustful |
| Calendar per staff member | Prevents clashes and confusion over whose turn it is |
| Commission per technician | Prevents month-end pay disputes |
| Stock updated after each service | Tracks use of products such as builder gel pots |

#### DMly

Source: [salon page](https://dmly.io/ke/salons/), which has a short "nail and lash bars" section

| Feature | Why it exists |
|---|---|
| Waitlist | Nail bars have many short slots, and this helps fill cancelled ones |
| Deposit set per service | Long services can require one while short ones stay deposit-free |
| Automatic replies in chat | Clients who ask at 11pm book with whoever answers first |
| Rebooking nudges | Without one, regulars drift to the salon next door |
| Review request after the visit | Happy clients get a Google link. Unhappy ones can reach a manager privately |

#### Podium

Source: [home page](https://podium.co.ke/), general beauty with no nail-specific pitch

| Feature | Why it exists |
|---|---|
| Stock levels and reorder alerts | Avoid running out (its example is gel polish) or losing stock unexplained |
| Live view of every chair | Shows who is serving whom, from walk-in to checkout |
| Technician earnings wallet | Staff see commission, tips and advances, so they stop asking what they are owed |
| M-Pesa, card and cash together | Each payment is linked to a service, so there is less reconciling |
| Profit per service | Shows what is left after product cost and commission |

#### What matters most for a nail salon [R]

- **Basics most of them share:** technician calendars, accurate service times, deposits, reminders and a booking link.
- **Most nail-specific:** add-ons that change time and price, refill reminders, inspiration photos, and walk-ins on the same calendar.
- **For running a team:** commission, stock and reports.

Prim, quoted in the appendix, isn't listed because two searches on 29 December 2026 didn't find its site.

### Problems competitors leave unsolved

Checked on the six competitors' public pages on 29 December 2026. A gap means no mention was found, not proof that the feature is missing.

| Problem | What competitors offer | What Nailbook could include | Evidence |
|---|---|---|---|
| Clients fear dirty tools | No mention | A "tools cleaned" check before each client, shown on the booking page and receipt | [Citizen Digital](https://www.citizen.digital/article/shared-unsterilized-clippers-the-health-risks-facing-nairobi-women-in-nail-parlors-n369919) reports shared, unsterilised tools and infections **[S]** |
| Old sets need removing first, which takes extra time | Only WebpinnPOS clearly describes add-ons that change time and price. None mentions removal | Ask "What's on your nails now?", then add removal time and price | **[R]** |
| Chips and lifting cause arguments over free repairs | No mention | A repair policy, a short repair booking, and a record of who did the original set | **[R]** |
| A manicure and pedicure back to back take too long | Miali books both together, but doesn't say two technicians can work at once | A "two technicians, finish sooner" option | **[R]** |
| Late, wrong or unmatched M-Pesa payments | Several confirm normal payments automatically. None explains the exceptions | A review list, so no payment is lost | **[R]** |
| Clients show edited M-Pesa messages | Miali has the owner check codes by hand. Podium matches prompts automatically | Staff trust only "Paid" in Nailbook, never a screenshot | [Business Today](https://businesstoday.co.ke/exposed-lipa-na-m-pesa-trick-being-used-to-con-businesses) describes the trick **[S]** |
| Tax invoices | WebpinnPOS says "not yet". No mention from the others | An invoice number on each sale and a "missing invoice" list | [KRA rule](#tax) **[P]** |

**How to use this [R]:**

- **Lead with trust:** no double bookings, no lost payments and visibly clean tools. Mauzify also claims to block double bookings, so that alone isn't unique.
- **Test first:** repairs and two-technician visits are judgement, not evidence. Ask 5–10 clients and technicians before building them. Removal is also judgement, but the owner has approved it.
- **The hygiene check helps only if staff really do it.** A false claim would damage trust.
- **Not advantages:** deposits, reminders, technician calendars and refill nudges, because several competitors have them. Miali also offers allergy notes, end-of-day takings and running-late messages.
- **Don't compete on** AI chat, loyalty points, several branches or lowest price. DMly, Miali and Podium already cover these.

**Decided on 29 December 2026:** the owner approved the removal question and the hygiene check, now FR-BK-15 and FR-HY-01 to 03 in [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md). Invoice numbers at checkout, repairs and two-technician visits [stay proposals](./PROPOSALS.md#open-proposals) until interviews are done.

---

## 4. Technicians

### The technician's journey, from hiring to leaving

**Researched:** 29 December 2026.

**The missing piece [R]:** our documents treat a technician as *a calendar with skills*. The salon experiences a technician as *a person with an agreement*. The agreement says what they do, when they work, what they earn and what happens when plans change. The calendar and the commission should both follow from it.

```mermaid
flowchart LR
    A[1. Hire and try out] --> B[2. Agree the terms]
    B --> C[3. Set up in Nailbook]
    C --> D[4. Learn the salon's way]
    D --> E[5. Work the day]
    E --> F[6. Earn]
    F --> G[7. Get paid]
    G --> E
    G --> H[8. Grow, or leave]
```

| Stage | What happens in the salon | What our documents covered then | What was missing then |
|---|---|---|---|
| 1. Hire and try out | The owner tests their work | Nothing | Probably nothing to build. A paper checklist is enough |
| 2. Agree the terms | Pay, hours, days off, who buys products | One commission rate per person | How they are paid, start date, trial end date, and what commission is worked out on |
| 3. Set up | Name, login, services, hours | Covered and built | Nothing |
| 4. Learn the salon's way | They are already trained, and learn how this salon works | A service is either ticked or not | Nothing. **The salon has no junior technicians** |
| 5. Work the day | They arrive, run late, fall sick or swap a day | A normal week, breaks and time off that the owner adds | One-off changes to a day, asking for time off, and what happens to bookings when someone is sick this morning |
| 6. Earn | Each finished service adds to their pay | Commission on completed, paid services | A running figure they can trust, and rules for the hard cases below |
| 7. Get paid | Salary, commission and tips, less any advance | "Mark as paid" in the design only | Advances, a locked month and a statement they can keep |
| 8. Grow, or leave | New skills and a better rate, or a last day | Their login is turned off and history stays | A last working day, their future bookings, and final pay |

### Readiness and speed

- Training guides describe a new technician watching first, then practising on staff, and serving clients only once the owner is satisfied ([NAILS Magazine](https://www.nailsmag.com/392575/on-the-job-staff-training)) **[S]**.
- One American salon writes each technician's own time for a service beside their name in the appointment book ([NAILS Magazine](https://www.nailsmag.com/article/92717/Turning-Walk-ins)) **[S]**.
- Booksy lets a salon give a junior and a senior different times and prices for the same service ([Salon Today](https://www.salontoday.com/articles/booksy-launches-innovative-service-variants-feature-to-help-beauty-businesses-customize-appointments)) **[S]**.
- **We don't need this [R].** The owner confirmed on 29 December 2026 that the salon has no junior technicians, so each service has one planned time for everyone.
- Kenya has official trade tests, run by [NITA](https://nita.go.ke/our-services/trade-testing.html) **[S]**. A certificate shows training, not that someone is ready for a service in this salon.

### What Kenyan law expects

Read on a legal site that copies the Employment Act, not on Kenya Law itself, so all are **[S]**. The Act covers employees. Commission-only or daily workers may still count as employees, so ask an advocate.

| Rule | What it means for the salon |
|---|---|
| Work of three months or more needs a [written contract](https://www.sheriaplex.com/kenya-acts/1423-section-9-of-employment-act-cap-226-general-provision-of-contract-of-service) | Keep it on file. Nailbook doesn't need to write it |
| Probation is [up to six months](https://www.sheriaplex.com/kenya-acts/1456-section-42-of-employment-act-cap-226-termination-of-probationary-contracts), and can be extended once agreed | A trial end date is worth a reminder |
| At least [one rest day in seven](https://www.sheriaplex.com/kenya-acts/1441-section-27-of-employment-act-cap-226-hours-of-work) | Warn when a week has no day off |
| At least [21 working days of paid leave](https://www.sheriaplex.com/kenya-acts/1442-section-28-of-employment-act-cap-226-annual-leave) after each 12 months | Time off needs a type, and a count of days left |
| [Sick leave](https://www.sheriaplex.com/kenya-acts/1444-section-30-of-employment-act-cap-226-sick-leave) after two months: 7 days on full pay, then 7 on half pay, with a medical certificate | Record sick days apart from leave |
| A [written pay statement](https://www.sheriaplex.com/kenya-acts/1434-section-20-itemised-pay-statement), except for casual, piece-rate or short-term workers | The monthly statement could feed it |
| [Limits on deductions](https://www.sheriaplex.com/kenya-acts/1433-section-19-deduction-of-wages). Repaying a loan from the employer needs a written agreement | Never take money off pay automatically, such as for a repair or a cash shortage |
| A [certificate of service](https://www.sheriaplex.com/kenya-acts/1465-section-51-of-employment-act-cap-226-certificate-of-service) when someone leaves after four weeks or more | Start and end dates must be kept |

### What competitors offer technicians

Checked on the [competitor pages](#3-kenyan-competitors) we read. No mention isn't proof that something is missing.

| Need | Who offers it |
|---|---|
| Own hours and services | Mauzify, Miali and Styled By Us |
| Commission | Miali gives an estimate. Styled By Us and [Podium](https://podium.co.ke/) work it out as services finish |
| Staff see what they are owed, tips and advances | Podium, in its own staff app |
| Asking for time off, leave left, readiness for each service, sick-day cover, leaving the salon | No mention found |

### What Nailbook could include [R]

One-day changes, time off and sick-day cover are now [requirements](./PRODUCT_REQUIREMENTS.md#technicians). Pay and leaving the salon are still [open proposals](./PROPOSALS.md#open-proposals).

| Idea | Why | Priority |
|---|---|---|
| Changes to a single day, and asking for time off | The normal week is often wrong | High. Now FR-TS-06 to 10 |
| Sick today: list the bookings affected and who can cover each | The hardest morning in a salon | High. Now FR-TS-11 |
| Pay agreement: how they are paid, rate, what it is worked out on, start date | Everything about commission depends on it | High, before release 4 |
| Expected, earned and paid out, shown separately | Prevents arguments | With commission |
| Advances, and a monthly statement | Podium already offers advances | With commission |
| Last working day, with future bookings to hand over | Clients must not arrive to find nobody | Medium |
| Leave left, and a warning when there is no rest day | Helps the owner follow the law | Medium. Now FR-TS-09 and 10 |
| Clocking in, performance scores, payroll | Adds work, can feel like spying, and payroll is out of scope | Leave out |

---

## 5. Pay and commission

### How technicians are paid in Kenya

A Kenyan pay guide lists several arrangements: fixed salary, salary plus commission, commission only, daily pay or payment per client ([NIT](https://niteducation.com/resources/nail-technician-salary-in-kenya/)) **[S]**. The project owner's working answer is salary plus commission, [to check in interviews](./PROPOSALS.md#pr-13-pay-agreement-and-earnings).

| Figure | Amount | Source |
|---|---|---|
| Basic pay in towns | About KSh 10,000–15,000 a month | [NIT](https://niteducation.com/resources/nail-technician-salary-in-kenya/), a training college **[S]** |
| Advertised pay, Nairobi and Mombasa | KSh 20,000–40,000 a month, plus commission | [Joby job advert](https://ke.joby.africa/jobs/nail-technicians-nail-techs-multiple-open-roles-nairobi-mombasa-532) **[S]** |
| Commission on top of salary | 20–40% of their service income, for salons in general | [Huduma Global](https://hudumaglobal.com/blog/start-salon-barbershop-business-kenya-diaspora) **[S]** |

These disagree and none is a survey, so use the salon's real figures. The 30% in our design is only a sample, and the 20% in PR-13 is only an assumption.

The same pay guide tells technicians what to ask before accepting a job: the guaranteed pay, how commission is worked out, who buys products, whether product cost comes off first, who keeps tips, the rest days, and what happens in a quiet month. **If Nailbook can't answer these, the technician won't trust the number it shows [R].**

### Three different numbers

"Commission estimate" can mean three things. Showing them as one figure would cause arguments **[R]**.

| Number | What it means | Can it change? |
|---|---|---|
| **Expected** | From today's and future bookings | Yes. Clients cancel |
| **Earned** | Services completed and fully paid | Only by a refund or a correction, with a reason |
| **Paid out** | What the owner has handed over | No |

### Hard cases to decide

| Case | Suggested rule [R] |
|---|---|
| The service was discounted | Working answer from the project owner: commission is on the price **after** the discount. Show it on each line. [To check in interviews](./PROPOSALS.md#pr-13-pay-agreement-and-earnings) |
| A colleague took over because of sickness | The person who did the work earns it, not the person who was booked |
| Two people did one booking | Each earns on their own services |
| The client didn't come and the salon kept the deposit | [Assumption](./PROPOSALS.md#pr-13-pay-agreement-and-earnings): no commission, because no service was done |
| The client gets a refund | [Assumption](./PROPOSALS.md#pr-13-pay-agreement-and-earnings): commission is cancelled in proportion |
| The work is redone for free | [Assumption](./PROPOSALS.md#pr-13-pay-agreement-and-earnings): no commission on the repair, and the original stays. Decide with the repair policy, [PR-04](./PROPOSALS.md#pr-04-repair-bookings) |
| The technician sold a product | A separate rate. [Assumption](./PROPOSALS.md#pr-13-pay-agreement-and-earnings): 10% |

### Commission rates and rules

**Rates.** Kenyan figures are weak and disagree; see [how technicians are paid](#how-technicians-are-paid-in-kenya). International guides cite around 50/50 for services and 10–15% for retail ([Zenoti](https://www.zenoti.com/thecheckin/salon-commission-structure)) **[S]**. Those suit commission-only pay, not salary plus commission. Use the salon's real rates.

**Rules [R]**

- Rules by technician, service category or product, with a start date so old months never change.
- Decide whether commission is on the price before or after discounts and product cost. This is the most common cause of disputes, so write it down.
- Earn commission when the service is completed **and** paid. Reverse it on refund.
- Save each earned amount with the rate used, then lock the month once paid.
- Record tips separately. They belong to the technician and must not count as salon revenue.
- Technicians see only their own earnings.

### Sharing work fairly

FR-TS-03 gives "anyone available" bookings to the person with the lightest day. That is fair on hours, but not always on money. When people earn commission, one long, cheap service can count as a "full" day. Zenoti, a salon software vendor, says nail salons often give walk-ins in turn, so each technician gets the next client. It warns that online bookings can quietly break that fairness ([Zenoti](https://www.zenoti.com/thecheckin/nail-salon-software-guide)) **[S]**. The usual rules, and where they differ, are in [the turn system](#sharing-walk-ins-the-turn-system). I found no Kenyan source on this. Ask the technicians what feels fair before building anything.

### Payroll

Don't build it. Export gross pay for an accountant or payroll tool. For reference, 2026 rates are **[S]** ([guide](https://ujiraflow.com/blog/kenya-payroll-deductions-paye-nssf-shif-housing-levy)):

| Item | Employee | Employer |
|---|---|---|
| NSSF | 6%, max KSh 6,480 | Same |
| SHIF | 2.75%, min KSh 300 | — |
| Housing Levy | 1.5% | 1.5% |
| PAYE | 10–35%, less KSh 2,400 relief | — |

Ask the accountant how tips and commission are taxed. I found no source for it.

---

## 6. Service times and slots

**Researched:** 29 December 2026. This replaces earlier notes that were mostly assumptions. Facts come first, then our guesses, marked **[R]**.

A **slot** is a start time a client can pick. It is only as right as the numbers behind it: how long the service takes, clean-up, working hours and what is already booked.

### The biggest problem: service times

**On 29 December our starter service list said every service takes 2 hours, even a soak-off [C].** It has since been [corrected](./PRODUCT_REQUIREMENTS.md#starting-time-for-each-service). The live salon's list may differ, so check it. Published times are very different from each other:

| Service | [Nails By Divine](https://shadrack.setmore.com/), Nairobi **[S]** | [Serenity Spa](https://www.serenityspa.co.ke/treatments/nail-bar), Nairobi **[S]** | [Fimbo](https://fimbo.co.ke/hire/nairobi/manicure) guide, Nairobi **[S]** | Our starter list then **[C]** |
|---|---|---|---|---|
| Plain manicure | — | 50 min | 30–45 min | 2 h |
| Gel or Shellac on hands | 1 h 30 | 60 min | 45–60 min | 2 h |
| Pedicure with gel or Shellac | 2 h | 75 min | — | 2 h |
| Overlay | 2 h 30 | — | — | 2 h |
| Overlay refill | 2 h 30 | — | — | 2 h |
| Extensions or a full set | 3 h, sculpted | — | 60–90 min | Not listed |
| Removal | 1 h | — | — | 2 h |

- Two are salons' own booking times. Fimbo is a hiring site giving general ranges, so trust it least.
- **Two hours is too long for some services and may be too short for overlays.** Too long wastes the day. Too short makes every later client wait.
- Salons differ by an hour or more for the same service, so **no published number can replace timing your own technicians.**

**What it costs, as an example [R].** One technician works 8:00 to 19:00 with lunch from 13:00 to 14:00, and has 15 minutes of clean-up after each client.

| If each visit is booked for | Clients that fit in the day |
|---|---|
| 2 hours | 4 |
| 1 hour 30 minutes | 5 |
| 1 hour | 8 |

### How the app chose slots before the change [C]

| Rule | Before | What the evidence says | Verdict |
|---|---|---|---|
| Start times | Every 15 minutes | Square offers 10, 15, 20 or 30 minutes, or steps as long as the service ([Square](https://squareup.com/help/us/en/article/5351-manage-your-square-appointments-account-settings)) **[S]** | Normal |
| Clean-up | 15 minutes after every visit | Booksy suggests 15 minutes for a full set ([Booksy](https://biz.booksy.com/blog/the-nail-salon-operations-blueprint)) **[S]**. The US EPA says foot basins must stay wet with disinfectant for 10 minutes, or the time on the label ([EPA](https://www.epa.gov/pesticides/recommended-cleaning-and-disinfection-procedures-foot-spa-basins-salons)) **[P]** | Reasonable. Time it in the salon |
| Shortest notice | 30 minutes | Square's shortest choice is 1 hour **[S]**. Two Kenyan businesses [ask for 1 and 2 hours](#what-kenyan-salons-publish) **[S]** | Too short. Use 2 hours |
| Furthest ahead | 30 days | Square allows 7 to 365 days **[S]** | Reasonable, because clients return every 2–3 weeks |
| Several services | Times are added together, with one clean-up at the end | Zenoti says removal, a set and art must be added together ([Zenoti](https://www.zenoti.com/thecheckin/nail-salon-software-guide)) **[S]** | Right, for one technician |
| End of the day | The visit must end by closing time. Clean-up may run past it | No source found | Ask the technicians |
| Before lunch | Clean-up must also finish before lunch starts | No source found | Can cost a visit. With 1 h 30 visits, 6 would fit instead of 5 |
| Gaps | Nothing prevents them | Fresha lets a salon show all times, avoid gaps that are hard to fill, or allow no gaps ([Fresha](https://www.fresha.com/help-center/knowledge-base/calendar/496-optimize-online-schedule-availability)) **[S]** | **Missing.** Suggest the best times first, as explained below |

These were the rules on 29 December 2026. The new values are in [Service times and slots](./PRODUCT_REQUIREMENTS.md#service-times-and-slots).

### How a gap loses a client

A technician starts at 8:00 and nobody has booked yet. A client picks 10:00 for a 2-hour visit.

1. A 2-hour visit at 8:00 would end at 10:00, then need clean-up until 10:15.
2. That clashes with the 10:00 client, so 8:00 is no longer offered.
3. The technician sits idle for two hours. **If the client had been offered 10:15, both would fit.**

This is worst when every service takes 2 hours. Once times are real, a shorter service could still use that gap, so **fixing service times comes first**.

### How long to plan for each service [R]

**Plan the time that 4 out of 5 visits finish within, rounded up to 15 minutes.** Don't use the average: about half of all visits run longer than it, and each one makes the next client wait. Don't use the longest visit either, because it wastes the day. With 5 timed visits, take the second longest.

The starting time for each of our 11 services is in [Service times and slots](./PRODUCT_REQUIREMENTS.md#starting-time-for-each-service).

### How we tested the rules [R]

We simulated thousands of made-up days for one technician, working 8:00 to 19:00 with lunch at 13:00 and 15 minutes of clean-up. **This is a model, not salon data.** The services, how much visits vary and how flexible clients are were our guesses. Trust which rule did better, not the exact numbers.

A busy day, with 14 clients asking and each accepting a time within 2 hours of the one they wanted:

| Planned time | Clients served | Clients who waited over 10 minutes |
|---|---|---|
| 2 hours for everything (starter list) | 3.5 | 5% |
| The average time | 5.6 | 26% |
| **The time 4 in 5 visits finish within** | **4.6** | **3%** |

The average serves the most clients, but about 1 in 4 waits. The 4-in-5 time beat the starter list on both counts in all eight cases we compared: quiet and busy days, flexible and fussy clients, steady and uneven visits.

We then compared ways to deal with gaps, all using the 4-in-5 time:

| Way of offering times | Result compared with showing every free time |
|---|---|
| Hide times that leave an unusable gap | **Lost** clients on quiet days, up to 0.2 a day. Gained up to 0.3 on busy days |
| Offer only times next to another booking, lunch, or the start or end of the day | Gained up to 0.4 a day, but clients see far fewer times. The model can't show who gives up and leaves |
| **Show every time, with the best-fitting ones suggested first** | Gained about 0.1 a day in every case, and nobody loses a choice |

**So we changed our advice.** An earlier version of this section said to hide times that leave an unusable gap. The test doesn't support that for a salon that still has quiet days.

### The recommended way to offer times [R]

```mermaid
flowchart TD
    A[Add up the planned times of the chosen services] --> B[Add one clean-up at the end]
    B --> C[Find who can do the whole visit]
    C --> D[Take out bookings, lunch, breaks and time off]
    D --> E[List every free start, each 15 minutes]
    E --> F[Remove starts that are too soon or too far ahead]
    F --> G{Does it sit right next to another booking, lunch, or the start or end of the day?}
    G -->|Yes| H[Show it first, as a suggested time]
    G -->|No| I[Show it below, as another time]
```

An example day using the starting times:

| Time | Visit | Clean-up ends |
|---|---|---|
| 8:00–10:30 | Overlay + gel | 10:45 |
| 10:45–12:15 | Gel + full manicure | 12:30 |
| 13:00–14:00 | Lunch | |
| 14:00–15:00 | Plain manicure | 15:15 |
| 15:15–17:15 | Pedicure + gel | 17:30 |
| 17:30–18:45 | Plain pedicure | 19:00 |

That is 5 clients instead of 4, with only 30 minutes unused, before lunch.

**No rule stops every delay.** About 1 visit in 5 will still run past its planned time. Clean-up absorbs small delays, and [telling clients about a delay](./PRODUCT_REQUIREMENTS.md#service-times-and-slots) covers the rest.

### Choosing the technician [R]

- Offer the free times of everyone who can do the whole visit, or only of the person the client chose.
- Choose the technician when the booking is saved, not when times are shown. If that person was just taken, try the next.
- The app picks the person with the lightest day. [Sharing work fairly](#sharing-work-fairly) explains why that may need to change.

### What we still don't know

These need the salon, not more reading. The questions are in the [interviews](./PROPOSALS.md#interviews).

- How long each service really takes, for each technician.
- How long clean-up takes for hands and for feet.
- How many people can be served at once. Pedicure chairs may run out before technicians do.
- How late clients book, and how often a visit runs over.

---

## 7. Walk-ins

**Researched:** 30 December 2026. Facts come first, then our ideas, marked **[R]**. A walk-in is someone who arrives without a booking.

### Three things called "walk-in"

| Model | How it works | Who does it |
|---|---|---|
| **1. An appointment with no named client** | Staff add it to the calendar and choose "Walk-in" instead of a client | [Fresha](https://www.fresha.com/help-center/knowledge-base/calendar/101221-create-appointments-1) **[S]** |
| **2. A waitlist for openings** | The client wants a time that is full, and hears if one opens. It isn't a line of people in the salon | [Fresha](https://www.fresha.com/help-center/knowledge-base/calendar/101629-manage-waitlist-entries-1), [Square](https://squareup.com/help/us/en/article/7923), [Booksy](https://biz.booksy.com/blog/waitlist-for-salon) **[S]** |
| **3. A live queue** | People waiting now, in order, each with an estimated wait | [MyTime](https://help.mytime.com/en/support/solutions/articles/31000174478), [Waitwhile](https://help.waitwhile.com/en/articles/8016100-managing-the-waitlist), [Zenoti](https://www.zenoti.com/thecheckin/nail-salon-software-guide) **[S]** |

FR-BK-11 asks us to record, queue and assign walk-ins, so it needs models 1 and 3. Model 2 is a different feature **[R]**. The rules we agreed since are in [the requirements](./PRODUCT_REQUIREMENTS.md#walk-ins).

### The whole flow

This combines the steps below. No single product documents all of it **[R]**.

```mermaid
flowchart TD
    A[Client arrives] --> B[Choose services, and a technician or anyone]
    B --> C{Can someone suitable finish before their next booking?}
    C -->|Yes| D[Start now]
    C -->|No| E[Tell them the wait]
    E --> F{Will they wait?}
    F -->|No| G[Record as left]
    F -->|Yes| H[Join the queue]
    H --> I[Their turn: call them]
    I -->|Here| D
    I -->|Gone| G
    D --> J[Service, checkout and payment]
```

| Step | What platforms do **[S]** |
|---|---|
| **Arrive** | Staff add the client, or clients add themselves at a [kiosk](https://help.mytime.com/en/support/solutions/articles/31000174793) or through a [link](https://help.waitwhile.com/en/articles/8016100-managing-the-waitlist). Square said in 2025 that it has [no self check-in](https://community.squareup.com/ideas/manual-client-check-in-option-130351) |
| **Give details** | Fresha needs no client for a walk-in appointment, but [needs one for its waitlist](https://www.fresha.com/help-center/knowledge-base/calendar/101629-manage-waitlist-entries-1). MyTime's kiosk asks for [a phone number or email, the service, and a person or "Next Available"](https://help.mytime.com/en/support/solutions/articles/31000174793) |
| **Get a technician** | MyTime's "next available" rule picks [who can start soonest, then who is least busy, then who was assigned least recently](https://help.mytime.com/en/support/solutions/articles/31000174478). Nail salons often [take turns](#sharing-walk-ins-the-turn-system) instead |
| **Hear the wait** | MyTime takes [the next available start and subtracts the time now](https://help.mytime.com/en/support/solutions/articles/31000174478). Waitwhile uses [the queue, the client's position, who is available and service times](https://help.waitwhile.com/en/articles/6762645-how-wait-time-is-estimated). Learning from past visits works best [from 50 visits](https://help.waitwhile.com/en/articles/10048839-custom-configuration-wait-time-estimation) |
| **Wait** | MyTime shows the client as a striped block that [doesn't stop anyone booking that time](https://help.mytime.com/en/support/solutions/articles/31000174619). It moves later if someone does, and earlier after a cancellation. Staff can change the order |
| **Get updates** | Waitwhile gives clients [a live page with their wait and position](https://help.waitwhile.com/en/articles/9949637-the-customer-status-page-real-time-updates-for-your-customers), where they can say they are late or leave the queue. MyTime [sends nothing](https://help.mytime.com/en/support/solutions/articles/31000174478) when someone joins or is removed |
| **Be called** | Waitwhile has buttons to [alert the client, serve them, or mark a no-show](https://help.waitwhile.com/en/articles/8016100-managing-the-waitlist). MyTime's Start button [turns green](https://help.mytime.com/en/support/solutions/articles/31000174478) once the wait they were told has passed |
| **Start** | In MyTime, the client [leaves the queue and becomes a checked-in appointment](https://help.mytime.com/en/support/solutions/articles/31000174619) |
| **Pay** | In Fresha, [checkout marks the appointment completed](https://www.fresha.com/help-center/knowledge-base/calendar/101225-complete-appointments). No page read describes a separate checkout for walk-ins |
| **Or leave** | MyTime reports [how many joined, how many were removed, and the average and longest wait](https://help.mytime.com/en/support/solutions/articles/31000174998). The pages read don't mention recording why |

**No page read says how long to hold a place** when a called client doesn't answer.

### Sharing walk-ins: the turn system

Many nail salons give walk-ins to technicians in turn. **All four sources sell turn software**, and they don't agree **[S]**:

| Question | Answers |
|---|---|
| Who goes first? | Usually whoever arrived first ([GetSpaPOS](https://getspapos.com/blog/how-to-run-a-turn-list/), [Fair Flow](https://www.fairflowapp.com/post/nail-salon-walk-in-rush-fair-turns)). Pemma puts [the fewest turns first](https://pemma.com/turns/) |
| Does a small service use a whole turn? | Often half, such as a polish change ([GetSpaPOS](https://getspapos.com/blog/how-to-run-a-turn-list/), [Pemma](https://pemma.com/turns/)). [Fair Flow](https://www.fairflowapp.com/post/nail-salon-walk-in-rush-fair-turns) has no half turns |
| What if the client asks for someone? | That person serves them. The salon chooses whether it counts as [a full turn, half or none](https://pionails.com/en-us/nail-techs/nail-salon-turn-system/) |
| What about breaks? | The person keeps their place ([GetSpaPOS](https://getspapos.com/blog/how-to-run-a-turn-list/), [Fair Flow](https://www.fairflowapp.com/post/nail-salon-walk-in-rush-fair-turns)). Pionails leaves it to the salon |
| What if a technician refuses? | GetSpaPOS says [most salons count it as a turn taken](https://getspapos.com/blog/how-to-run-a-turn-list/) |
| What if they have a booking soon? | Don't give them [a long walk-in that would make them late](https://getspapos.com/blog/how-to-run-a-turn-list/) |

When people earn commission, a turn is money. So the rule must be agreed and written down before anything is built **[R]**.

### What Kenyan salons say

These are the salons' own pages. They show that walk-ins are accepted, not how many come or how they are handled.

| Salon | Walk-ins **[S]** | Booking |
|---|---|---|
| [Timiza](https://timizasalon.com/), Nairobi CBD | "Walk-ins are welcome" | Advises 24 hours ahead for a guaranteed time |
| [Posh](https://www.poshsalon.co.ke/), Kiambu County | Welcome "whenever a chair is free" | Recommended, especially on Saturdays |
| Urban Glam House, Nairobi CBD | [Its blog](https://urbanglamhousekenya.com/blog/best-nail-salon-nairobi-cbd) welcomes them at any time | [Its policy](https://urbanglamhousekenya.com/policy) says all appointments are reserved on the website |

### What this suggests for Nailbook [R]

1. **Staff add walk-ins. No kiosk.** One small salon has staff there to do it.
2. **Ask for services first.** Name and phone are optional. Without a phone number, staff call the client in person.
3. **Check that the whole visit fits, not just who is idle.** At 14:00, a 1-hour manicure with 15 minutes of clean-up doesn't fit before a 15:00 booking.
4. **Waiting doesn't block the calendar. Starting does.** The 2-hour notice online already protects most of the times a waiting client could get. A staff booking could still take one.
5. **Count the people ahead when giving a wait.** Round it up, and work it out again whenever something changes.
6. **Record who left and why:** the wait was too long, they didn't answer, or another reason. This shows the owner how much business is lost, and what to fix.
7. **Don't build turns yet.** First ask the technicians [how walk-ins are shared today](./PROPOSALS.md#questions-for-technicians).

**To fix when this is built [C]:** the design says a client's phone number is optional, but on 30 December the database still required one.

### What we couldn't check

- **Vagaro and Squire** blocked our reading, so nothing here describes them.
- **Zenoti's** help pages on queues were missing, and **Booksy's** help page was blocked. We read only their marketing pages.

---

## 8. Deposits and no-shows

### Do reminders and deposits work?

Reviews of healthcare appointments found that text reminders improve attendance ([Cochrane review](https://pubmed.ncbi.nlm.nih.gov/24310741/)) **[S]**. I found no independent study of deposits or reminders in salons. Treat the PRD's "30% to below 15%" as a target and measure the real starting rate first. Zenoti says its own nail salon customers see 16% of visits cancelled and only 1% missed without notice ([Zenoti](https://www.zenoti.com/thecheckin/nail-salon-software-guide)) **[S]**. Those aren't Kenyan salons, but they suggest **counting cancellations and no-shows separately**.

### What Kenyan salons publish

**Checked:** 29 December 2026, on each business's own page **[S]**.

| Rule | [Urban Glam House](https://urbanglamhousekenya.com/policy), Nairobi nail salon | [GlamByMariga](https://glambymariga.com/booking-policy.php), beauty studio | [WebpinnPOS](https://webpinnpos.com/blog/mpesa-deposit-booking-kenya), software vendor's advice |
|---|---|---|---|
| Deposit | 50%, before confirmation | 50% by M-Pesa | 20–30% |
| Balance | After the service | After the service | — |
| Slot held while paying | Not stated | [10 minutes](https://glambymariga.com/terms.php) | — |
| Shortest notice | 1 hour | [2 hours](https://glambymariga.com/terms.php) | — |
| Furthest ahead | 1 month | Not stated | — |
| Changing a booking | By WhatsApp | At least 24 hours before | 24 or 48 hours |
| Late cancellation or no-show | Deposit never refunded | Deposit lost | Keep the deposit |
| Late arrival | 15 minutes allowed, cancelled after 30 | 15 minutes' grace, no-show after 30 | — |
| Salon cancels | Not stated | Full refund or free reschedule | — |

- **This is the best evidence we have, but it is only two businesses.** GlamByMariga does lashes, not nails, and its questions page says it takes full payment while its policy says 50%.
- **What it changed:** our deposit guess went from 25% to 50%, and our 2-hour notice, 24-hour limit and 15-minute grace period now have a Kenyan source.
- **Do deposits reduce no-shows?** A hospital sleep clinic in Singapore saw them fall from 9.1% to 4.3% after asking for a deposit ([CHI](https://child.chi.sg/learn/child-collection/projects/deposit-collection-reduces-no-show-rates-for-sleep-studies/)) **[S]**. It had no comparison group and wasn't a salon.
- **How long an M-Pesa prompt lasts:** sources disagree, from 30 to 90 seconds, and we found no official figure. Either way, 15 minutes leaves time for several tries **[R]**.

### First-draft policy [R]

The reasons are in [Deposits and cancellations](./PRODUCT_REQUIREMENTS.md#deposits-and-cancellations).

| Rule | Starting point | Basis |
|---|---|---|
| Deposit | 50% of the price | Both Kenyan businesses above **[S]** |
| Hold while paying | 15 minutes, then release the slot | GlamByMariga holds for 10 minutes, Miali for 1 hour **[S]** |
| Free cancellation | Up to 24 hours before | GlamByMariga **[S]** |
| Late cancellation or no-show | Deposit kept | Both Kenyan businesses above **[S]** |
| Late arrival | 15-minute grace period | Both Kenyan businesses above, and Styled By Us **[S]** |
| Salon cancels | Always refund in full | Fairness |

### What the law says about refunds

Section 80 of the Consumer Protection Act says a supplier must refund a consumer who cancels "unless the contrary is provided for in the agreement" **[S]** ([text](https://www.sheriaplex.com/kenya-acts/5454-section-80-obligations-on-cancellation)). So show the deposit terms *before* payment, require a tick, and store the version and time accepted. Have a Kenyan advocate review the wording.

### Approval clashes with deposits

At first, the owner approved and the client paid later. That left the slot unpaid and made the client wait. Two better options:

- **Recommended:** a paid deposit confirms the booking automatically. The owner can still cancel with a refund.
- Keep approval only for new clients, long appointments or custom nail art.

**Decided since:** the deposit is paid first, then the owner approves. The owner can switch on automatic approval (FR-BK-18).

---

## 9. SMS to clients

SMS is the chosen channel for confirmations, changes and reminders. It works on any phone, and every client already gives a number.

| Topic | Finding |
|---|---|
| Price | About KSh 0.25–0.80 per SMS. Sources disagree, and [one](https://helloduty.com/blogs/top-sms-systems-in-kenya) puts Africa's Talking at 0.50–0.80 **[S]** |
| Monthly cost | 300 bookings × 3–4 SMS (approval, 2 reminders, sometimes a change) = 900–1,200 SMS, or about KSh 225–960 **[R]** |
| Sender name | Up to 11 letters or numbers. It must be registered through a licensed provider ([Telerivet](https://www.telerivet.com/blog/kenya-sms-sender-id-compliance-safaricom)) **[S]** |
| Setup fee | Reported from free to KSh 15,000 **[S]** |
| Approval time | Reported from 1 day to 4 weeks, so apply early **[S]** |
| Likely documents | KRA PIN, business registration, signed letter and sample messages **[S]** |

- **Provider:** Africa's Talking is a sensible first choice because it has a developer API and Kenyan coverage. Get a written quote and compare one other provider before deciding **[R]**.
- **Hours:** promotional SMS is reportedly limited to about 07:00–19:00, though sources differ. I couldn't confirm whether reminders are covered, so send nothing before 07:00 and ask the provider about evenings.
- **Keep reminders factual.** Offers need marketing consent and an opt-out.
- **Delivery:** save the provider's delivery report, and show failures to staff so they can call.

---

## 10. M-Pesa payments

### Till or Paybill

| | Buy Goods till | Paybill |
|---|---|---|
| Who pays the fee | Merchant; the client pays nothing | Client, merchant or split, depending on the tariff chosen |
| Merchant fee | Free to KSh 500; 0.55% from 501 to 36,363; KSh 200 above that | Depends on tariff; customer charge up to KSh 108 |
| Account reference | Not kept on direct till payments | Yes, so easier to match |
| STK transaction type | `CustomerBuyGoodsOnline` | `CustomerPayBillOnline` |

Sources **[S]**: [tech-ish](https://tech-ish.com/2026/08/01/mpesa-pochi-buy-goods-tariff-cuts-2026/), [Kenzobe](https://www.kenzobe.com/blog/is-mpesa-api-free), [Paybill vs Buy Goods](https://paybillke.com/guides/mpesa-paybill-vs-buy-goods-charges).

- **Fees may have changed.** The free band went from KSh 200 to KSh 500 in August 2026. tech-ish says the till cut has no end date, while [TechMoran](https://techmoran.com/2026/10/19/safaricom-cuts-m-pesa-fees-for-small-businesses-through-oct-31/) says the campaign ended on 31 October. Safaricom's own page blocked my request, so check it directly.
- **A till suits this salon [R]:** clients pay nothing extra, and at the reported rates a deposit up to KSh 500 costs the salon nothing.
- **The code only supports Paybill [C].** For a till, the shortcode is reportedly the *store number* and `PartyB` is the *till number*, so they need separate settings.
- **Limits [S]:** KSh 250,000 per transaction and KSh 500,000 per day ([source](https://paybillke.com/guides/mpesa-transaction-limits-2026)). These won't affect a nail salon.

### API behaviour to design for

Safaricom's developer portal could not be read, so this comes from third parties **[S]** ([OpenAPI project](https://github.com/ByteGigs-Labs/daraja-openapi), [SDK notes](https://github.com/newtonmunene99/mpesa-api/pull/48), [2026 guide](https://paybillke.com/guides/mpesa-daraja-api-complete-guide-2026)). Test it in the sandbox and with a small live payment.

- **STK Push is still v1:** `/mpesa/stkpush/v1/processrequest`. "Daraja 3.0" reportedly changes only C2B and B2C. The code is right; ADR-006 and the diagrams that say `/stkpush/v3` are wrong.
- **Callbacks aren't signed.** Treat one as a hint, then confirm with a status query before crediting money. Add a long random token to the callback URL as well.
- **Don't query too soon.** Queries within about 30 seconds of a push return errors. The existing 90-second wait is fine.
- **The sandbox is unreliable [C].** On 30 and 31 December 2026 some prompt requests got no answer within 2 minutes, while requests with a fake sign-in were answered in about a second. Two prompts on 30 December were accepted, then ended with code `1037` (phone not reached, or no response). The cause isn't known. The app now waits 30 seconds and doesn't resend a prompt that may have gone out.
- **Sign-in can go unanswered too [C].** On 1 January 2027 the live worker on Render failed to sign in 3 times in 111 seconds. Three 30-second waits and two 10-second pauses make 110, so Safaricom probably never answered. This is a guess: the log didn't record the reason then, and we don't know whether the test or live address was used. That evening both addresses answered a computer in about 1.5 seconds. The log now gives the reason.
- **Our own ID in the callback address [C].** Each prompt can name its own callback address, so ours ends in an ID that finds the payment when Daraja never replied. No source found confirms or rules this out, so we tested it: on 31 December 2026 the sandbox accepted such an address and sent a cancelled result to it. Not yet seen with a paid result or on the live M-Pesa service.
- **The sandbox's status check may be wrong [S].** One developer reports it [said "failed" for prompts that were paid](https://dev.to/ronnyabuto/safaricoms-sandbox-stk-query-api-returns-failed-for-successful-payments-heres-whats-happening-dio). The app believes the status check over the callback, so a paid sandbox test may show as failed.
- **Text limits:** 12 characters for the account reference, 13 for the description. `WN-2026-00123` is 13 characters and "Booking payment" is 15, so check how both are handled.
- **Code `2001` is disputed.** One source says wrong PIN, another says bad credentials. Don't alert the admin on it until tested.
- **Reversals** need an initiator name and security credential, and reportedly work only for payments received. Start with owner-made refunds recorded in the app, and automate later.
- **Direct payments to the till** never touch the booking flow. Register C2B URLs, and list unmatched receipts for staff to assign.

---

## 11. Stock

Record **movements**, never just a number **[R]**. Stock on hand is the sum of movements, so every loss has a trail.

| Table | Key fields |
|---|---|
| `products` | name, unit (bottle, ml, piece), type (salon use, retail, both), cost, price, reorder level |
| `stock_batches` | product, batch number, expiry, TPO-free (yes, no, unknown) |
| `stock_movements` | product, quantity ±, reason (purchase, sale, used, damaged, count correction), who, when |

- **Retail:** deduct automatically at checkout.
- **Salon use:** don't try to measure millilitres per client. Record when a bottle is *opened*, count weekly, and compare usage with services done.
- **Alerts:** one daily low-stock message to the owner, not one per item.

**Product safety.** The EU banned TPO, an ingredient in some gel polishes, from 1 September 2025, including use by nail professionals ([European Commission](https://single-market-economy.ec.europa.eu/sectors/cosmetics/tpo-nail-products-questions-answers_en)) **[P]**. I found no Kenyan rule on TPO, but tracking it is cheap and could reassure clients.

**Allergies.** Acrylates such as HEMA are a recognised cause of nail-product allergy ([review](https://pubmed.ncbi.nlm.nih.gov/29327355/)) **[S]**. A client allergy flag is useful, but it is health data. See [Data protection](#data-protection).

---

## 12. Tax and privacy rules

### Tax

| Rule | Detail | Source |
|---|---|---|
| eTIMS | "All persons engaged in business" must join and issue electronic invoices, including those not VAT-registered | [KRA](https://www.kra.go.ke/online-services/etims) **[P]** |
| Turnover tax | 1.5% of gross sales, for turnover of KSh 1M–25M; due by the 20th of the next month | [KRA](https://www.kra.go.ke/individual/filing-paying/types-of-taxes/turnover-tax-tot) **[P]** |
| VAT | Register at KSh 5M turnover a year | [KRA](https://www.kra.go.ke/individual/filing-paying/types-of-taxes/value-added-tax) **[P]** |
| Records | Keep for 5 years after the reporting period | [TPA s.23](https://tpakenya.blogspot.com/p/section-23.html), unofficial copy **[S]** |

- **VAT:** some sites say KSh 8M. One [detailed source](https://smartvatkenya.co.ke/resources/finance-act-vat-changes-kenya/) says that was proposed but not in force. KRA's page still says 5M.
- **Retention:** the PRD and `SECURITY.md` say 7 years for "Kenya financial regulations". I only found support for 5. Holding personal data longer than needed is itself a privacy risk, so ask the accountant.

**Connecting eTIMS.** Do it in two steps **[R]**:

1. **Now:** staff issue invoices in KRA's free tools, and the app stores the invoice number against the sale. If the salon sells products as well as services, check which tool applies: KRA says the online portal is for services only.
2. **Later:** connect directly. KRA offers OSCU for always-online systems and VSCU for bulk or not-always-online use. Direct connection requires testing, vetting and certification by KRA, either as the business itself or through an approved integrator ([KRA](https://www.kra.go.ke/business/etims-electronic-tax-invoice-management-system/learn-about-etims/etims-system-to-system-integration)) **[P]**. OSCU fits this architecture best.

Send invoices through a queue, so a KRA outage never blocks checkout. Ask the accountant how to invoice deposits: at payment or at completion.

### Data protection

**Registering with the ODPC.** A business is exempt only if turnover is under KSh 5M **and** it has fewer than 10 employees ([ODPC](https://www.odpc.go.ke/faqs/)) **[P]**. Some sectors must register at any size. Salons aren't listed, but health administration and mainly-direct-marketing businesses are. Registration costs KSh 4,000 for a small business and lasts 24 months. `SECURITY.md` says registration is always required, which may be stricter than the law, but registering voluntarily is cheap. Exemption from registration doesn't remove the other duties.

| Duty | Build this | Source |
|---|---|---|
| Breach notice within 72 hours where there is a real risk of harm | Written incident plan and audit log | [Amstel](https://amstelconsulting.ng/blog/kenya-data-breach-notification.html) **[S]** |
| Health data is sensitive | Allergy field is optional, needs clear consent and is visible only to staff who need it | [ODPC](https://www.odpc.go.ke/faqs/) **[P]** |
| Consent for marketing | Separate, unticked box and opt-out in every message | [Oraro](https://www.oraro.co.ke/?p=76850) **[S]** |
| Parental consent for minors | Adult books for anyone under 18 | [Clyde & Co](https://www.clydeco.com/en/insights/2025/02/kenya-personal-data-processing-claims) **[S]** |
| Safeguards for data sent abroad | List every foreign provider: hosting, SMS and email | [Amstel](https://amstelconsulting.ng/blog/kenya-cross-border-data-transfers.html) **[S]** |

- Never put allergy notes in messages or logs.
- Ask for permission before keeping nail photos, and separately before posting them.
- The Act is only available as a scan I couldn't read, so have these points checked against the text.

---

## 13. Reports

Define each number once, so the dashboard and reports always agree **[R]**.

| Measure | Definition |
|---|---|
| Revenue | Completed sales − discounts − refunds, **excluding tips** |
| Money received | Successful payments by method. Deposits count here before they are revenue |
| Deposits held | Deposits for appointments that haven't happened |
| No-show rate | No-shows ÷ (completed + no-shows) |
| Technician use | Booked minutes ÷ (shift minutes − time off) |
| Rebooking rate | Clients who return within 90 days ÷ clients served |
| Lost walk-ins | `LEFT` ÷ all walk-ins |

- Group by Nairobi day, not UTC day. The booking list's date filter currently uses UTC days **[C]**, so bookings between midnight and 3 a.m. EAT land on the wrong day.
- Give the owner one morning view (today's bookings, unpaid deposits, low stock) and one evening view (takings, cash difference, no-shows).

---

## 14. App and connection

- **iPhone notifications work only if the app is added to the Home Screen**, on iOS 16.4 or later ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). The owner uses an iPhone, so add an install guide to onboarding and a "send test notification" button.
- **Don't depend on browser storage on iPhone.** Reports conflict on whether installed apps are exempt from Safari's 7-day clean-up. Treat it as a cache.
- **Offline [R]:** let staff *read* today's schedule offline. Don't allow offline bookings, because they would cause double booking. If offline cash sales are needed later, give each a unique ID on the device so a repeated upload can't duplicate it.
- **Booking page:** clients will open it from social media links on mobile data. Keep it light and test it inside those apps' built-in browsers.

---

## 15. How to store the data

Early suggestions from 26 December 2026. [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) holds the decisions we made, and it wins where they differ.

### Technicians and calendar [R]

| Table | Key fields |
|---|---|
| `technicians` | name, optional link to `users`, active, commission plan |
| `technician_services` | technician, service, optional own duration or price |
| `technician_shifts` | technician, weekday, start, end |
| `time_off` | technician (empty = whole salon), start, end, reason. Covers breaks, leave and public holidays |
| `booking_segments` | booking, technician, start, end, blocked-until (end + buffer), active |

A **segment** is one technician's block of time. One booking can have several, such as a manicure with Aisha and then a pedicure with someone else. This replaces the free-text `stylist`. If chairs or pedicure stations run out before technicians do, add a `station_id` to segments with its own constraint.

### Preventing double booking

PostgreSQL can reject overlapping times for the same person using an exclusion constraint. The `btree_gist` extension lets it combine "same technician" with "overlapping time" **[S]** ([guide](https://dev.to/ripazocom/preventing-double-bookings-with-postgresql-exclusion-constraints-5efn), [Supabase](https://supabase.com/blog/range-columns.md)).

**How the rule works:** the database compares each active block of time with every other active block for the same technician, from its start until clean-up ends. If they overlap, it refuses to save.

- The end time itself doesn't count, so one booking can end at 11:00 and the next start at 11:00.
- Mark the block as not active when a booking is cancelled, expired or a no-show.
- Prisma's schema language can't express this, so add it in a hand-written migration **[R]**. Check that your host allows the extension.
- Turn the database's overlap error (`23P01`) into the existing "slot taken" response and offer the next slots.

### Payment model [R]

Replace the one-to-one `Payment` with a sale and many payments:

| Table | Purpose |
|---|---|
| `sales` | One bill. Linked to a booking, or standalone for retail |
| `sale_lines` | Service, add-on or product; quantity, price, discount, technician |
| `payments` | Many per sale: method (M-Pesa, cash), purpose (deposit, balance, tip), amount, receipt |
| `refunds` | Payment, amount, reason, approved by, M-Pesa reference |
| `cash_sessions` | Opening float, expected cash, counted cash, difference |

Rules to keep:

- Balance = total − successful payments + refunds. Calculate it; don't type it in.
- Never edit a completed sale. Correct it with a refund or a new entry.
- Store money as whole shillings everywhere. Today `priceKes` is an integer but `BookingService.price` is a decimal.
- Keep "booking status" and "payment status" separate, as `PAYMENT_WORKFLOW.md` already says.
- Money that arrives with the wrong amount, or after a slot was released, goes to an owner review list. Never mark it failed.

**End of day:** expected cash vs counted cash, and M-Pesa receipts in the app vs the Safaricom statement. Show both differences on one screen.

---

## 16. Problems found in the code

**A snapshot from 26 December 2026, before the technician calendar and deposits were built.** Several have been fixed since, so check each one against today's code before acting on it.

I read the code but did not run it. Confirm each one with a failing test before fixing it **[C]**.

| # | Problem | Where | Effect |
|---|---|---|---|
| 1 | Prompts need `APPROVED`; the callback, timeout check and reconciliation all skip anything except `COMPLETED`/`NO_SHOW` | `payments.service.ts:26`, `stk-callback.processor.ts`, `payment-verify.processor.ts` | Client pays, booking still shows unpaid. The 10-minute sweep can't rescue it until the booking is completed |
| 2 | Availability ignores technicians | `packages/core/src/services/slots.ts`, `BookingConflictService.ts` | One booking blocks the whole salon |
| 3 | The unique slot index described in `BOOKING_WORKFLOW.md` isn't in the migration | `prisma/migrations/20261125182000_init` | The database safety net doesn't exist. Serializable transactions are the only guard |
| 4 | Opening hours are applied as UTC, then shown as EAT (+3) | `slots.ts`, `BookingPolicy.ts` | The seeded "07:00–19:00" becomes 10:00–22:00 in Nairobi, unless hours are deliberately stored in UTC |
| 5 | Marking a no-show always sets payment to `EXPIRED` | `bookings.service.ts` `markMissed` | Would hide a deposit that was actually paid |
| 6 | A wrong amount marks the payment `FAILED` | `stk-callback.processor.ts` | Money received is recorded as failed. `domain.md` calls for `DISPUTED`, which isn't in the enum |
| 7 | A payment confirmed by status query is saved without its M-Pesa receipt | `payment-verify.processor.ts` | Can't be matched to the M-Pesa statement automatically |
| 8 | Failed prompt jobs are kept for 24 hours under a fixed job ID | `payments.service.ts`, `packages/core/src/lib/queues/queues.ts` | After a failed prompt, a retry may be silently ignored |
| 9 | The M-Pesa callback route has no source check | `webhooks.routes.ts:22` | `SECURITY.md` describes an IP allowlist that isn't applied on the route |

Don't add the index from item 3 as written. It allows one booking per start time for the *whole salon*, so it would block two technicians from starting at 10:00. Use the rule in [Preventing double booking](#preventing-double-booking).

---

## 17. Recommended build order

The original suggestion from 26 December 2026. The agreed order is in [Releases](./PRODUCT_REQUIREMENTS.md#9-releases).

Each phase is useful by itself.

| Phase | Build | Done when |
|---|---|---|
| **0. Fix payments** | [Problems](#16-problems-found-in-the-code) 1, 4, 5, 6, 8 and 9 | A paid `APPROVED` booking shows as paid with its receipt; repeated and late callbacks change nothing; 07:00 opening shows as 07:00 |
| **1. Technicians** | Technicians, skills, shifts, time off, segments, overlap constraint | Two technicians can be booked at 10:00; 50 simultaneous requests for one slot create one booking |
| **2. Deposits** | Sales and payments model, deposit rules, slot hold, policy acceptance, refunds | An unpaid hold frees itself; a payment arriving after release reaches the review list |
| **3. Front desk** | Walk-in queue, add-ons, checkout, split payment, tips, day-end close | KSh 1,000 cash + KSh 1,500 M-Pesa settles one bill; the day-end difference is shown |
| **4. Back office** | Stock, commission, technician statements | Selling a product lowers stock; a refund reverses commission |
| **5. Compliance and growth** | eTIMS, consent split, data export, full reports, rebooking reminders | Every sale has an invoice number or appears on a "missing invoice" list |

Until phase 5, record eTIMS invoice numbers by hand.

**Moving existing data:** create one default technician, turn each current booking into one segment, and resolve overlaps before adding the constraint. Turn each current payment into a sale with one payment.

**Leave out for now:** multiple branches, loyalty points, payroll and card payments.

---

## 18. Decisions for the owner

The current list is in [Questions for the owner](./PRODUCT_REQUIREMENTS.md#11-questions-for-the-owner).

| Question | Where it stands |
|---|---|
| Does a paid deposit confirm the booking automatically, or does the owner still approve? | Decided: the owner approves, and can switch on automatic approval |
| What are the deposit amount, cancellation window and lateness rule? | First-draft values approved. [Interviews](./PROPOSALS.md#interviews) may change them |
| Till or Paybill, and which number is already in use? | Open |
| What are the real commission rates, and are they before or after discounts? | Working answer: after discounts. The rate is still open, in [PR-13](./PROPOSALS.md#pr-13-pay-agreement-and-earnings) |
| How many technicians and stations are there, and who can do what? | Open |
| What are the yearly turnover and staff count? These decide VAT, turnover tax and ODPC registration | Open |
| Is the salon already on eTIMS, and with which tool? | Open |

---

## 19. Still to verify

| Question | Check with |
|---|---|
| Current till fees after 31 October 2026 | Safaricom tariff page or the business care line |
| Daraja till settings, result codes, callback IPs, C2B version | Daraja portal and a small live payment |
| SMS price, sender name fee, allowed hours and approval time | Written quotes from two licensed providers |
| Record retention, tax on tips, invoicing deposits | Accountant |
| Deposit wording, marketing consent, minors | Kenyan advocate |
| How technicians are really paid, and what feels fair when sharing clients | The owner and each technician, separately |
| Whether commission-only or daily technicians count as employees | Kenyan advocate |
| How many walk-ins come, how long they wait and how many leave | Counting them at the salon for two weeks |
| How long to hold a place when a called client doesn't answer | The owner and receptionist |
| Real no-show rate and service prices | The salon's last 2–3 months of records |

Published Nairobi prices vary too much to use as defaults: gel manicures run about KSh 1,000–2,500 and basic acrylics KSh 1,500–8,000 across the listings found **[S]**.

---

# Appendix: Earlier notes

From the previous version of this file, tidied on 29 December 2026. **They may be out of date.** Descriptions of what a system does come from the marketing of one vendor, Prim, whose site we couldn't find.

## Nail services

- Manicures and pedicures
- Gel polish
- Acrylic and gel extensions
- Nail art and nail repair
- Soak-off
- Paraffin treatments
- Hand and foot treatments

## What Prim says a nail salon needs

| Area | Why it matters | What to keep track of |
|---|---|---|
| Appointments and walk-ins together | A notebook gets confusing at weekends and holidays | Booked clients, new walk-ins, who is free, waiting times, services in progress, checkout |
| Technician scheduling | People have different skills, hours and days off. Good records help share work fairly and show when more staff are needed | Who is available, clients served, services done, product sales, income, commission |
| Cash and M-Pesa | Linking each payment to a service means fewer missing payments | What was paid for, cash and M-Pesa totals, who did the service, discounts, whether income matches the day's work |
| Selling products | Salons earn from products as well as services | Polish, cuticle oil, hand cream, care kits, press-on nails, files, strengthening treatments, accessories |
| Client records | A returning client feels remembered, which builds loyalty | Contact details, past visits, preferred technician, purchases, how often they come, notes such as shape and colour |
| Missed appointments | They leave technicians idle and lose income | Confirmation, and rules for cancelling, rescheduling, deposits and lateness |
| Stock | Products run out or disappear unexplained | Gel polish, acrylic powder, tips, glue, monomer, base and top coats, files, buffers, acetone, cotton pads, cuticle products, disposables. Also what sells fast, runs low or needs reordering |
| Commission | Working it out by hand causes mistakes and arguments | Services and products by person, income, commission, performance over a period |
| Reports | A busy salon can still lose money | Daily, weekly and monthly sales, popular services, product sales, clients, staff, commission, payments, stock, branches |

## The original problem list

- **No reminders,** which leads to more no-shows.
- **No deposits.** Asking for M-Pesa separately and confirming it by hand is slow.
- **Double bookings.** Two clients are given the same slot.
- **Admin time** spent on bookings and calls.

## The original wish list

- Each technician has their own calendar, because each has different skills.
- Clients can book several services at once.
- An M-Pesa deposit, so clients commit before they arrive and technicians aren't left idle.
- Automatic reminders by SMS or email.
- No double bookings.
- Staff can see who is free.
- Add-ons with the main service, such as nail art per finger, French tips, gel top coat and extra length.
- The slot length adjusts for the extra time.
- The client sees the full price before arriving, so there are no surprises or under-quoting.
- Reports, such as which technicians and services are most in demand.
- A booking link to share on social media or the website, with no app needed.
- Clients pick a technician or the next free slot.

**References:** [Online nail booking system](https://webpinnpos.com/blog/nail-salon-booking-system-kenya) · [Collecting booking deposits by M-Pesa in Kenya](https://webpinnpos.com/blog/mpesa-deposit-booking-kenya)

## Learning links for developers

### Progressive web apps

- [What a PWA can do](https://whatpwacando.today/offline-support)
- [PWAs on MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [PWAs with Vite](https://vite-pwa-org.netlify.app)
- [Workbox](https://developer.chrome.com/docs/workbox/) and [service workers](https://developer.chrome.com/docs/workbox/service-worker-overview), from Chrome
- [Learn PWA, from web.dev](https://web.dev/learn/pwa)
- [PWAs, from Microsoft](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/#progressive-web-apps-on-windows:%7E:text=PWAs%20are%20just%20websites)

### Testing: learn the basics first

| Resource | Good for |
|---|---|
| *The Art of Unit Testing* (book) | Beginners. Readable tests that are easy to maintain |
| *Growing Object-Oriented Software, Guided by Tests* (book) | More advanced. How tests shape a design |
| *xUnit Test Patterns* (book) | A reference, once you have written many tests |
| [Testing JavaScript](https://www.testingjavascript.com/) | A course |
| [Kent C. Dodds' blog](https://kentcdodds.com/blog) | Articles |
| [JavaScript testing best practices](https://github.com/goldbergyoni/javascript-testing-best-practices) | A checklist |
| [Google Testing Blog](https://testing.googleblog.com/) | Articles |
| [Martin Fowler on testing](https://martinfowler.com/testing/) | Articles |

### Testing: tools

- [Jest](https://jestjs.io)
- [Vitest](https://vitest.dev)
- [Testing Library](https://testing-library.com/docs/)
- [Nock](https://www.npmjs.com/package/nock#how-does-it-work), to imitate outside services such as M-Pesa's Daraja
- [Supertest](https://www.npmjs.com/package/supertest), to test Express

### Testing: what to practise

| Topic | What to cover |
|---|---|
| Basics | Test suites, assertions, mocks, spies, setup and teardown, fake timers, async tests, and when not to use snapshots |
| Integration tests | Many backend bugs happen where parts meet. Cover Express routes, Prisma, PostgreSQL, Redis, BullMQ jobs and login checks. A common set of tools is Jest or Vitest, Supertest, a PostgreSQL test database, Prisma migrations and Docker Compose |
| Test-driven development | Even without using it daily, it helps you write code that is easier to test. Watch talks by Kent Beck, Uncle Bob and James Shore |
| Database tests | Booking, cancelling, payment confirmation, double booking, reminders and rollbacks. Check that the stored data changed, not only the returned value |
| Mocking | Imitate outside services such as M-Pesa and email. Redis can be imitated or real. Don't imitate your own business rules without a reason |
