---
title: Roll back or restart a collector in Capo
sidebar_label: Roll back and restart
sidebar_position: 6
description:
  Put a collector back on an earlier configuration revision, or restart it,
  from Capo.
keywords: [capo rollback, collector rollback, restart collector opamp]
---

# Roll back and restart

## Roll back

1. Open the collector and its **History** tab.
2. Select **Compare** on the revision you want. Capo shows the diff between it
   and the current configuration.
3. Write why, and select **Roll back to** that revision.

A rollback is a change like any other: it waits for approval when approval is
on, and it is recorded in the audit. A revision that contains values the
collector redacted in its report, such as secrets, can't be rolled back to,
because Capo never held the real values.

## Restart

Select **Restart** on a collector to restart its collector process. Capo hands
the command over on the collector's next message; the button shows **Restart
pending** until then. Restarts never wait for approval. Only collectors whose
Supervisor accepts restarts show the button.
