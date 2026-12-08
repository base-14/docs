---
title: Manage users, groups and grants in Capo
sidebar_label: Users, groups and grants
sidebar_position: 2
description:
  Invite people to a Capo organisation, set their role, and give a team access
  to only the collectors it owns with groups and grants.
keywords: [capo invite users, capo groups, capo grants, collector access by team]
---

# Users, groups and grants

You need the **Admin** role. See [access control](../concepts/access-control.md)
for what each role and grant allows.

## Invite people

1. Open **Settings → Users** and select **Invite people**.
2. For each person, enter their email, first and last name, and a **Role**:
   Viewer, Editor or Admin.
3. They receive an email to set their password.

The page shows how many users your organisation has of its
[limit](../reference/limits.md); **Invite people** is off at the limit.

To change someone's role, use the role menu on their row. You can't change
your own role.

## Give a team access to its collectors

1. Open **Settings → Groups** and select **New group**, for example
   `Payments`.
2. Add its **Members**.
3. Under **Access to collectors**, choose a role, enter a selector such as
   `service.namespace=payments`, and select **Grant**.

Members get that role on the matching collectors at their next token refresh,
within five minutes. Remove a grant with the **×** next to it.

A grant adds to each member's own role. To keep a team to its own collectors,
give its members the **Viewer** role and the team **Editor** on its selector.
