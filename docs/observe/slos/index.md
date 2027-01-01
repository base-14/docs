---
title: base14 Scout SLOs
sidebar_label: SLOs in Scout
sidebar_position: 2
description:
  Track service level objectives in base14 Scout. Set a target on your
  telemetry, watch the error budget left, and see which SLOs need attention.
keywords:
  [
    slo,
    service level objective,
    sli,
    error budget,
    burn rate,
    reliability target,
    opentelemetry slo,
    grafana slo,
    base14,
    scout,
  ]
---

import ThemedImage from '@theme/ThemedImage';

# SLOs

SLOs is the service level objective app built into base14 Scout. You define
what a good event is, using the APM data and OpenTelemetry metrics Scout
already stores, set a target such as 99.9% over 30 days, and Scout tracks how
much room for failure is left. It keeps a 5-minute history of every SLO for 13
months, however long the source data itself is kept. New to SLOs? Read
[Understanding SLOs](./understanding-slos.md) first for what an SLI, target,
error budget, and burn rate are.

<ThemedImage
  alt={
    'SLO list with statuses Breaching, At risk, Quiet, Healthy, ' +
    'Collecting, Error, and Computing, each row showing window, SLI ' +
    'with a daily trend, target, error budget bar, and 1-hour burn rate'
  }
  sources={{
    light: '/img/slos/slos-list.png',
    dark: '/img/slos/slos-list-dark.png',
  }}
/>

---

## Interface Overview

Open **SLOs** from the Scout navigation. The list page has four areas:

| Area | Description |
| ---- | ----------- |
| **Header** | A count of the SLOs shown and how many are breaching or at risk, and **+ New SLO** for Editors and Admins |
| **Filter bar** | A search box (name, service, or tag) and **Environment**, **Service**, and **Status** filters |
| **SLO table** | One row per SLO, lowest budget left first |
| **Row** | Click anywhere on a row to open [the SLO's own page](./slo-details.md) |

Anyone who can sign in to Scout can see SLOs. Creating, editing, and deleting
them needs the Grafana **Editor** or **Admin** role.

---

## Read the SLO List

Each row shows:

| Column | What it shows |
| ------ | ------------- |
| **Status** | The SLO's status, explained below |
| **SLO** | The name, the services and environment it covers, and its tags. Under a new SLO, a line says what it is waiting for |
| **Window** | 7d, 30d, or 90d |
| **SLI** | The share of good events over the window, with a small daily trend |
| **Target** | The share that must be good |
| **Error budget** | A bar and the budget left as a percentage |
| **Burn (1h)** | The burn rate over the last hour, with a small hourly trend |

SLOs with the least budget left come first, so the ones closest to missing
their target are at the top. SLOs without data come last. The search box and
filters are kept in the page's URL, so a link to a filtered list opens the
same view.

---

## Statuses

| Status | Meaning |
| ------ | ------- |
| **Breaching** | The SLI over the window is below the target |
| **At risk** | Budget is left, but the last hour burned it faster than 1×, or less than 20% of it is left |
| **Healthy** | The SLI is at or above the target and the budget is not being spent too fast |
| **Quiet** | Every 5-minute bucket of the last 30 minutes had too few events to judge |
| **No data** | Not enough data to judge yet, or no data in the last 30 minutes |

**Stale** shows next to any status when the figures have not been updated for
over 15 minutes, so you know they may be out of date.

A new SLO shows **Computing**, **Collecting**, **No events**, or **Error**
until it has enough data for a status. See
[A New SLO's First Hour](./how-slos-are-calculated.md#a-new-slos-first-hour).

---

## FAQ

### Who can create and edit SLOs?

Users with the Grafana Editor or Admin role can create, edit, and delete SLOs.
Viewers can open the list and every SLO's page, but the **+ New SLO**, **Edit**,
and **Delete** buttons are not available to them.

### Why does a new SLO not show a status yet?

A new SLO needs at least an hour and 12 buckets with data before Scout gives
it a status. Until then the list says what it is waiting for, such as "4 of
12 buckets · status from about 12:05".

### How far back does an SLO's history go?

Scout keeps each SLO's 5-minute history for 13 months. The history starts when
the SLO is created, and it is kept even after the source traces or metrics
expire.

### What data can an SLO measure?

An SLO can measure the APM data and OpenTelemetry metrics your services already
send to Scout. You pick the source, the services, and the environment in the
editor, the same way you build a query in Scout.

---

## Related Guides

- [Create and Edit SLOs](./create-and-edit.md) - Define an SLO and check it
  against the last 7 days
- [SLO Details](./slo-details.md) - Read the cards and charts on an SLO's page
- [How SLOs Are Calculated](./how-slos-are-calculated.md) - Buckets, statuses,
  and what a new SLO shows
- [APM](../apm/index.md) - The service health views many SLOs are built on
- [Notification Policies](../../operate/alerts/notification-policies.md) -
  Route Scout alerts to the right people
