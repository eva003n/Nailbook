# Proposals — Nailbook

**Last updated:** 30 December 2026

Ideas we **might** build. **Nothing here may be built until the owner approves it.** An approved proposal moves to [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md) and is removed from this file.

| Document | Its one job |
|---|---|
| [RESEARCH.md](./RESEARCH.md) | What we found out |
| **PROPOSALS.md** | What we might build |
| [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md) | What we have agreed to build |

**In this file**

1. [Open proposals](#open-proposals): waiting for the owner's decision
2. [Rejected proposals](#rejected-proposals): kept with the reason
3. [Interviews](#interviews): what to ask, and what we learned
4. [How a proposal moves](#how-a-proposal-moves)
5. [Adding a proposal](#adding-a-proposal)

---

## Open proposals

| ID | Idea | What would settle it | Suggested release |
|---|---|---|---|
| [PR-03](#pr-03-record-etims-invoice-numbers-at-checkout) | Record eTIMS invoice numbers at checkout | The owner and the accountant | 3 |
| [PR-04](#pr-04-repair-bookings) | Repair bookings | Interviews with clients and technicians | 3 |
| [PR-05](#pr-05-two-technicians-at-once) | Two technicians at once | Interviews with clients and technicians | 3 |
| [PR-13](#pr-13-pay-agreement-and-earnings) | Pay agreement and earnings | The owner's real pay terms, and each technician's view | 4 |
| [PR-14](#pr-14-leaving-the-salon) | Leaving the salon | What happened the last time someone left | 4 |

PR-03 to PR-05 came from [gaps found in competitors](./RESEARCH.md#problems-competitors-leave-unsolved). PR-13 and PR-14 came from [the technician's journey](./RESEARCH.md#the-technicians-journey-from-hiring-to-leaving).

### PR-03: Record eTIMS invoice numbers at checkout

| | |
|---|---|
| **Problem** | Every sale needs a tax invoice, whatever the size of the salon. Nothing shows the owner which sales are missing one |
| **Proposal** | Staff can type in the invoice number at checkout, and sales without one are listed. Automatic submission stays in release 5 |
| **Evidence** | [KRA's rule](./RESEARCH.md#tax) applies now. No competitor reviewed offers eTIMS |
| **What would settle it** | Answers from the owner and the accountant. Client interviews can't settle a tax question |
| **Suggested release** | 3, when checkout is built. This would move part of FR-TX-01 forward from release 5 |

### PR-04: Repair bookings

| | |
|---|---|
| **Problem** | Clients and technicians may argue over who pays for chips and lifting |
| **Proposal** | A short repair visit linked to the original booking, under a repair policy the client can read |
| **Evidence** | None yet, only judgement. No competitor reviewed mentions repairs |
| **What would settle it** | Interviews with 5–10 clients and technicians |
| **Suggested release** | 3 |

### PR-05: Two technicians at once

| | |
|---|---|
| **Problem** | A manicure and pedicure done one after the other may take longer than clients want |
| **Proposal** | A client booking both can choose two technicians at the same time |
| **Evidence** | None yet, only judgement. No competitor reviewed says it offers this |
| **What would settle it** | Interviews with 5–10 clients and technicians |
| **Suggested release** | 3 |

### PR-13: Pay agreement and earnings

| | |
|---|---|
| **Problem** | Commission can't be trusted until everyone agrees how it is worked out. One figure can also mean money expected, earned or already paid |
| **Proposal** | Each technician has a pay agreement: how they are paid, the rate, what it is worked out on, and its start date. They see three separate figures: **expected**, **earned** and **paid out**. Advances are recorded, a paid month is locked, and each person gets a monthly statement. Nothing is taken off pay automatically. Payroll and tax stay out of scope |
| **Evidence** | Some. Kenyan salons pay in several ways, and one competitor already shows staff their balance and advances, in our [research](./RESEARCH.md#the-technicians-journey-from-hiring-to-leaving) |
| **What would settle it** | The owner's real pay terms and answers to the [hard cases](./RESEARCH.md#hard-cases-to-decide), each technician's view, and an accountant's check |
| **Suggested release** | 4, with commission. The pay terms must be agreed before that work starts |

#### What we know so far

**Working answer, 29 December 2026.** Given by the project owner. Check it in the interviews before approving PR-13.

| Question | Working answer |
|---|---|
| How are technicians paid? | A salary **plus** commission |
| What is commission worked out on? | The price **after** the discount |

#### Assumptions to test

**Written 29 December 2026.** These are our best guesses, **not facts and not the owner's answers**. They let us plan until real users tell us more. Replace each one with what the interviews show.

| Question | Assumption for now | Why | How sure |
|---|---|---|---|
| What is the rate? | 20% of the service | The low end of the 20–40% in our [pay research](./RESEARCH.md#how-technicians-are-paid-in-kenya), which is paid on top of a salary. We start low because a rate is easier to raise than to cut. The source covers salons in general, not nails | Low |
| Does it differ by service or person? | No. One rate to begin with, but the owner can set a different one for a person | Easy to explain and check | Low |
| What about products they sell? | 10% of the product's price | The low end of the 10–15% in an international guide, in our [research](./RESEARCH.md#commission-rates-and-rules) | Low |
| Is product cost taken off first? | No | Technicians can check the sum themselves. A lower rate already leaves the salon money for products | Medium |
| The client gets a refund | Commission is cancelled in proportion: a full refund cancels it all, half cancels half. If the month is already paid, the owner decides what to do | Commission is for paid work. Taking money back from pay has legal limits, so nothing is automatic | Medium |
| A free repair | No commission on the repair. The original commission stays | The client pays nothing for the repair, and the first visit was completed and paid | Low |
| A no-show whose deposit is kept | No commission | No service was done. FR-CM-01 pays only for completed, paid services | Medium |
| Tips | All of the tip goes to the technician | It is a gift for their work, and is kept apart from salon income | Medium |

#### Example to show in the interviews

The 20% rate is our assumption, not the salon's real rate. Say so.

| Step | Amount |
|---|---|
| Price of the service | KSh 2,000 |
| Discount | KSh 200 |
| What the client pays | KSh 1,800 |
| Commission at 20% of KSh 1,800 | **KSh 360** |
| It would be KSh 400 if worked out before the discount | KSh 40 less for the technician |

**What this means:** when the salon gives a discount, the technician earns less too. Ask whether they know this and think it is fair.

**The weakest guess** is the free repair. If a colleague does it, they work for nothing while the first technician keeps the commission. Ask about this one carefully.

### PR-14: Leaving the salon

| | |
|---|---|
| **Problem** | When someone leaves, their future clients could arrive to find nobody. Their final pay is also easy to get wrong |
| **Proposal** | The owner sets a last working day. Clients can't book that person after it, and later bookings are listed to hand over or reschedule. Their login stops at the end of that day, or at once if the owner chooses. Their final commission and tips are shown, and their history stays |
| **Evidence** | Judgement only. Turning off a login is already covered by FR-LG-04 |
| **What would settle it** | What happened the last time someone left |
| **Suggested release** | 4 |

---

## Rejected proposals

They stay here so the same idea isn't debated again.

| ID | Idea | Decided | Why |
|---|---|---|---|
| PR-10 | Own time for each service, and "still learning" | 29 December 2026 | The salon has no junior technicians, so everyone uses the same planned time |

---

## Interviews

Some questions are about open proposals (**PR** numbers). Others are about requirements that are already approved (**FR** numbers). Those stay open because their numbers are first drafts, taken from what other salons publish. This salon's owner, technicians and clients have the final answers. Until then, the owner can change most of them in Settings.

**Before you start**

- Ask what happened **last time**, not "would you like this feature?". People tend to say yes to ideas.
- Ask every question **before** showing our assumptions, or people may just agree with them.
- **Talk to technicians one at a time, without the owner in the room**, or they may not be open about pay.
- Don't write names, phone numbers or what one person earns in this file.

### Questions for the owner

| About | Question | What we learned |
|---|---|---|
| Deposit amount (FR-PM-14) | How many clients missed their visit last month? Had any of them paid something first? |  |
| Free cancellation (FR-BK-17) | When a client last cancelled, how much notice did you get, and did you fill the time? *(Also ask the technicians.)* |  |
| Keeping the deposit (FR-PM-17) | What did you do the last time a client cancelled late or didn't come? |  |
| Service times (FR-SL-01) | How do you decide today how much time to give a booking? When was that last wrong? |  |
| Offering times (FR-SL-02 to 06) | How many people can be served at once, and how many can have a pedicure? When did you last run out of chairs? |  |
| Offering times (FR-SL-02 to 06) | Which days and hours were full last week, and which were empty? |  |
| Offering times (FR-SL-02 to 06) | When did you last ask a client to come earlier or later to fill the day? What did they say? *(Also ask the technicians.)* |  |
| Time off (FR-TS-06 to 10) | How do you keep track of leave and rest days today? |  |
| Sick-day cover (FR-TS-11) | When was someone last sick on a working day? What happened to each of their clients? *(Also ask the receptionist.)* |  |
| Pay (PR-13) | How is each technician paid, and what did last month's pay for one person look like, step by step? | Working answer: salary plus commission. The steps are not known yet, and 20% is only an assumption |
| Pay (PR-13) | The last time you gave a discount, a refund or a free repair, did it change the technician's pay? | Working answer: a discount does, because commission is worked out after it. Refunds and free repairs: only assumptions so far |
| Pay (PR-13) | What commission rate do you use? Is it the same for every service and every person? Why? |  |
| Pay (PR-13) | Do you take off the cost of products before working out commission? Show me the last time |  |
| Pay (PR-13) | When a client last didn't come but had paid something, who kept the money? Did the technician get any of it? |  |
| Leaving (PR-14) | When someone last left, what happened to their bookings, clients and final pay? |  |
| Tax invoices (PR-03) | Is the salon on eTIMS, and which tool issues the invoices? *(Also ask the accountant.)* |  |
| Tax invoices (PR-03) | How do you find a sale that has no invoice today? |  |
| Walk-ins (FR-WK-01 to 14) | How many people walked in last Saturday? How many were served, and how many left? *(Also ask the receptionist.)* |  |
| Walk-ins (FR-WK-01 to 14) | When did a walk-in last make a booked client wait? What did you do? |  |
| Walk-ins (FR-WK-01 to 14) | When someone last stepped out while waiting, how long did you keep their place? *(Also ask the receptionist.)* |  |
| Walk-ins (FR-WK-01 to 14) | When a booked client was last late, what did you do with the empty chair? If you gave it away, what happened when they arrived? *(Also ask the receptionist and technicians.)* |  |

### Questions for technicians

| About | Question | What we learned |
|---|---|---|
| Service times (FR-SL-01) | Which service ran over most recently? By how long, and what happened to the next client? |  |
| Service times (FR-SL-01) | Which service usually finishes early? |  |
| Service times (FR-SL-01) | Go through the 11 services: how long did your last one take? Which one varies most, and why? |  |
| Service times (FR-SL-01) | When you last removed an old set before a new one, how much time did it add? What about ombre or nail art? |  |
| Offering times (FR-SL-02 to 06) | What do you do between two clients, step by step? Is it different after a pedicure? |  |
| Offering times (FR-SL-02 to 06) | When did you last sit idle between clients? How long was it, and why? |  |
| Offering times (FR-SL-02 to 06) | Tell me about the last client who finished near closing time or lunch. When did you really stop? |  |
| Delays (FR-SL-07) | When you last ran late, what did you do about the next client? |  |
| Delays (FR-SL-07) | When a client last came late, what happened to the rest of your day? |  |
| Time off (FR-TS-06 to 10) | When did you last need time off or a different start time? How did you ask, and what happened? |  |
| Pay (PR-13) | When did you last disagree with your pay or feel unsure about it? What was missing? |  |
| Pay (PR-13) | How is your pay worked out? Ask this before showing the working answer |  |
| Pay (PR-13) | Think of the last time your client got a discount. What happened to your commission, and did you know beforehand? |  |
| Pay (PR-13) | Who pays for the gel, tips and files you use? Does it change your commission? |  |
| Pay (PR-13) | When did a client last get their money back? What happened to your commission? |  |
| Pay (PR-13) | When did you last redo nails for free? Who did the first set, and were you paid for the second? |  |
| Pay (PR-13) | When a client last didn't come, what did you lose? Did you get anything for that time? |  |
| Pay (PR-13) | What happens to a tip when the client pays by M-Pesa? |  |
| Pay (PR-13) | Show the example. Is this how it works for you? What is different? |  |
| Pay (PR-13) | How are walk-in clients shared between you today? When did that last feel unfair? |  |
| Repairs (PR-04) | How often do clients come back for repairs, and who pays? |  |
| Two technicians (PR-05) | Have two of you worked on one client at once? How did it go? |  |
| Walk-ins (FR-WK-01 to 14) | Tell me about the last walk-in you served. Who decided it would be you? |  |
| Walk-ins (FR-WK-01 to 14) | When did you last turn a walk-in away, or pass one to a colleague? Why? |  |

### Questions for clients

| About | Question | What we learned |
|---|---|---|
| Deposit amount (FR-PM-14) | When did you last pay a deposit for a service? How much was it, and how did you feel about it? |  |
| Deposit amount (FR-PM-14) | Have you ever decided not to book because of a deposit? What happened? |  |
| Time to pay (FR-PM-15) | When you last paid by M-Pesa for something you were booking, how long did it take? Did anything delay you? |  |
| Free cancellation (FR-BK-17) | When did you last cancel or change an appointment? How long before it, and why? |  |
| Keeping the deposit (FR-PM-17) | Have you ever lost a deposit? Did you go back to that business? |  |
| Service times (FR-SL-01) | At your last visit, how long did it take from sitting down to leaving? Was that what you expected? |  |
| Service times (FR-SL-01) | When you last had a manicure and pedicure on one visit, how long were you there? |  |
| Offering times (FR-SL-02 to 06) | The last time you booked nails, how long before the visit did you book? |  |
| Offering times (FR-SL-02 to 06) | The last time you booked, was the time you wanted free? If not, how far did you shift, or did you go elsewhere? |  |
| Delays (FR-SL-07) | When did you last wait at a salon after your booked time? How long, what were you told, and did you go back? |  |
| Repairs (PR-04) | When did you last have a chip or lifting? What happened, and who paid? |  |
| Two technicians (PR-05) | When did you last have a manicure and pedicure together? How long did it take, and was that a problem? |  |
| Walk-ins (FR-WK-01 to 14) | When did you last go to a salon without booking? How long were you told to wait, and how long was it really? |  |
| Walk-ins (FR-WK-01 to 14) | When did you last leave a salon because of the wait? How long had you waited? |  |

---

## How a proposal moves

```mermaid
flowchart LR
    A[Proposed] --> B[Waiting for evidence]
    A --> C{Owner decides}
    B --> C
    C -->|Approved| D[Moves to the requirements, removed from here]
    C -->|Rejected| E[Stays here with the reason]
```

| Step | What happens |
|---|---|
| **Who approves** | Only the owner, by naming the proposal, for example "I approve PR-13". A general request to write requirements or build something is not approval. **Why:** ideas and guesses must not become agreed requirements by accident |
| **Approved** | It gets a requirement number in [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md) and is removed from this file. The date is kept in [Approved proposals](./PRODUCT_REQUIREMENTS.md#12-approved-proposals). **Why:** each idea then lives in one place, and this file shows only what still needs a decision |
| **Its interview questions** | Unanswered ones stay above, under the new requirement number |
| **Rejected** | It stays here with the reason |

---

## Adding a proposal

Use the next number, **PR-19**. Numbers are never reused. Add it to the table, and answer five things:

1. The problem
2. The proposal
3. The evidence. If there is none, say so
4. What would settle it
5. The suggested release
