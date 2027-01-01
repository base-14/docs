---
title: 'Understanding SLOs: Purpose, Parts, and Examples'
sidebar_label: Understanding SLOs
sidebar_position: 1
description:
  What a service level objective is, the problems it solves, how SLIs, targets,
  and error budgets fit together, and examples of good and bad SLOs.
keywords:
  [
    what is an slo,
    why slo,
    slo examples,
    good slo,
    bad slo,
    sli vs slo vs sla,
    error budget,
    error budget policy,
    alert fatigue,
    base14,
    scout,
  ]
---

import ThemedImage from '@theme/ThemedImage';

# Understanding SLOs

A service level objective (SLO) is a target for how often a service does what
its users expect, over a period of time. For example:

> 99.9% of checkout requests succeed over the last 30 days.

That one sentence says what is measured, how good it must be, and over how
long. This page explains the problem SLOs solve, the parts of an SLO, and what
separates a good SLO from a bad one.

<ThemedImage
  alt={
    'Four steps: checkout requests, good or bad, become an SLI of ' +
    '99.95%, compared with a 99.9% target over 30 days, leaving a ' +
    '0.1% error budget that is half used'
  }
  sources={{
    light: '/img/slos/slo-anatomy.svg',
    dark: '/img/slos/slo-anatomy-dark.svg',
  }}
/>

---

## The Problem SLOs Solve

Every team wants reliable services, but few agree on what "reliable enough"
means. Without SLOs, teams usually run into the same four problems:

- **Nobody agrees on "reliable enough."** One person thinks a few failed
  requests a day is fine; another files an incident for each one. Every
  outage turns into a debate about whether it mattered.
- **100% is the default.** If no target is written down, the target is
  100%. No real system reaches it: networks drop packets, deploys restart
  pods, and dependencies fail. Each step closer costs more and slows releases,
  while users rarely notice the difference between 99.95% and 100%.
- **Alerts fire on symptoms nobody feels.** Alerts on CPU, memory, or a single
  error spike wake people for problems users never saw. After enough false
  alarms, people stop trusting alerts and miss the one that matters.
- **Shipping and stability pull against each other.** Product wants to ship
  faster; operations wants fewer changes. With no shared measure, the louder
  side wins.

An SLO turns "reliable enough" into one number that engineers, product, and
support read the same way:

| Problem | Without SLOs | With SLOs |
| ------- | ------------ | --------- |
| What counts as reliable | Each person has their own idea | One written target, such as 99.9% of checkout requests succeed over 30 days |
| How much failure is acceptable | None, in theory | The error budget: a known amount of failure the target allows |
| What to alert on | Machine metrics and single spikes | How fast the budget is used up, measured on what users feel |
| Ship or stabilize | Decided by opinion | Budget left: keep shipping. Budget running out: put reliability first |
| Reporting to customers | Uptime numbers picked after the fact | The same SLI history the team works from every day |

---

## The Parts of an SLO

| Part | Question it answers | In the example |
| ---- | ------------------- | -------------- |
| **SLI** (service level indicator) | What share of events were good? | The share of checkout requests that succeeded |
| **Target** | What share must be good? | 99.9% |
| **Window** | Over what period? | The last 30 days, rolling forward |
| **Error budget** | How much failure does the target allow? | 0.1% of checkout requests |
| **Budget left** | How much of the budget is not used yet? | 100% means no bad events; 0% means exactly at the target; below 0% the target is missed |
| **Burn rate** | How fast is the budget being used? | 1× uses it up exactly over the window; 2× in half the window |

The SLI is the measurement; the SLO is the SLI plus a target and a window. In
Scout, you build the SLI from APM data or OpenTelemetry metrics you already
send. See [Create and Edit SLOs](./create-and-edit.md).

### SLI, SLO, and SLA

| Term | What it is | Who it is for | Example |
| ---- | ---------- | ------------- | ------- |
| **SLI** | A measurement | The team | 99.95% of checkout requests succeeded this month |
| **SLO** | A target on that measurement | The team and product | 99.9% must succeed over 30 days |
| **SLA** | A contract with a penalty | Customers | Below 99.5% in a month, customers get a credit |

Set the SLO stricter than the SLA. The gap between them is the time the team
has to fix a problem before the contract is at risk.

<ThemedImage
  alt={
    'A scale from 99% to 100% with the SLA at 99.5%, the SLO at ' +
    '99.9%, and the measured SLI at 99.95%; the band between SLA ' +
    'and SLO is the room to fix before the SLA is at risk'
  }
  sources={{
    light: '/img/slos/slo-sli-slo-sla.svg',
    dark: '/img/slos/slo-sli-slo-sla-dark.svg',
  }}
/>

---

## The Error Budget

A target below 100% leaves room for some failure. That room is the **error
budget**, and it grows quickly as the target drops. For a 30-day window:

| Target | Bad events allowed | Full downtime allowed |
| ------ | ------------------ | --------------------- |
| 99% | 1 in 100 | 7 h 12 min |
| 99.5% | 1 in 200 | 3 h 36 min |
| 99.9% | 1 in 1,000 | 43 min |
| 99.95% | 1 in 2,000 | 22 min |
| 99.99% | 1 in 10,000 | 4 min |

Each extra nine cuts the budget by ten and usually costs far more to reach.

The budget gives the team a simple rule:

- **Plenty left:** release often, run experiments, and do planned maintenance.
- **Running low:** slow down risky changes and spend the time on reliability.
- **Gone:** the target is missed. Fix what is burning it before adding new
  risk.

