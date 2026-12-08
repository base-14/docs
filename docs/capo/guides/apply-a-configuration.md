---
title: Apply a configuration to many collectors in Capo
sidebar_label: Apply a configuration
sidebar_position: 4
description:
  Assign a full OpenTelemetry Collector configuration to every collector a
  selector matches, after reviewing the plan for each configuration they run.
keywords: [capo apply configuration, assign collector configuration, selector, opamp remote config]
---

# Apply a configuration

Use **Apply config** to give every collector a selector matches the same full
configuration. To add or remove one filter, use [Filters](./filters.md)
instead: it keeps everything else in each configuration as it is.

1. Open **Apply config**.
2. Under **Which collectors**, add the labels to match, such as
   `k8s.cluster.name` = `prod-eu` and `collector.role` = `gateway`.
3. Paste the configuration. Use `${env:VAR}` for secrets, never literal
   values: Capo stores configurations as they are.
4. Select **Plan**. Capo lists how many collectors match and, for each
   configuration among them, the exact diff the new one would make.
5. Write a reason and select **Send to N collectors**.

If the matching collectors run different configurations today, Capo asks you
to confirm, because this makes them the same. If the set of matching collectors
changes between the plan and sending, Capo refuses, so you never change a set
you didn't review.

With approval on, the change waits on **Changes** instead, and the plan an
approver sees is worked out again when they open it.

Collectors that only report their configuration are offered nothing: changing
a configuration means restarting the collector, which only the OpAMP Supervisor
can do. The plan counts how many of the matching collectors can take it.

## From a terminal or CI

The same operation is `scout capo apply` in the
[Scout CLI](../../scout-cli/scout-access/capo.md), and
[collector configuration as code](../../operate/collector-config-as-code.md)
runs it from a Git pull request.
