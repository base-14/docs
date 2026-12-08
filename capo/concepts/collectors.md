---
title: Collectors in Capo
sidebar_label: Collectors
sidebar_position: 1
description:
  How Capo identifies an OpenTelemetry Collector, the labels and roles it groups
  collectors by, what healthy and disconnected mean, and what Capo can do with
  each collector.
keywords: [capo collectors, collector role, collector labels, opamp instance uid, disconnected collector]
---

# Collectors

A collector is one OpenTelemetry Collector process that connects to Capo over
OpAMP. Capo records it under your organisation the first time it connects.

## Identity and labels

Each collector has an **instance ID**, chosen by its OpAMP Supervisor and kept
across restarts when the Supervisor keeps its storage directory. A new instance
ID is a new collector in Capo; the old one shows as disconnected.

The attributes the Supervisor reports become the collector's **labels**. Capo
reads these ones specially:

| Label | Used for |
| --- | --- |
| `k8s.cluster.name` | The cluster the collector is grouped under |
| `collector.role` | Its role: `agent`, `daemon` or `gateway` |
| `environment` | Its environment, shown and filterable |
| `k8s.pod.name`, `host.name`, `k8s.node.name` | Its display name |
| `scout.collector.key` | One deployment of collectors, kept apart from others in the same cluster and role |

Every label can be used in a [selector](./configurations.md#selectors).

## Roles

| Role | Typically |
| --- | --- |
| `agent` | A collector beside one application or host |
| `daemon` | One collector per node (a Kubernetes DaemonSet) |
| `gateway` | A shared collector others send to |

## Health

| State | Meaning |
| --- | --- |
| **Healthy** | Connected, and the collector reports that it is running |
| **Unhealthy** | Connected, and the collector reports a problem, with its message |
| **Disconnected** | Its connection closed. Capo keeps its last state and history |

A collector is marked disconnected as soon as its connection closes, except
while Capo itself restarts: then it reconnects without changing state. A
restarted pod usually comes back as a new collector, and the old one stays
disconnected.

## What Capo can do with a collector

That depends on what the collector's Supervisor allows:

| Capability | Lets Capo |
| --- | --- |
| Reports its configuration | Show what it runs, and compare it |
| Accepts remote configuration | Assign configurations, add filters, roll back |
| Accepts restart | Restart it |

A collector that only reports is marked **read-only** on its page, whose
**Managed by** row says which of these Capo can do.