<ThemedImage
  alt={
    'Budget left over 30 days: it drops after a bad deploy on day ' +
    '6, falls steadily from a slow query, and reaches 15% on day ' +
    '24, into the running low zone; zones say keep shipping, slow ' +
    'down risky changes, and fix what burns it first'
  }
  sources={{
    light: '/img/slos/slo-error-budget.svg',
    dark: '/img/slos/slo-error-budget-dark.svg',
  }}
/>

Spending budget is not a failure. An untouched budget often means the target
is stricter than users need, or the team could have shipped faster.

### An Example

The checkout team sets an SLO: 99.9% of checkout requests succeed over the
last 30 days.

1. A deploy makes every checkout fail for 10 minutes. The SLO page shows the
   **burn rate** jump and about a quarter of the budget used. The team rolls
   back; nobody argues whether it was serious, because the number says so.
2. Later, a slow database query adds a steady trickle of failures. No single
   spike is big enough to page anyone, but the budget keeps draining faster
   than the target allows.
3. The budget drops to 15% and the SLO turns **At risk**. The team holds a
   risky migration until the budget recovers, and fixes the slow query first.

---

## What Makes a Good SLO

A good SLO:

- **Measures what users feel**, such as failed requests or slow pages, not
  CPU or memory.
- **Is a ratio**, good events out of all valid events, so it stays fair as
  traffic grows or shrinks.
- **Has a target below 100%** and a little below how the service runs today,
  so there is a budget to spend.
- **Covers a user journey that matters**, such as sign-in, search, or
  checkout, not every endpoint.
- **Has an owner and a response.** When the budget runs low, someone knows
  what to do.

### Good and Bad Examples

| Bad SLO | Why it falls short | Better SLO |
| ------- | ------------------ | ---------- |
| CPU stays under 80% | Users don't feel CPU. A busy server can serve every request fine | 99.9% of checkout requests return without a server error over 30 days |
| 100% availability | No budget at all: every dropped request is a breach, so the SLO is always red and gets ignored | 99.9% availability over 30 days |
| Average latency under 200 ms | An average hides the slow tail. Many users can wait seconds while the average looks fine | p95 latency under 300 ms in 99% of 5-minute slices over 30 days |
| Fewer than 100 errors a day | A fixed count breaks when traffic changes: fine on a quiet day, missed on a busy one | 99.5% of payment calls succeed over 30 days |
| 99.999% for an internal nightly report | Far stricter than anyone needs. The team spends effort on nines nobody notices | 99% of nightly export jobs succeed over 30 days |
| One SLO for every endpoint | Dozens of SLOs, most for routes nobody uses. The important ones get lost | A few SLOs on key journeys: sign-in, search, and checkout |
| All requests, health checks included | Health-check pings almost never fail and hide real failures | Only real user routes, with health checks filtered out |

### Building Them in Scout

- **Availability:** choose **By Count** and set good events to span status
  **No error**.
- **Latency:** measure a percentile, not the average. Choose **By Time
  Slices**, measure each 5-minute slice by p95 latency, and call a slice good
  when it is under your limit.
- **Many clusters or tenants:** use **Group by**, so a single bad cluster
  stands out instead of hiding in the total.

### Choosing a Target

1. Start from today. The editor's 7-day preview shows what the SLI has been,
   so you don't guess.
2. Set the target a little below that, so normal days leave budget to spare.
3. Watch it for a few weeks. If the budget is never touched, tighten the
   target; if it is always gone and users are happy, loosen it.

Editing the target later starts a new revision and keeps the history. See
[Edit an SLO](./create-and-edit.md#edit-an-slo).

---

## Next Steps

| Page | What it covers |
| ---- | -------------- |
| [SLOs in Scout](./index.md) | The SLO list, filters, and what each status means |
| [Create and Edit SLOs](./create-and-edit.md) | The four-step editor, the 7-day preview, revisions, and deleting an SLO |
| [SLO Details](./slo-details.md) | An SLO's own page: cards, SLI history, budget and burn charts, groups, and changes |
| [How SLOs Are Calculated](./how-slos-are-calculated.md) | 5-minute buckets, how the status is chosen, a new SLO's first hour, and revisions |

---

## FAQ

### Is an SLO the same as an SLA?

No, an SLA (service level agreement) is a contract with a customer that
carries a penalty, such as a refund, when it is missed. An SLO is an internal
target, usually stricter than the SLA, so the team sees trouble and fixes it
before the SLA is at risk.

### Why not just aim for 100%?

A 100% target leaves no error budget. Every small failure breaches it, so the
SLO stops telling you anything, and reaching it would cost far more than users
would notice.

### How many SLOs should a service have?

Usually two or three: one for availability and one for latency on each key
journey. More than that is hard to watch and act on.

### Which window should I pick?

30 days suits most services: long enough to smooth out one bad hour, short
enough to show recent trouble. Use 7 days to react faster, or 90 days for
targets reported to customers each quarter.

### Do SLOs replace my other alerts?

No, SLOs cover what users feel, not everything. Keep alerts for things an SLO
can't see in time, such as a disk about to fill or a certificate about to
expire.

### Who should own an SLO?

The team that runs the service. They pick the target with product, watch the
budget, and decide what to do when it runs low.

---

## Related Guides

- [Notification Policies](../../operate/alerts/notification-policies.md) -
  Route alerts for problems an SLO can't see in time
