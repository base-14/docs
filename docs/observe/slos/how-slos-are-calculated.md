---
title: How base14 Scout Calculates SLOs
sidebar_label: How SLOs Are Calculated
sidebar_position: 5
description:
  How base14 Scout works out an SLO from 5-minute buckets, how it picks the
  status, and what a new SLO shows in its first hour.
keywords:
  [
    slo calculation,
    slo status,
    5-minute buckets,
    slo no data,
    slo evaluation,
    error budget calculation,
    base14 scout,
  ]
---

import ThemedImage from '@theme/ThemedImage';

# How SLOs Are Calculated

Scout works out every SLO from 5-minute buckets. This page explains how those
buckets become the figures and status you see, and why a new SLO takes about an
hour before it shows a status.

---

## 5-Minute Buckets

Every 5 minutes, Scout runs each SLO's query on the newest 5-minute bucket and
stores how many events were good and bad, or for By Time Slices, whether the
slice was good. Each bucket is stored once and kept for 13 months, even after
the traces or metrics it was computed from have expired.

The SLI, budget left, and burn rates are then added up from those buckets:

- **SLI**: good ÷ (good + bad) over the window's buckets.
- **Budget left**: how many bad events the target allows over the window, minus
  the bad events so far.
- **Burn rate**: the share of bad events over the last 1, 6, or 24 hours,
  divided by the share the target allows.

Buckets without events follow the SLO's rule: excluded, counted as good, or
counted as bad.

---

## How the Status Is Chosen

Scout checks these rules in order and uses the first that matches:

1. **Breaching**: the SLI over the window is below the target.
2. **Quiet**: every bucket of the last 30 minutes had too few events to judge.
3. **No data**: fewer than 12 buckets have data, the SLO is less than an hour
   old, or no data arrived in the last 30 minutes.
4. **At risk**: budget is left, and either the 1-hour burn rate is above 1× or
   less than 20% of the budget is left.
5. **Healthy**: none of the above.

**Stale** is shown on top of the status when the figures have not been updated
for over 15 minutes, so you know they may be out of date.

---

## A New SLO's First Hour

A new SLO needs at least an hour and 12 buckets with data before Scout gives
it a status. Until then, the list shows what it is waiting for instead of **No
data**:

<ThemedImage
  alt={
    'Three new SLOs on the list: Collecting with 5 of 12 buckets and ' +
    'its SLI so far, Error with the evaluation\'s error message, and ' +
    'Computing with the time of its first result'
  }
  sources={{
    light: '/img/slos/slos-new-states.png',
    dark: '/img/slos/slos-new-states-dark.png',
  }}
/>

| State | What it means | Line under the name |
| ----- | ------------- | ------------------- |
| **Computing** | Saved, and the first result is not in yet | First result at about 11:15 |
| **Collecting** | Buckets are coming in | 4 of 12 buckets · status from about 12:05 |
| **No events** | The query ran but matched nothing | Ran at 11:15 · the query matched no events |
| **Error** | The last evaluation failed | The error message |

While an SLO is collecting, its SLI shows in grey with "so far", because it
covers only part of the window.

If a new SLO shows **No events**, check its services, environment, and filters
on the [Definition tab](./slo-details.md#changes-and-definition-tabs). If it
shows **Error**, the line under the name gives the reason.

---

## Revisions

Changing an SLO's query, target, window, or rule for buckets without events
starts a new revision from the next 5-minute mark. Buckets before that keep
the revision they were computed under, so editing an SLO never rewrites its
past. See [Edit an SLO](./create-and-edit.md#edit-an-slo).

---

## FAQ

### Why does Scout wait for 12 buckets?

Scout waits for 12 buckets, one hour of data, because a status from a few
minutes of events would swing between healthy and breaching. After an hour the
SLI is steady enough to be worth acting on.

### Does changing the query recompute the past?

No, changing the query starts a new revision from the next 5-minute mark.
Earlier buckets keep the figures computed under the revision they belonged to.

### What happens when my service stops sending data?

The SLO shows No data once no data has arrived for 30 minutes. If it counts
buckets without events as bad, those buckets also use up its budget.

### Does an SLO add load to my queries?

Very little: each SLO runs one small query every 5 minutes on the newest
bucket. The list and charts read the stored buckets, not the source data.

---

## Related Guides

- [Understanding SLOs](./understanding-slos.md) - What an SLO is and
  good and bad examples
- [SLOs in Scout](./index.md) - The SLO list and what each status means
- [Create and Edit SLOs](./create-and-edit.md) - Targets, windows, and rules
  for buckets without events
- [SLO Details](./slo-details.md) - Cards and charts on an SLO's page
