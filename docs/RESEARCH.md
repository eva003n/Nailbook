# Research: Nail Studio Management System for a Kenyan Business

**Researched:** 26 December 2026
**Scope:** An owner-led (salaried) nail salon in Kenya, built on the existing Nailbook stack. Booth rental and card checkout are out of scope, as in the PRD.

References to `BOOKING_WORKFLOW.md`, `PAYMENT_WORKFLOW.md`, `SECURITY.md` and ADRs mean older documents that have since been removed; they are in git history.

This is research, not a spec. Where it disagrees with a spec document, the disagreement is flagged so you can decide. It is not legal or tax advice.

**How sure each claim is**

| Tag | Meaning |
|---|---|
| **[P]** | Read on the primary source (KRA, ODPC, European Commission, Apple) |
| **[S]** | Secondary source: news, consultancy, vendor or open-source project |
| **[C]** | Checked in this repository's code |
| **[R]** | Recommendation or inference, not a sourced fact |

---

## 1. Summary

1. **Paid bookings may not be recorded today.** M-Pesa prompts can only be sent for `APPROVED` bookings, but the code that records the result ignores every booking that isn't `COMPLETED` or `NO_SHOW`. Fix this before anything else (section 3).
2. **The biggest missing piece is the technician.** The system treats the salon as one chair, so a 3-chair salon can only take one booking at a time. Technician choice, walk-ins, commission and staff schedules all depend on fixing this.
3. **Payment needs a ledger, not one payment per booking.** Deposits, balances, split payments, tips, refunds and retail sales can't fit the current one-to-one design.
4. **Tax invoicing applies to small salons too.** KRA says everyone in business must be on eTIMS, not only VAT-registered businesses. None of the Kenyan competitors reviewed mention eTIMS on the pages read.
5. **Recommended order:** fix payments → technicians and calendar → deposits → checkout and walk-ins → stock and commission → eTIMS and reports.

---

## 2. What a complete system needs

Status is for this repository as of today **[C]**.

| Area | What it must do | Status |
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
| Reminders | 24-hour and 1-hour messages, replies to cancel or move | Specified; check end to end |
| Reports | Revenue, no-shows, technician and service performance | Partial: dashboard totals |
| Tax invoices | eTIMS invoice per sale | Missing |
| Privacy | Consent, export, deletion, breach process | Partial |

### Kenyan competitors

All features and prices are the vendors' own claims **[S]**. "—" means not mentioned on the page read, not that it doesn't exist.

