---
title: Capo account limits
sidebar_label: Limits
sidebar_position: 2
description:
  The user and connected-collector limits of a Capo organisation, and what
  happens to a collector beyond the limit.
keywords: [capo limits, collector limit, user limit, capo quota]
---

# Limits

| Limit | New organisations | Counts |
| --- | --- | --- |
| Users | 10 | Active people in the organisation |
| Collectors | 10 | Collectors connected at the same time |

**Settings → Users** and **Fleet** show how much of each you use. To raise a
limit, contact base14 support.

## Users

At the limit, inviting someone or re-activating a deactivated user is refused:
"This organisation has reached its limit of N users."

## Collectors

The collector limit counts connected collectors; disconnected ones don't
count. Beyond it, a new collector is not recorded. Capo answers it with an
OpAMP error naming the limit, keeps its connection, asks it to report again
every 30 seconds, and admits it as soon as a collector disconnects or the limit
is raised.
