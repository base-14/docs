---
title: Browse the fleet and compare configurations in Capo
sidebar_label: Fleet and drift
sidebar_position: 3
description:
  Read the Capo fleet by cluster and role, inspect a collector, compare its
  revisions, and find collectors that drifted from the rest.
keywords: [capo fleet, collector drift, compare collector configurations, collector health]
---

# Fleet and drift

## The fleet

**Fleet** groups connected collectors by cluster and role, with how many are
healthy, unhealthy or recently stopped reporting, their versions, and how many
configurations they run. Groups that need attention are listed first, with the
reason: unhealthy collectors, collectors that stopped reporting in the last
day, several configurations, or mixed versions.

## A collector

Select a collector to see:

- **Overview**: its labels, version, health, rollout status and whether Capo
  can change it.
- **Configuration**: what was assigned and what it reports, with how they
  relate ([assigned and reported](../concepts/configurations.md#assigned-and-reported)).
- **History**: its revisions. **Compare** shows the diff between any revision
  and the current one, and lets you roll back to it.
- **Health**: its health changes over time, with messages.

## Drift

When a group runs more than one configuration, select **Compare
configurations**. Capo shows each configuration, how many collectors run it,
and how it differs from the most common one. Per-instance values such as the
collector's own ID are left out, so only real differences show
([comparing configurations](../concepts/configurations.md#comparing-configurations)).

**Make them all the same** opens [Apply config](./apply-a-configuration.md)
with the group's selector and its most common configuration filled in, so you
can plan and send it as one change.
