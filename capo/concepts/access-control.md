---
title: Roles, groups and grants in Capo
sidebar_label: Access control
sidebar_position: 4
description:
  The three Capo roles, how groups and grants give a team a role on only the
  collectors a selector matches, and who can manage credentials and settings.
keywords: [capo roles, capo rbac, capo grants, collector access control, capo groups]
---

# Access control

## Roles

Every person in an organisation has one role. It applies to every collector.

| Role | Read the fleet | Change configurations, roll back, restart | Approve and reject | Manage users, grants, credentials and settings |
| --- | :---: | :---: | :---: | :---: |
| Viewer | ✅ | ❌ | ❌ | ❌ |
| Editor | ✅ | ✅ | ❌ | ❌ |
| Admin | ✅ | ✅ | ✅ | ✅ |

A role change applies at the person's next sign-in or token refresh, within
minutes.

## Groups and grants

A **group** is a team of people (**Settings → Groups**). A **grant** gives a
group a role on the collectors a selector matches:

> Payments is **Editor** on `service.namespace=payments`.

Grants only add to a person's role. A Viewer in Payments still reads every
collector, and can now also change the payments collectors. Where a grant
decides:

- **One collector**: a collector the grant does not cover answers as not
  found; one it covers for reading only refuses the change.
- **A change by selector**: the selector must include every label of the
  grant, so a change can't reach collectors outside it, now or later.
- **Lists, drift and changes**: show only what is covered.
- **Approving**: needs **Admin** on the collectors the change covers.

Grants never reach settings, users, credentials or other grants: those need
the Admin role. A new grant or membership takes effect at the next token
refresh, within five minutes.

See [manage users and grants](../guides/users-and-grants.md) for the steps.
