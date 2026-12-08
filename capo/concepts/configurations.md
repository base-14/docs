---
title: Configurations in Capo
sidebar_label: Configurations
sidebar_position: 2
description:
  Assigned and reported collector configurations, revisions, selectors, how
  Capo compares configurations, and what drift means.
keywords: [capo configuration, assigned configuration, effective configuration, collector drift, selector]
---

# Configurations

## Assigned and reported

Capo keeps two kinds of configuration for each collector:

- **Assigned**: what someone gave the collector through Capo.
- **Reported**: what the collector says it runs.

They are rarely identical. The Supervisor merges an assignment with the
collector's own configuration files, so a collector can run receivers or
pipelines from its local files that nobody assigned through Capo, and the
Supervisor adds its own OpAMP extension. A collector's page compares the two,
component by component:

| Finding | Meaning |
| --- | --- |
| Runs what was assigned | Nothing to look at |
| From its local configuration | Components the collector runs that Capo did not assign; expected |
| Missing or changed | Assigned components it does not run, or runs with other settings; worth a look |

## Revisions

Every assignment and every new report is a **revision**, identified by a hash.
A collector's **History** lists them newest first, with who requested and
approved each assignment and how its rollout went:

| Rollout | Meaning |
| --- | --- |
| offered | Sent to the collector, not yet answered |
| applying | The collector is loading it |
| applied | The collector accepted it |
| failed | The collector refused it and keeps running the previous one; the error is shown |

## Selectors

A selector is a set of labels, such as `collector.role=gateway,environment=production`.
It matches every connected collector that carries all of them. Assignments and
filters made by selector reach every collector it matches at the time; a
collector that joins later gets them only if they are assigned again.

## Comparing configurations

Two collectors that run the same configuration still report different text:
each reports its own instance ID, a local OpAMP port and its own
`service.instance.id`. Capo compares configurations by meaning: keys sorted,
layout ignored, and those per-instance values and the Supervisor's own
extensions left out. Replicas of one deployment therefore count as one
configuration.

## Drift

**Drift** is when the collectors a selector matches run more than one
configuration. The fleet flags a group that runs several; select
**Compare configurations** to see them side by side, with how many collectors
run each and how each differs from the most common one.

Assigning one configuration to a selector with drift makes them the same, so
Capo asks you to confirm it first. Adding a filter keeps each configuration
otherwise as it was.
