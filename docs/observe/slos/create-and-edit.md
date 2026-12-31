---
title: Create and Edit SLOs in base14 Scout
sidebar_label: Create and Edit SLOs
sidebar_position: 3
description:
  Create an SLO in base14 Scout in four steps, check it against the last 7
  days before saving, and edit or delete it later without losing its history.
keywords:
  [
    create slo,
    edit slo,
    sli query,
    by count,
    by time slices,
    error budget target,
    slo preview,
    slo revisions,
    base14 scout,
  ]
---

import ThemedImage from '@theme/ThemedImage';

# Create and Edit SLOs

The SLO editor walks through four steps: how to measure, what a good event
is, the target and window, and a name. A preview beside the form runs your
query over the last 7 days, so you can see how the SLO would have done before
you save it.

<ThemedImage
  alt={
    'The new SLO editor: By Count selected in step 1, an APM query over ' +
    'two services in step 2, and a preview of the last 7 days with the ' +
    'achieved SLI, breached days, and suggested targets'
  }
  sources={{
    light: '/img/slos/editor-measure.png',
    dark: '/img/slos/editor-measure-dark.png',
  }}
/>

Above the steps, a sentence restates the SLO in plain words as you fill it in,
such as "99.5% of requests to checkout and payments in production over 30
days are good."

---

## Before You Start

- You need the Grafana **Editor** or **Admin** role.
- The services you want to measure must already send APM data or
  OpenTelemetry metrics to Scout. Service names come from the `service.name`
  resource attribute, and environments from the `environment` attribute, as in
  [APM](../apm/getting-started.md#before-you-start).

On the SLO list, click **+ New SLO** to open the editor.

---

## Step 1: Choose How to Measure

| Option | What it counts | Example |
| ------ | -------------- | ------- |
| **By Count** | Good events ÷ (good + bad events) | 99.9% of requests succeed |
| **By Time Slices** | The share of 5-minute slices that meet a condition | p95 latency under 300 ms 99% of the time |

Choose **By Count** when every request matters equally, such as availability.
Choose **By Time Slices** when you care about a statistic over time, such as
latency percentiles or a gauge staying in range. This choice can't change
later: to switch, create a new SLO.

---

## Step 2: Define the SLI

1. Pick the source: APM data or a metric.
2. Pick the services and their environment. One SLO can cover several
   services.
3. Add filters that both sides share, such as an operation or a route.

<ThemedImage
  alt={
    'Step 2, Define the SLI: APM requests for two services in one ' +
    'environment, good events where span status is No error, and bad ' +
    'events set to Everything else'
  }
  sources={{
    light: '/img/slos/editor-sli.png',
    dark: '/img/slos/editor-sli-dark.png',
  }}
/>

Then, for **By Count**:

1. Set the conditions for a **good** event.
2. Set the conditions for a **bad** event, or click **Everything else** to make
   bad every event in scope that is not good.
3. On metrics, each side can add more metrics.

For **By Time Slices**, pick what each 5-minute slice is measured by, such as
p95 latency, then set when a slice is good: below, at most, above, at least,
or between two values.

To measure each value of an attribute on its own, such as each cluster or
tenant, add it under **Group by**. Each group is then measured against the
same target and shows up separately on the
[SLO's page](./slo-details.md#grouped-slos).

If an event matches both the good and the bad query, the editor shows **Some
events are in both queries** and you can't save until each event is in one
query.

---

## Step 3: Set Target and Window

1. Type the **Target** as a percentage, such as `99.9`.
2. Pick the **Window**: **7d**, **30d**, or **90d**. The SLI is always
   measured over the most recent window, moving forward every 5 minutes.
3. Choose what to do with **5-minute buckets without events**:
   - **Exclude**: leave them out, so quiet periods don't count either way.
   - **Count as good**: treat them as good.
   - **Count as bad**: treat them as bad, for things that should never go
     quiet.

Under the fields, the editor states the error budget the target gives you, for
example "Error budget: 0.1% may be bad in any rolling 30d". For By Time Slices
it also gives it as time, such as about 43 minutes of bad slices in 30 days.

---

## Step 4: Name and Tags

Give the SLO a name, such as `checkout availability`. Tags are optional: type
one, such as `tier:1`, and press Enter. You can search the SLO list by name,
service, or tag.

---

## Check the Preview

The **Preview · last 7 days** panel runs as soon as the query is complete, and
again after each change. It shows:

- The SLI **achieved over 7 days**.
- How many of those days were below the target, such as **2 of 7 days
  breached at 99.9%**.
- **Suggested target** buttons: a **comfortable** target the last 7 days
  would have met, and the **median day**. Click one to use it.
- A chart of the SLI over the 7 days against the target, with each day's SLI
  below it in green or red. **Week**, **Worst day**, **Worst hour**, **24 h**,
  and **1 h** zoom the chart.

<ThemedImage
  alt={
    'Preview of the last 7 days: 99.79% achieved, 1 of 7 days breached ' +
    'at 99.5%, suggested targets, and a chart with two dips below the ' +
    'target'
  }
  sources={{
    light: '/img/slos/editor-preview.png',
    dark: '/img/slos/editor-preview-dark.png',
  }}
/>

If the query has no data in the last 7 days, the preview says so. Check the
services, environment, and filters before saving.

Click **Create** to save. The SLO appears on the list straight away and gets
its first result within about 15 minutes. See
[A New SLO's First Hour](./how-slos-are-calculated.md#a-new-slos-first-hour).

---

## Edit an SLO

On the SLO's page, click **Edit**. The editor opens with the SLO's current
settings. The services, environment, and how it measures can't change; for
others, create a new SLO.

Changing the query, target, window, or rule for buckets without events starts
a new **revision**. Under the form, the editor says when it takes effect: from
the next 5-minute mark, while earlier buckets keep the revision they were
computed under. The SLO's history is not recomputed. Name and tag changes don't
start a new revision.

Every revision is listed on the SLO's
[Changes tab](./slo-details.md#changes-and-definition-tabs).

If you leave the editor with unsaved changes, Scout asks before discarding
them.

---

## Delete an SLO

On the SLO's page, click **Delete** and confirm. The SLO disappears from the
list and stops being evaluated.

---

## FAQ

### Should I use By Count or By Time Slices?

Use By Count when each event is good or bad on its own, such as a request that
succeeds or fails. Use By Time Slices when the objective is about a statistic
over time, such as p95 latency or a gauge value, which only makes sense across
many events.

### Does editing an SLO reset its error budget?

No, editing an SLO keeps its history. The new revision applies from the next
5-minute mark, and the budget left keeps counting the bad events already in the
window.

### Can one SLO cover several services?

Yes, you can pick several services in the second step. Their events are counted
together against one target. To track each service against its own target,
create one SLO per service.

### Why can't I see the New SLO button?

The New SLO button needs the Grafana Editor or Admin role. Ask a Scout
administrator to change your role if you need to create SLOs.

---

## Related Guides

- [Understanding SLOs](./understanding-slos.md) - What an SLO is and
  good and bad examples
- [SLOs in Scout](./index.md) - The SLO list and what each status means
- [SLO Details](./slo-details.md) - What the SLO's page shows once it has data
- [How SLOs Are Calculated](./how-slos-are-calculated.md) - Buckets,
  statuses, and revisions
- [Getting Started with APM](../apm/getting-started.md) - Service names and
  environments