| Product | Price per month | Deposits | POS | Stock | Commission | Tips |
|---|---|---|---|---|---|---|
| [Podium](https://podium.co.ke/) | KSh 4,500–8,500 | — | Yes | Yes | Yes | Yes |
| [Miali](https://www.miali.app/ke) | KSh 0–1,495, plus KSh 10 per confirmed online booking | Paid plans | — | — | — | — |
| [Mauzify](https://www.mauzify.co.ke/) | KSh 0–4,999 | Coming soon | — | — | — | — |
| [DMly](https://dmly.io/ke/salons/) | In USD, not on page | Yes, 1–99% per service | — | — | — | — |
| [Styled By Us](https://styledbyus.co.ke/blog/introducing-styled-by-us) | Not stated | Yes | — | Yes | Yes | — |
| [WebpinnPOS](https://webpinnpos.com/blog/nail-salon-booking-system-kenya) | Not on page | Yes | Partial | — | — | — |

**What this means [R]:**

- Podium has the closest full feature set, but its page doesn't describe booking deposits.
- Nobody reviewed mentions eTIMS, split payment or offline use. Those are possible ways to stand out.
- Useful ideas to copy: Miali releases a slot if the deposit isn't paid within 1 hour, Styled By Us uses a 15-minute grace period for lateness, and DMly fills cancelled slots from a waitlist.

---

## 3. Problems found in the current code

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

Don't add the index from item 3 as written. It allows one booking per start time for the *whole salon*, so it would block two technicians from starting at 10:00. Use the constraint in section 4.


---

## 4. Technicians, calendar and walk-ins

### Data model [R]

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

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- tsrange, because Prisma DateTime columns here are TIMESTAMP(3) holding UTC
ALTER TABLE booking_segments
  ADD CONSTRAINT no_technician_overlap
  EXCLUDE USING gist (
    technician_id WITH =,
    tsrange(starts_at, blocked_until, '[)') WITH &&
  ) WHERE (active);
```

- `[)` lets one booking end at 11:00 and the next start at 11:00.
- Set `active = false` when a booking is cancelled, expired or a no-show.
- Prisma's schema language can't express this, so add it as raw SQL using `prisma migrate dev --create-only` **[R]**. Check that your host allows the extension.
- Turn the database's overlap error (`23P01`) into the existing "slot taken" response and offer the next slots.

### Finding slots [R]

```
for each qualified technician (or the one the client chose):
    free time = shift − time off − active segments
    offer starts where duration + add-ons + buffer fits
"any technician" = all of those slots combined
```

Choose the technician when the booking is saved, not when slots are shown. A fair default is the qualified person with the fewest booked minutes that day. If the constraint rejects the save, try the next person.

### Walk-ins [R]

1. Reception records name, services and, optionally, phone.
2. The system suggests whoever can finish **before their next booking**, not just whoever is idle.
3. If nobody is free, the client joins a queue with an estimated wait.
4. Starting the service creates a segment, so online slots update at once.

Track `WAITING → IN_SERVICE → DONE`, or `LEFT`. The `LEFT` count shows how much business is lost on busy days. Let a walk-in give no phone number: `customers.phone` is currently required.

---

## 5. Deposits and no-shows

**Evidence.** Reviews of healthcare appointments found that text reminders improve attendance ([Cochrane review](https://pubmed.ncbi.nlm.nih.gov/24310741/)) **[S]**. I found no independent study of deposits or reminders in salons. Treat the PRD's "30% to below 15%" as a target and measure the real starting rate first.

**Suggested starting policy [R].** The owner should confirm it.

| Rule | Starting point | Basis |
|---|---|---|
| Deposit | 20–30% of the price | [WebpinnPOS guidance](https://webpinnpos.com/blog/mpesa-deposit-booking-kenya) **[S]** |
| Hold while paying | 15 minutes, then release the slot | Miali allows 1 hour |
| Free cancellation | Over 24 hours before | WebpinnPOS suggests 24 or 48 hours |
| Late cancellation or no-show | Deposit kept | Common vendor advice |
| Late arrival | 15-minute grace period | Styled By Us |
| Salon cancels | Always refund in full | Fairness |

**Legal point.** Section 80 of the Consumer Protection Act says a supplier must refund a consumer who cancels "unless the contrary is provided for in the agreement" **[S]** ([text](https://www.sheriaplex.com/kenya-acts/5454-section-80-obligations-on-cancellation)). So show the deposit terms *before* payment, require a tick, and store the version and time accepted. Have a Kenyan advocate review the wording.

**Approval clashes with deposits.** Today the owner approves first and the client pays later. That leaves the slot unpaid and makes the client wait. Two better options:

- **Recommended:** a paid deposit confirms the booking automatically. The owner can still cancel with a refund.
- Keep approval only for new clients, long appointments or custom nail art.

### SMS to clients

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

## 6. M-Pesa payments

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
- **Text limits:** 12 characters for the account reference, 13 for the description. `WN-2026-00123` is 13 characters and "Booking payment" is 15, so check how both are handled.
- **Code `2001` is disputed.** One source says wrong PIN, another says bad credentials. Don't alert the admin on it until tested.
- **Reversals** need an initiator name and security credential, and reportedly work only for payments received. Start with owner-made refunds recorded in the app, and automate later.
- **Direct payments to the till** never touch the booking flow. Register C2B URLs, and list unmatched receipts for staff to assign.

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

## 7. Stock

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

**Allergies.** Acrylates such as HEMA are a recognised cause of nail-product allergy ([review](https://pubmed.ncbi.nlm.nih.gov/29327355/)) **[S]**. A client allergy flag is useful, but it is health data. See section 9.

---

## 8. Commission, tips and pay

**Rates.** I found no reliable Kenyan figures. International guides cite around 50/50 for services and 10–15% for retail ([Zenoti](https://www.zenoti.com/thecheckin/salon-commission-structure)) **[S]**. Those suit commission-only pay, not salary plus commission. Use the salon's real rates.

**Design [R]:**

- Rules by technician, service category or product, with a start date so old months never change.
- Decide whether commission is on the price before or after discounts and product cost. This is the most common cause of disputes, so write it down.
- Earn commission when the service is completed **and** paid. Reverse it on refund.
- Save each earned amount with the rate used, then lock the month once paid.
- Record tips separately. They belong to the technician and must not count as salon revenue.
- Technicians see only their own earnings.

**Payroll.** Don't build it. Export gross pay for an accountant or payroll tool. For reference, 2026 rates are **[S]** ([guide](https://ujiraflow.com/blog/kenya-payroll-deductions-paye-nssf-shif-housing-levy)):

| Item | Employee | Employer |
|---|---|---|
| NSSF | 6%, max KSh 6,480 | Same |
| SHIF | 2.75%, min KSh 300 | — |
| Housing Levy | 1.5% | 1.5% |
| PAYE | 10–35%, less KSh 2,400 relief | — |

Ask the accountant how tips and commission are taxed. I found no source for it.

---

## 9. Tax and privacy rules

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

## 10. Reports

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

## 11. App and connection

- **iPhone notifications work only if the app is added to the Home Screen**, on iOS 16.4 or later ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). The owner uses an iPhone, so add an install guide to onboarding and a "send test notification" button.
- **Don't depend on browser storage on iPhone.** Reports conflict on whether installed apps are exempt from Safari's 7-day clean-up. Treat it as a cache.
- **Offline [R]:** let staff *read* today's schedule offline. Don't allow offline bookings, because they would cause double booking. If offline cash sales are needed later, give each a unique ID on the device so a repeated upload can't duplicate it.
- **Booking page:** clients will open it from social media links on mobile data. Keep it light and test it inside those apps' built-in browsers.

---

## 12. Recommended build order

Each phase is useful by itself.

| Phase | Build | Done when |
|---|---|---|
| **0. Fix payments** | Section 3 items 1, 4, 5, 6, 8, 9 | A paid `APPROVED` booking shows as paid with its receipt; repeated and late callbacks change nothing; 07:00 opening shows as 07:00 |
| **1. Technicians** | Technicians, skills, shifts, time off, segments, overlap constraint | Two technicians can be booked at 10:00; 50 simultaneous requests for one slot create one booking |
| **2. Deposits** | Sales and payments model, deposit rules, slot hold, policy acceptance, refunds | An unpaid hold frees itself; a payment arriving after release reaches the review list |
| **3. Front desk** | Walk-in queue, add-ons, checkout, split payment, tips, day-end close | KSh 1,000 cash + KSh 1,500 M-Pesa settles one bill; the day-end difference is shown |
| **4. Back office** | Stock, commission, technician statements | Selling a product lowers stock; a refund reverses commission |
| **5. Compliance and growth** | eTIMS, consent split, data export, full reports, rebooking reminders | Every sale has an invoice number or appears on a "missing invoice" list |

Until phase 5, record eTIMS invoice numbers by hand.

**Moving existing data:** create one default technician, turn each current booking into one segment, and resolve overlaps before adding the constraint. Turn each current payment into a sale with one payment.

**Leave out for now:** multiple branches, loyalty points, payroll and card payments.

---

## 13. Decisions for the owner

1. Does a paid deposit confirm the booking automatically, or does the owner still approve?
2. What are the deposit amount, cancellation window and lateness rule?
3. Till or Paybill, and which number is already in use?
4. What are the real commission rates, and are they before or after discounts?
5. How many technicians and stations are there, and who can do what?
6. What are the yearly turnover and staff count? These decide VAT, turnover tax and ODPC registration.
7. Is the salon already on eTIMS, and with which tool?

## 14. Still to verify

| Question | Check with |
|---|---|
| Current till fees after 31 October 2026 | Safaricom tariff page or the business care line |
| Daraja till settings, result codes, callback IPs, C2B version | Daraja portal and a small live payment |
| SMS price, sender name fee, allowed hours and approval time | Written quotes from two licensed providers |
| Record retention, tax on tips, invoicing deposits | Accountant |
| Deposit wording, marketing consent, minors | Kenyan advocate |
| Real no-show rate and service prices | The salon's last 2–3 months of records |

Published Nairobi prices vary too much to use as defaults: gel manicures run about KSh 1,000–2,500 and basic acrylics KSh 1,500–8,000 across the listings found **[S]**.

---

# Appendix: Earlier notes

From the previous version of this file, without the parts on messaging automation. Some feature descriptions come from a vendor's marketing (Prim).

## Nail services
Manicures
Pedicures
Gel polish
Acrylic extensions
Gel extensions
Nail art
Nail repair
Soak-off services
Paraffin treatments
Hand and foot treatments

### Manage Appointments and Walk-In Customers Together
Many Kenyan nail salons serve both appointments and walk-in customers. Managing the two groups using a notebook can create confusion, especially during weekends, holidays and other busy periods.

Helps the team record scheduled appointments while maintaining visibility over customers who arrive without bookings.

An organised process helps receptionists:

Confirm scheduled customers
Record new walk-ins
Assign available technicians
Estimate customer waiting times
Monitor services in progress
Complete checkout after the service
This creates a smoother experience for customers and employees.
### Nail Technician Scheduling
Different technicians may have different skills, working hours and days off. Some may specialise in acrylic extensions, while others focus on nail art, gel polish or pedicures.

Nail Salon Booking Software Kenya helps managers organise employee schedules and assign services to the appropriate technicians.

Managers can use employee information to monitor:

Technician availability
Customers served
Services completed
Product sales
Revenue generated
Commission earned
Better visibility helps the salon distribute work fairly and identify when additional technicians may be required.


### M-Pesa and Payment Management
Cash and M-Pesa are common payment methods in Kenyan nail salons.

Helps the salon connect a completed service with the corresponding payment record. The business can record supported payment methods and review daily totals.

This makes it easier to answer questions such as:

Which services were paid for?
How much was collected through M-Pesa?
How much cash was received?
Which technician completed the service?
Were any discounts applied?
Does the recorded income match the day’s services?
Organised payment records help reduce missing transactions and improve accountability.
### Point of Sale for Nail Services and Products
Modern nail studios often earn income from services and retail products. A suitable point-of-sale system should handle both areas.

Prim allows the business to record services and products during checkout. Products may include:

Nail polish
Cuticle oil
Hand cream
Nail care kits
Press-on nails
Nail files
Strengthening treatments
Beauty accessories
A connected POS system helps update sales reports while maintaining more accurate product records.


### Customer Records and Service History
Remembering every customer’s nail preferences can be difficult, especially when the business serves many people.

Maintain customer profiles containing useful information such as:

Contact details
Previous appointments
Services received
Preferred technician
Purchase history
Visit frequency
Relevant customer notes
When a customer returns, the team can review their history and provide a more personalised experience.

For example, a technician may see that the customer normally chooses a particular nail shape, colour or service package. This attention to detail can strengthen customer loyalty.

### Reduce Missed Appointments
Missed appointments leave technicians idle and reduce the salon’s potential income. Proper booking records and appointment reminders can help customers remember their scheduled visits.

Nail salons can also introduce clear booking policies, including:

- Appointment confirmation
- Cancellation deadlines
- Rescheduling procedures
- Deposit requirements
- Late-arrival policies

### Manage Nail Products and Inventory
Nail salons use numerous products during daily services. Without proper inventory records, products can run out unexpectedly or disappear without explanation.

Helps businesses track items such as:

Gel polish
Acrylic powder
Nail tips
Nail glue
Monomer
Base coats
Top coats
Nail files
Buffers
Acetone
Cotton pads
Cuticle products
Disposable supplies

Better inventory visibility helps managers identify fast-moving products, low-stock items and products that may need to be reordered.

### Calculate Nail Technician Commissions
Many nail salons compensate technicians using a salary, commission or a combination of both. Manual commission calculations can cause errors and disagreements.

Prim connects recorded services and product sales with employee activity. This gives the manager clearer information when preparing commissions.

The owner can review:

Services completed by each technician
Revenue generated
Products sold
Applicable commission
Performance over a selected period
Transparent records build trust between management and employees.

### Reports for Nail Salon Owners
A busy salon can appear successful while still experiencing revenue leakage, high expenses or poor stock control. Reports help owners understand what is happening behind daily activity.

Provides business information that can help you monitor:

Daily sales
Weekly and monthly performance
Popular nail services
Product sales
Customer activity
Employee performance
Commission records
Payment totals
Inventory movement
Branch performance
These reports help owners make decisions using recorded information instead of assumptions.

## Problem
- **No remainders** - which increases the rate of no shows
- **No deposits** - no collection of deposits during booking to acoid the high friction of a separate Mpesa request and confirming payment
- **Double bookings** assigning two clients the same slot 
- **Admin time** managing bookings and calls
## Requirements
- Each technician should have their own calendar, since each has different skills
- Enable multiservice booking for clients
- Collect Mpesa deposit to cut down on no shows, making the client to commit before arrival preventing slot loss and technicians being idle

- Automated appointment reminders via SMS or email
- Prevent double bookings
- Visibility into technicians schedules, to no which one is free
- Support add on services attach to core services during booking like nail art per finger, French tips, gel top coat, extra-length extensions.
- Slot length must adjust automatically to account for extra time
- Client sees the full price before they arrive: no surprises, no under-quoting by a technician trying to be accommodating.
- Reports, for example show which technicians and services are in high demand
- Shareable website booking link for social media or the salon website; no app needed
- Clients pick a preferred technician or next available slot  


## References
- [Online nail booking system](https://webpinnpos.com/blog/nail-salon-booking-system-kenya)
- [Collecting Booking Deposits via M-Pesa in Kenya](https://webpinnpos.com/blog/mpesa-deposit-booking-kenya)



## Progressive web apps
- [Learn what PWA can do ](https://whatpwacando.today/offline-support)
- [PWA from mdn docs](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [PWA using vite](https://vite-pwa-org.netlify.app)
- [Chrome docs on workbox](https://developer.chrome.com/docs/workbox/)
- [Chrome docs on service workers](https://developer.chrome.com/docs/workbox/service-worker-overview)
- [PWA docs from Web.dev](https://web.dev/learn/pwa)
- [PWA docs from miscrosoft](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/#progressive-web-apps-on-windows:%7E:text=PWAs%20are%20just%20websites)
## Testing
### Learn testing fundamentals first (most important)
- [The Art of Unit Testing]()
Great introduction to writing readable, maintainable unit tests.
Best if you're relatively new to testing.
- [Growing Object-Oriented Software, Guided by Tests]()
More advanced.
Shows how tests influence software design.
- [xUnit Test Patterns]()
Often considered the reference book on testing patterns.
Best once you've written a fair number of tests.


- [Testing course from testingjavascript.com](https://www.testingjavascript.com/)
- [Testing blog from kentcdodds](kentcdodds.com/blog)
- [JavaScript Testing Best Practices](https://github.com/goldbergyoni/javascript-testing-best-practices)
- [Google testing blog](https://testing.googleblog.com/)
- [Martin flowler blog on testing](https://martinfowler.com/testing/)

### Testing tool usage
- [Jest documentation](https://jestjs.io)
- [Vitest documentation](https://testing-library.com)
- [Testing library docs](https://testing-library.com/docs/)
- [Mocking external services(Daraja API) with Nock](https://www.npmjs.com/package/nock#how-does-it-work)
- [Supertest, testing http(Express)](https://www.npmjs.com/package/supertest)

Topics to learn:

Test suites
Assertions
Mock functions
Spies
Setup/teardown
Fake timers
Async testing
Snapshot testing (know when not to use it)

Learn integration testing

Many backend bugs occur where components interact, so integration tests are extremely valuable.

For your stack, learn how to test:

Express routes
Prisma queries
PostgreSQL
Redis
BullMQ jobs
Authentication middleware

A common stack is:

Jest or Vitest
Supertest
PostgreSQL test database
Prisma migrations
Docker Compose for test services
4. Learn Test-Driven Development (TDD)

Whether or not you adopt TDD daily, practicing it helps you design code that's easier to test.

Watch:

Kent Beck talks on TDD
Uncle Bob demonstrations
James Shore videos
5. Learn how to test databases

For your Wanny's Nails backend, this is especially important.

Practice writing tests for:

Booking creation
Booking cancellation
Payment confirmation
Preventing double booking
Reminder scheduling
Transaction rollbacks

A good integration test should verify that the database state changes as expected, not just that a function returns the right value.

6. Learn mocking properly

Understand the trade-offs between real dependencies and mocks.

Know when to:

Mock external APIs (e.g., M-Pesa)
Mock email providers
Mock Redis (or use a real Redis instance in integration tests)
Avoid mocking your own business logic unnecessarily
