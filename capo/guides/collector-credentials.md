---
title: Collector credentials in Capo
sidebar_label: Collector credentials
sidebar_position: 1
description:
  Create, disable and delete the client IDs and secrets that collectors and
  Scout Operator use to sign in to Capo.
keywords: [capo collector credentials, opamp client secret, b14collector, capo bootstrap]
---

# Collector credentials

Collectors sign in to Capo with a client ID and secret from your organisation.
Only people with the **Admin** role see **Settings → Collector credentials**.

## Kinds

| Kind | Used by | Create |
| --- | --- | --- |
| **Collector** | A collector's OpAMP Supervisor, to report to Capo and take its configuration | One per cluster or environment |
| **Operator bootstrap** | Scout Operator, once per pod start, to recover a collector's last applied configuration | One per cluster |

## Create one

1. Select **New credential**, give it a **Name** that says where it is used,
   such as `prod-eu gateways`, and pick its **Kind**.
2. Select **Create**.
3. Copy the **Client secret**: it is not shown again. If it is lost, create a
   new credential.

The dialog also shows the **Token URL** and a ready configuration: a
`supervisor.yaml` for a Collector credential, or scout-collector chart values
for an Operator bootstrap one. Neither contains the secret: keep it in a file
or a Kubernetes Secret.

## Disable, enable, delete

- **Disable** stops new sign-ins with the credential at once. A collector
  already connected keeps its connection; it is refused the next time it
  connects.
- **Enable** lets it sign in again.
- **Delete** is offered only for a disabled credential, so a credential in use
  is never deleted by accident.

To rotate a secret, create a new credential, move collectors to it, then
disable and delete the old one.
