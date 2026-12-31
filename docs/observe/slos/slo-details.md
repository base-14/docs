---
title: SLO Details, Charts, and History
sidebar_label: SLO Details
sidebar_position: 4
description:
  Read an SLO's page in base14 Scout. Check the SLI, budget left, burn rate,
  and time to exhaustion, then look back up to 13 months in its charts.
keywords:
  [
    slo details,
    error budget burndown,
    burn rate chart,
    time to exhaustion,
    sli history,
    grouped slo,
    slo revisions,
    base14 scout,
  ]
---

import ThemedImage from '@theme/ThemedImage';

# SLO Details

Click a row on the SLO list to open that SLO's page. It answers two questions:
how the SLO is doing now, and how it got there.

<ThemedImage
  alt={
    'SLO page for Checkout availability: At risk status, cards for SLI, ' +
    'budget, burn rate, and time to exhaustion, then the SLI history, ' +
    'budget left, and burn rate charts'
  }
  sources={{
    light: '/img/slos/detail-overview.png',
    dark: '/img/slos/detail-overview-dark.png',
  }}
/>

---

## Interface Overview

| Area | Description |
| ---- | ----------- |
| **Header** | The SLO's name, its status, and **Edit** and **Delete** for Editors and Admins |
| **Definition line** | Services, environment, how it measures, window, target, any Group by, and the current revision with its date |
| **Cards** | SLI, budget, burn rate, and time to exhaustion, as of the latest 5-minute bucket |
| **Charts** | SLI history, budget left, and burn rate over the time range you pick |
| **Tabs** | **Changes** lists every revision; **Definition** shows the stored query |

Each card and chart has an information icon that explains what it shows.

If the last evaluation failed, an **Evaluation failing** notice above the cards
shows the error, and the figures may be out of date. A new SLO shows **Not
evaluated yet** until its first result arrives.

---

## Cards

| Card | What it shows |
| ---- | ------------- |
| **SLI** | The share of good events over the window, the target, and how many points above or below the target it is |
| **Budget** | The budget left as a percentage, and the bad events used against those allowed, such as "120 of 450 allowed bad events used in 30d · 330 left" |
| **Burn rate** | The burn rate over the last 1, 6, and 24 hours, with a summary such as "Spending budget 2.4× faster than the target allows" |
| **Time to exhaustion** | How long until no budget is left at each of those rates |

By Time Slices SLOs count bad time instead of bad events, and the SLI card also
shows the share of quiet slices in the last 24 hours.

Time to exhaustion says **Not at this rate** when every rate is 1× or below:
in a rolling window, old bad events drop out at least as fast as new ones come
in. Once the budget is used up it says **exhausted** and since when.

---

## Charts

Three charts share one time range:

- **SLI history**: the SLI of each 5-minute bucket, blue at or above the target
  and red below it. Gaps are buckets without data.
- **Budget left**: the budget left over the window ending at each point.
  It's blue from 20%, orange under 20%, and red once used up. A line marks
  where the current window starts, and markers show each revision.
- **Burn rate**: the 1, 6, and 24-hour burn rates at each bucket. Buttons show
  or hide each one. The axis is even up to 1× and logarithmic above it, so a
  short spike doesn't flatten the rest.

<ThemedImage
  alt={
    'Budget left chart falling from 100% to 43% with steps at two ' +
    'incidents and an even-pace line, beside the burn rate chart with ' +
    '1-hour and 24-hour lines against the 1× pace'
  }
  sources={{
    light: '/img/slos/detail-charts.png',
    dark: '/img/slos/detail-charts-dark.png',
  }}
/>

### Change the Time Range

1. Pick **24h**, **7d**, **30d**, or **90d** in the range control. Each range
   appears only once the SLO has data that far back.
2. Pick **Custom** to choose two dates between the SLO's first bucket and
   today. History goes back up to 13 months.
3. Drag across a chart to zoom in. Use the zoom-out and reset controls to go
   back to the SLO's window.

---

## Grouped SLOs

When an SLO has a **Group by**, each group is measured on its own against the
target, over the same window.

- The **Groups** table lists every group with its SLI and budget left, least
  budget left first.
- Pick a group in the **Group** filter to show its cards and charts instead of
  the overall figures. A link to the page keeps the chosen group.

<ThemedImage
  alt={
    'Groups table for an SLO grouped by k8s.cluster.name: three ' +
    'clusters with status, SLI, budget left, and 1-hour burn rate, the ' +
    'at-risk cluster first'
  }
  sources={{
    light: '/img/slos/detail-groups.png',
    dark: '/img/slos/detail-groups-dark.png',
  }}
/>

---

## Changes and Definition Tabs

- **Changes** lists each revision with its date: **Created** for the first,
  then what changed, such as the target or the query.
- **Definition** shows the query Scout runs for each 5-minute bucket, with good
  and bad parts highlighted. `$timeFilter` stands for each bucket's time range.

<ThemedImage
  alt={
    'Changes tab listing three revisions with date, author, and what ' +
    'changed'
  }
  sources={{
    light: '/img/slos/detail-changes.png',
    dark: '/img/slos/detail-changes-dark.png',
  }}
/>

<ThemedImage
  alt={
    'Definition tab showing the stored SQL with good, bad, all-events, ' +
    'and scope lines highlighted in different colors'
  }
  sources={{
    light: '/img/slos/detail-definition.png',
    dark: '/img/slos/detail-definition-dark.png',
  }}
/>

---

## FAQ

### What does a burn rate of 2× mean?

A burn rate of 2× means the error budget is being used twice as fast as the
target allows. If it stayed at 2×, the whole budget for the window would be
gone in half the window, such as 15 days for a 30-day SLO.

### Why is the budget left below 0%?

The budget left goes below 0% when there were more bad events in the window
than the target allows, so the SLO is breaching. It recovers as the old bad
events drop out of the rolling window.

### Why does time to exhaustion say Not at this rate?

Time to exhaustion says Not at this rate when the 1, 6, and 24-hour burn rates
are all 1× or below. At those rates the budget is not used up, because old bad
events leave the window at least as fast as new ones arrive.

### Why do the charts not go back further?

The charts start at the SLO's first 5-minute bucket, which is when it was
created. Scout does not compute an SLO's history from before it existed.

---

## Related Guides

- [Understanding SLOs](./understanding-slos.md) - What an SLO is and
  good and bad examples
- [SLOs in Scout](./index.md) - The SLO list and what each status means
- [Create and Edit SLOs](./create-and-edit.md) - Change the target, window, or
  query
- [How SLOs Are Calculated](./how-slos-are-calculated.md) - How each bucket
  and status is worked out
