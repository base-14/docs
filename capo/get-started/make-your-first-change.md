---
title: Make your first configuration change in Capo
sidebar_label: Make your first change
sidebar_position: 3
description:
  Drop noisy logs from your collectors with a filter, check the result, and
  undo it, from the Capo web app.
keywords: [capo filter, drop logs at collector, capo configuration change, capo rollback]
---

# Make your first change

This walk-through drops health-check logs at your gateways, then undoes it.

## Add a filter

1. Open **Filters** and choose **Logs** and **Add**.
2. Under **Which collectors**, add the label `collector.role` = `gateway`.
3. Set **Body matches (regex)** to `health(check)?`.
4. Write a **Reason**, such as "Health checks are 30% of log volume". Whoever
   reviews or audits the change reads it.
5. Select **Add filter**.

Capo adds the filter to the logs pipelines of every matching collector and
reports how many changed and how many already had it. If your organisation
[requires approval](../concepts/changes-and-approval.md), the change waits on
**Changes** until someone with the Admin role approves it instead.

If the matching collectors run different configurations, Capo asks you to tick
**Apply even if these collectors run different configurations** first: the
filter is added to each of them, so each keeps what makes it different.

## Check the result

Open one of the gateways. Its **Configuration** tab shows the new
`filter/...` processor in the logs pipeline, and **History** shows the new
revision, who requested it and how its rollout went.

## Undo it

Open **Filters** again, choose **Logs** and **Remove**, enter the same
collectors and body regex, and select **Remove filter**. Or open a collector's
**History**, select **Compare** on the revision before the change, and select
**Roll back to** that revision. Both
are changes too, recorded in the [audit](../guides/audit.md).
