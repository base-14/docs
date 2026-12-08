---
title: Changes and approval in Capo
sidebar_label: Changes and approval
sidebar_position: 3
description:
  What counts as a change in Capo, how the approval rule holds changes for an
  admin, the life of a change request, and what the audit records.
keywords: [capo change request, capo approval, maker checker collectors, capo audit]
---

# Changes and approval

Every write to a collector's configuration is a **change**: an assignment, a
filter added or removed, a redaction, or a rollback. Capo records who asked,
why, when, and what it did to each collector.

## The approval rule

Each organisation has one rule, in **Settings → Approval**:

- **Off** (the default): a change applies as soon as it is made.
- **On**: a change waits as a **change request** until someone with the
  **Admin** role approves it.

Restarts never wait: they change no configuration. The rule applies the same
way however a change is made: the web app, the Scout CLI, CI, Scout's Console
or an [AI agent](../ai-agents/connect-an-ai-agent.md). Turning the rule on or
off is itself recorded in the audit.

## A change request's life

| Status | Meaning |
| --- | --- |
| pending | Waiting for an admin |
| applied | Approved and applied |
| rejected | An admin turned it down, with a reason |
| withdrawn | The person who asked took it back |

**Changes** lists the pending ones. Opening one shows what approving it would
do **now**: the collectors it matches today, and each configuration before and
after. A request made against a selector reaches the collectors that match when
it is approved, not when it was asked.

One approval is enough. Admins can approve their own requests; turn approval
on for a second pair of eyes, and use the audit to see who approved what.

## The audit

**Audit** lists every change that was applied, newest first: what it was, the
selector or collector, who requested and who approved it, the reason, and the
result for each collector (changed, already had it, or failed). A change an AI agent
made is recorded as the person it acted for.
