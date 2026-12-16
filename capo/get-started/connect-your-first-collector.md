---
title: Connect your first collector to Capo
sidebar_label: Connect a collector
sidebar_position: 2
description:
  Create a collector credential, run an OpenTelemetry Collector under the OpAMP
  Supervisor, and see it appear in Capo's fleet.
keywords:
  [capo connect collector, opamp supervisor, collector credential, wss capo.base14.io]
---

# Connect your first collector

A collector connects to Capo through the
[OpAMP Supervisor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/cmd/opampsupervisor),
which runs the collector, reports its health and configuration, and applies the
configurations Capo sends.

## 1. Create a credential

You need the **Admin** role.

1. In Capo, open **Settings → Collector credentials**.
2. Select **New credential**, choose **Collector**, and give it a name such as
   `production-gateways`.
3. Copy the client secret. It is shown once.

Capo also shows a `supervisor.yaml` filled in for your organisation and this
credential. See [collector credentials](../guides/collector-credentials.md) for
the other credential type.

## 2. Configure the Supervisor

Save the secret to `/etc/opampsupervisor/client-secret`, then write
`/etc/opampsupervisor/supervisor.yaml`:

```yaml
server:
  endpoint: wss://capo.base14.io/v1/connect
  auth: oauth2client

extensions:
  oauth2client:
    client_id: <client ID from Collector credentials>
    client_secret_file: /etc/opampsupervisor/client-secret
    token_url: https://id.base14.io/realms/<short name>/protocol/openid-connect/token
    expiry_buffer: 10s
    endpoint_params:
      audience: b14collector

capabilities:
  accepts_remote_config: true
  reports_effective_config: true
  reports_health: true

agent:
  executable: /usr/local/bin/otelcol-contrib
  config_files:
    - /etc/opampsupervisor/collector.yaml
  description:
    non_identifying_attributes:
      k8s.cluster.name: my-cluster
      collector.role: gateway
      environment: production
```

Copy the token URL from the credential page: it is specific to your
organisation.

`collector.yaml` is the collector's own configuration. Capo shows what the
collector runs, and when you assign a configuration from Capo the Supervisor
merges it with this file.

The `non_identifying_attributes` become the collector's labels in Capo.
`k8s.cluster.name` and `collector.role` (`agent`, `daemon` or `gateway`) decide
where it appears in the fleet; you can add any others and select collectors by
them later.

## 3. Start it

Start the Supervisor. Platform-specific steps for Linux hosts, Docker and
Kubernetes are in [fleet management](/instrument/collector-setup/fleet-management);
use the Capo endpoint and token URL above. On Kubernetes with Scout Operator,
see [remote configuration](/instrument/collector-setup/scout-operator/remote-configuration).

## 4. Check that it works

Open **Fleet**. The collector appears under its cluster and role within a few
seconds, as **healthy** once the collector is running. Select it to see its
labels, its configuration and its health history.

If it does not appear:

- **Nothing in the Supervisor log about a connection**: check that the host can
  reach `capo.base14.io` and `id.base14.io` on port 443
  ([networking](../reference/networking.md)).
- **401 or `invalid_client`**: the client ID, secret or token URL is wrong, or
  the credential is disabled.
- **"reached its limit of N collectors"**: your organisation is at its
  [collector limit](../reference/limits.md). Capo keeps the connection and
  admits the collector as soon as a slot frees.

## Next

[Make your first change](./make-your-first-change.md).
