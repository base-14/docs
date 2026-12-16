---
title: Kubernetes OpenTelemetry Setup with Helm
sidebar_label: Kubernetes Helm Setup
description:
  Deploy OpenTelemetry Collector on Kubernetes using Helm. Complete guide for
  EKS, GKE, AKS monitoring with traces, metrics, and logs collection.
keywords:
  [
    kubernetes monitoring,
    opentelemetry kubernetes,
    helm setup,
    k8s observability,
    kubernetes observability,
  ]
tags: [kubernetes, opentelemetry, base14 scout]
sidebar_position: 2
---

import ArchifyEmbed from '@site/src/components/ArchifyEmbed';

# Kubernetes using Helm

Deploy and configure the Scout Collector on Kubernetes using Helm.

## Overview

This guide covers how to collect telemetry data (logs, metrics, and traces) from
your Kubernetes environment and send it to base14 Scout.

- Install base14 Scout's Scout Collector using Helm
- Configure telemetry collection for Kubernetes pods
- Set up multi-namespace monitoring
- Configure custom metrics endpoints
- Implement trace collection

## Prerequisites

- A Kubernetes cluster (EKS, GKE, AKS, or other distributions)
- Helm 3.x installed
- `kubectl` configured with cluster access
- Scout account credentials
  - Endpoint URL
  - Token URL
  - Client ID and Client Secret
  - Application Name

## Quick Start Guide

Deploy Scout Collector in minutes by following these steps:

```mdx-code-block
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

<Tabs>
<TabItem value="fargate" label="Fargate">
```

```bash
helm repo add base14 https://charts.base14.io/
```

```bash
helm install scout base14/scout-collector --version 0.6.1 \
--namespace scout --create-namespace -f values.yaml
```

```mdx-code-block
</TabItem>
<TabItem value="managed-nodes" label="Managed Nodes">
```

```bash
helm repo add base14 https://charts.base14.io/
```

```bash
helm install scout base14/scout-collector --version 0.6.1 \
--namespace scout --create-namespace -f values.yaml
```

```mdx-code-block
</TabItem>
</Tabs>
```

## Windows Nodes

:::note

Windows node support is experimental. It is disabled by default, so enabling
it is an explicit opt-in.

:::

If your cluster has Windows node groups, the collector needs a second DaemonSet
to run on them. A single DaemonSet cannot serve both operating systems: the
collector image is published separately for Linux and Windows, and the Linux
daemon mounts Linux host paths that Windows pods do not support.

### Enabling it

Set this in your `values.yaml`, then install as shown above:

```yaml showLineNumbers title="values.yaml"
scout:
  windowsDaemon:
    enabled: true
```

That is all you need if you let the chart generate your collector
configuration.

### If you supply your own collector configuration

If you set `scout.agent.config` or `scout.daemon.config` — as the
[otelcol style configuration](#using-otelcol-style-configuration) below does —
you must supply `scout.windowsDaemon.config` too. The chart cannot generate one
for you: your configuration carries its own credentials, under value names you
chose, and a generated configuration would use different ones. Rather than
authenticate the Windows daemon differently from every other collector, the
chart refuses to render and tells you so.

Use the same shape as your agent configuration, with Windows receivers:

```yaml showLineNumbers title="values.yaml"
scout:
  windowsDaemon:
    enabled: true
    config: |
      extensions:
        oauth2client:
          client_id: {{ .Values.scout.clientId }}
          client_secret: {{ .Values.scout.clientSecret }}
          token_url: {{ .Values.scout.tokenUrl }}
          expiry_buffer: 10s
      receivers:
        filelog:
          include:
            - 'C:\var\log\pods\*\*\*.log'
          start_at: end
          operators:
            - type: container
              id: container-parser
      # ...exporters, processors and pipelines as in your agent configuration
```

`extraEnvs` behaves the same way: it is per-collector, and Helm replaces lists
rather than merging them. If you supply the Scout secret through an environment
variable, add the same entry under `windowsDaemon.extraEnvs` as well as
`agent-collector.extraEnvs`.

### What it collects

Container logs from `C:\var\log\pods` and kubelet stats from the Windows
kubelet.

Host metrics, Windows Event Log and performance counters are not collected yet.

Telemetry from applications *running on* Windows nodes does not need any of
this — point your SDKs at the agent as usual. The service is named after your
Helm release, so with the `helm install scout ...` above it is:

```text
scout-agent-collector.scout.svc:4318
```

### Windows Server version

The default image targets **Windows Server 2022**. A Windows container image
must match the host build, so on Server 2019 set the tag explicitly:

```yaml showLineNumbers title="values.yaml"
scout:
  windowsDaemon:
    enabled: true
    image:
      tag: "0.130.1-windows-2019-amd64"
```

A cluster with a mix of 2019 and 2022 nodes needs one DaemonSet per build, since
a single pod template carries a single image. Contact support and we will help
you configure it.

### Other options

```yaml showLineNumbers title="values.yaml"
scout:
  windowsDaemon:
    enabled: true
    # Windows node pools are often tainted; tolerate yours here.
    tolerations: []
    # Where the kubelet writes container logs, if your nodes differ.
    hostLogPath: 'C:\var\log\pods'
    # The collector runs as ContainerUser, which is not an administrator. If log
    # collection fails with permission errors, set ContainerAdministrator.
    runAsUserName: ""
    resources:
      requests:
        memory: 128Mi
        cpu: 100m
      limits:
        memory: 512Mi
        cpu: 400m
```

## High Availability

:::note

High availability mode needs chart 0.10.0 or later. It is disabled by default;
a release that does not enable it renders exactly as before.

:::

The agent runs as a single replica because adding replicas does not spread its
work: every replica would run the same scrapes and send the same data twice.
High availability mode splits the agent into two kinds of collector:

- **A gateway** that receives OTLP and forwards it to Scout. It does no
  scraping, so it scales horizontally with a HorizontalPodAutoscaler and a
  PodDisruptionBudget. It takes over the agent's Service name,
  `<release>-agent-collector`, so applications and daemons keep sending to the
  same address.
- **Named agents**, one replica each, that own the scrapes. You split your
  scrape configuration across them, and each sends only to the gateway. An
  agent is replaced rather than rolled, so two copies never scrape at once.

The per-node daemon stays as it is and sends to the gateway.

<ArchifyEmbed
  src="/diagrams/collector-ha/k8s.html"
  title="Scout collector high availability on Kubernetes"
/>

### Enabling it

Turn off the single agent, enable HA, and give each named agent its own
configuration and a new UUIDv7 instance ID:

```yaml showLineNumbers title="values.yaml"
scout:
  agent:
    enabled: false
  supervisor:
    daemon:
      enabled: true # the per-node daemon, sending to the gateway
  ha:
    enabled: true
    gateway:
      autoscaling:
        minReplicas: 2
        maxReplicas: 6
        targetCPUUtilizationPercentage: 70
      disruptionBudget:
        minAvailable: 1
    agents:
      # Cluster-wide receivers belong to exactly one agent.
      cluster:
        instanceId: 019a2b3c-4d5e-7f60-8a71-b2c3d4e5f601
        config: |
          receivers:
            k8s_cluster:
              auth_type: serviceAccount
              collection_interval: 60s
            k8sobjects:
              objects:
                - name: events
                  mode: pull
                  interval: 60s
                  group: events.k8s.io
          processors:
            batch: {}
          exporters:
            otlp/gateway:
              endpoint: {{ .Release.Name }}-agent-collector.{{ .Release.Namespace }}.svc.cluster.local:4317
              tls: {insecure: true}
          service:
            pipelines:
              metrics:
                receivers: [k8s_cluster]
                processors: [batch]
                exporters: [otlp/gateway]
              logs:
                receivers: [k8sobjects]
                processors: [batch]
                exporters: [otlp/gateway]
      clickhouse:
        instanceId: 019a2b3c-4d5e-7f60-8a71-b2c3d4e5f602
        config: |
          receivers:
            prometheus/clickhouse:
              config:
                scrape_configs:
                  - job_name: clickhouse
                    scrape_interval: 60s
                    static_configs:
                      - targets: ["clickhouse.clickhouse.svc:9363"]
          processors:
            batch: {}
          exporters:
            otlp/gateway:
              endpoint: {{ .Release.Name }}-agent-collector.{{ .Release.Namespace }}.svc.cluster.local:4317
              tls: {insecure: true}
          service:
            pipelines:
              metrics:
                receivers: [prometheus/clickhouse]
                processors: [batch]
                exporters: [otlp/gateway]
```

Leave `scout.ha.gateway.config` empty to use the generated gateway
configuration, which receives OTLP and exports to Scout. Agent configurations
go through Helm's `tpl`, so the gateway address follows your release name and
namespace.

With this file, `helm template` renders a gateway Deployment with its
HorizontalPodAutoscaler and PodDisruptionBudget, one Deployment per named agent,
and the daemon DaemonSet. Run it before installing to inspect the result.

The gateway scales on CPU by default. Memory utilization is measured against
the memory request, which a busy gateway sits above, so a memory target is off
unless you set `targetMemoryUtilizationPercentage`.

### What the chart refuses to render

The chart checks the configurations at render time and fails, naming the
receiver and the collector, when a setup would collect something twice or send
around the gateway:

- The gateway runs a receiver that fetches data, such as a scrape. Add it to
  `scout.ha.gateway.allowReceivers` if it only reads the pod it runs in.
- `k8s_cluster`, `k8sobjects` or `k8s_events` runs in more than one agent, on
  the gateway, or on the daemon.
- The daemon scrapes a fixed target that is not on its own node.
- Two agents define the same receiver or scrape the same target. A per-pod
  self-scrape such as `prometheus/self` on `${env:MY_POD_IP}` is allowed in
  every agent.
- A named agent exports, or sends its own telemetry, anywhere but the gateway.
- Cluster metrics are enabled and no agent runs `k8s_cluster`. Add one, or set
  `scout.metrics.cluster.enabled: false`.
- Two agents share an instance ID, or an agent reuses the old single agent's.

Scrapes that discover their targets (`kubernetes_sd_configs`) cannot be checked
at render time; keep each one in a single agent.

### Moving from a single agent

1. Split the agent's configuration into named agents and give each a new
   UUIDv7 instance ID. Reusing the old agent's instance ID is refused:
   Scout would send the old configuration, every scrape included, to whichever
   agent connected with it.
2. Move the old agent's scheduling, sizing and volume settings
   (`tolerations`, `nodeSelector`, `resources`, `extraVolumes`,
   `extraVolumeMounts`) under `scout.ha.gateway` or `scout.ha.agents.<name>`.
   HA mode does not read them from the old agent.
3. If your log collection excludes the collector's own pods by name, extend
   the pattern to `supervisor-gateway-collector-*` and
   `supervisor-agent-*-collector-*`.
4. Sync with pruning enabled. Without it, the old agent keeps running every
   scrape alongside the named agents and all of it is sent twice.

With Scout Operator (`scout.supervisor.operator.enabled`), the chart renders
`ScoutCollector` resources for the gateway and each agent instead of
Deployments. The old agent's resource owns the Service, so the gateway can only
recreate it once the prune removes the old resource, and senders lose the
Service briefly during that sync.

## Scout Operator mode

:::note

Needs chart 0.10.0 or later, and the `ScoutCollector` CRD in the cluster.
Disabled by default: a release that does not enable it renders exactly as
before.

:::

By default this chart renders the collector Deployment and DaemonSet itself.
In operator mode it renders [`ScoutCollector`](./scout-operator/scoutcollector.md)
resources instead, and [Scout Operator](./scout-operator/index.md) creates the
workloads from them. The chart still owns the Collector configuration, the
credentials and the RBAC, so what each collector runs does not change.

You get a recovery cache, so a pod restarting while Scout is unreachable
starts on the configuration it was last given rather than the bundled
fallback. See [Remote configuration](./scout-operator/remote-configuration.md).

With Scout Operator 0.1.17 or later, a
[ScoutInstallation](./scout-operator/scoutinstallation.md) can replace this
chart entirely: the operator then holds the collector configuration too, and
you turn coverage on or off with presets instead of values. It uses this
chart's names, so senders keep their address. See
[Moving from the scout-collector chart](./scout-operator/scoutinstallation.md#moving-from-the-scout-collector-chart).

### Enabling it

Install the operator first, then set `scout.supervisor.operator`:

```yaml showLineNumbers title="values.yaml"
scout:
  # The supervised roles below replace these; setting both is refused.
  agent:
    enabled: false
  daemon:
    enabled: false
  supervisor:
    agent:
      enabled: true
    daemon:
      enabled: true
    operator:
      enabled: true
      # Literal, not an env reference: the resource cannot read
      # ${env:K8S_CLUSTER_NAME} the way the supervisor config does.
      cluster: __YOUR_CLUSTER_NAME__
      bootstrap:
        endpoint: __YOUR_SCOUT_ENDPOINT__
        clientId: __YOUR_BOOTSTRAP_CLIENT_ID__
        # Create this on the API Keys page in the Scout console. Supply the
        # value inline, or point secret.name at a Secret you already manage.
        clientSecret: __YOUR_BOOTSTRAP_CLIENT_SECRET__
```

### Reading the node's pod logs

`/var/log/pods` is root-owned and unreadable to the user collectors run as. A
`filelog` receiver pointed at it matches no files and reports no error, so the
pipeline simply stays empty.

Mount the path and let that role run as root. Set it only on the role that
reads the node:

```yaml showLineNumbers title="values.yaml"
scout:
  supervisor:
    daemon:
      runAsRoot: true
      extraVolumes:
        - name: varlogpods
          hostPath:
            path: /var/log/pods
            type: Directory
      extraVolumeMounts:
        - name: varlogpods
          mountPath: /var/log/pods
          readOnly: true
```

`runAsRoot` grants the user id and nothing else: privilege escalation stays
off, the root filesystem read-only, and every Linux capability dropped.

Confirm it worked rather than assuming, since an empty pipeline and a
permission error look identical from outside the pod:

```bash
kubectl exec -n scout ds/scout-collector-daemon -c supervisor -- ls /var/log/pods
```

### Moving an existing release

The chart stops rendering the Deployment and DaemonSet, so the old workloads
have to go in the same operation. Sync with pruning enabled, or delete them
once the `ScoutCollector` resources are ready.

Leaving both in place means either the same telemetry sent twice, or, for a
DaemonSet using `hostNetwork`, new pods that cannot bind the node's ports and
crash-loop with `address already in use`.

Service names and ports are unchanged, so nothing sending telemetry has to be
reconfigured.

## Configuration Guide

## Using Otelcol style configuration

Following is an example of a values.yaml file that can be used to configure
scout collector using otelcol style configuration. Here the configuration
follows the same semantics as the Scout Collector config. This gives a greater
flexibility in terms of what you can configure to be scraped, collected etc.
Reference the [otel-collector-config](./otel-collector-config.md) for more
details.

```mdx-code-block
<Tabs>
<TabItem value="fargate" label="Fargate">
```

```yaml showLineNumbers title="values.yaml"
scout:
  endpoint: __YOUR_ENDPOINT__
  tokenUrl: __YOUR_TOKEN_URL__
  appName: __YOUR_APP_NAME__
  clientId: __YOUR_CLIENT_ID__
  clientSecret: __YOUR_CLIENT_SECRET__
  environment: <environment>
  clusterName: <cluster-name>
  distribution: microk8s


  daemon:
    enabled: false
  agent:
    enabled: true
    config: |
      receivers:
        otlp:
          protocols:
            grpc:
              endpoint: ${env:MY_POD_IP}:4317
            http:
              endpoint: ${env:MY_POD_IP}:4318

        k8s_cluster:
          auth_type: serviceAccount
          collection_interval: 60s
          node_conditions_to_report: [
            ready,
            memorypressure,
            diskpressure,
            pidpressure,
            networkunavailable ]
          resource_attributes:
            k8s.container.status.last_terminated_reason:
              enabled: true
          metrics:
            k8s.pod.status_reason:
              enabled: true
            k8s.node.condition:
              enabled: true
            # Requested and limit values, so used-vs-requested comparisons
            # work. Pinned because a receiver default is not a contract.
            k8s.container.cpu_request:
              enabled: true
            k8s.container.memory_request:
              enabled: true
            k8s.container.cpu_limit:
              enabled: true
            k8s.container.memory_limit:
              enabled: true
          # `pods` is the capacity denominator for per-node pod counts.
          allocatable_types_to_report: [
            cpu,
            memory,
            ephemeral-storage,
            storage,
            pods ]
        k8sobjects:
          objects:
            # Events use `watch`, which emits each event once as it happens.
            # `pull` re-ships every event every interval and multiplies rows
            # downstream without adding information.
            - name: events
              mode: watch
              exclude_watch_type: [DELETED]
              group: events.k8s.io
            # Everything below uses `mode: pull`: a watch only fires when an
            # object changes, so an object that is stable would be collected
            # once at startup and then never again.
            #
            # ResourceQuotas and PersistentVolumeClaims are core resources and
            # take no `group:`. Workload kinds live in the `apps` group.
            - name: resourcequotas
              mode: pull
              interval: 60s
            - name: deployments
              mode: pull
              interval: 60s
              group: apps
            # The objects below back the k8X app's node, workload and storage
            # views. They are the bulk of the object-snapshot volume, so drop
            # any you do not need if you are not using k8X.
            - name: pods
              mode: pull
              interval: 60s
            - name: nodes
              mode: pull
              interval: 60s
            - name: persistentvolumeclaims
              mode: pull
              interval: 60s
            - name: replicasets
              mode: pull
              interval: 60s
              group: apps
            - name: daemonsets
              mode: pull
              interval: 60s
              group: apps
            - name: statefulsets
              mode: pull
              interval: 60s
              group: apps

      processors:
        batch:
          timeout: 2s
          send_batch_size: 8192
          send_batch_max_size: 10000
        memory_limiter:
          check_interval: 5s
          limit_percentage: 80
          spike_limit_percentage: 30
        resource:
          attributes:
            - key: service.name
              value: {{ .Values.scout.appName }}
              action: upsert
        resource/k8s:
          attributes:
            - key: service.name
              value: k8s
              action: upsert
        resource/k8s-events:
          attributes:
            - key: service.name
              value: k8s-events
              action: upsert
        resource/env:
          attributes:
            - key: environment
              value: {{ .Values.scout.environment }}
              action: upsert
            - key: k8s.cluster.name
              value: {{ .Values.scout.clusterName }}
              action: upsert
        resourcedetection/eks:
          detectors: [env, eks]
          override: true
          eks:
            resource_attributes:
              k8s.cluster.name:
                enabled: true
        k8sattributes:
          auth_type: 'serviceAccount'
          extract:
            metadata:
              - k8s.namespace.name
              - k8s.pod.name
              - k8s.pod.hostname
              - k8s.pod.ip
              - k8s.pod.start_time
              - k8s.pod.uid
              - k8s.replicaset.uid
              - k8s.replicaset.name
              - k8s.deployment.uid
              - k8s.deployment.name
              - k8s.daemonset.uid
              - k8s.daemonset.name
              - k8s.statefulset.uid
              - k8s.statefulset.name
              - k8s.cronjob.name
              - k8s.job.uid
              - k8s.job.name
              - k8s.node.name
              - k8s.cluster.uid
              - container.image.name
              - container.image.tag
              - container.id
            annotations:
              - tag_name: service.name
                key: resource.opentelemetry.io/service.name
                from: pod
              - tag_name: service.namespace
                key: resource.opentelemetry.io/service.namespace
                from: pod
              - tag_name: service.version
                key: resource.opentelemetry.io/service.version
                from: pod
              - tag_name: service.instance.id
                key: resource.opentelemetry.io/service.instance.id
                from: pod
            labels:
              - tag_name: kube_app_name
                key: app.kubernetes.io/name
                from: pod
              - tag_name: kube_app_instance
                key: app.kubernetes.io/instance
                from: pod
              - tag_name: kube_app_version
                key: app.kubernetes.io/version
                from: pod
              - tag_name: kube_app_component
                key: app.kubernetes.io/component
                from: pod
              - tag_name: kube_app_part_of
                key: app.kubernetes.io/part-of
                from: pod
              - tag_name: kube_app_managed_by
                key: app.kubernetes.io/managed-by
                from: pod
          pod_association:
            - sources:
                - from: resource_attribute
                  name: k8s.pod.ip
            - sources:
                - from: resource_attribute
                  name: k8s.pod.uid
            - sources:
                - from: connection


      exporters:
        otlphttp/base14:
          endpoint: {{ .Values.scout.endpoint }}
          auth:
            authenticator: oauth2client
          tls:
            insecure_skip_verify: true

      extensions:
        health_check:
        pprof:
        zpages:
        oauth2client:
          client_id: {{ .Values.scout.clientId }}
          client_secret: {{ .Values.scout.clientSecret }}
          endpoint_params:
            audience: b14collector
          token_url: {{ .Values.scout.tokenUrl }}
          expiry_buffer: 10s
          tls:
            insecure_skip_verify: true

      service:
        extensions: [health_check, pprof, zpages, oauth2client]
        pipelines:
          traces:
            receivers: [otlp]
            processors: [memory_limiter, batch]
            exporters: [otlphttp/base14]
          logs:
            receivers: [otlp]
            processors: [memory_limiter, batch]
            exporters: [otlphttp/base14]
          logs/k8s-events:
            receivers: [ k8sobjects]
            processors: [
              memory_limiter,
              resource/k8s-events,
              resourcedetection/eks,
              resource/env,
              batch ]
            exporters: [ otlphttp/base14 ]
          logs/k8s-cluster:
            receivers: [ k8s_cluster ]
            processors: [
              memory_limiter,
              resource/k8s,
              resourcedetection/eks,
              resource/env,
              batch ]
            exporters: [ otlphttp/base14 ]
          metrics:
            receivers: [ otlp ]
            processors: [ memory_limiter, resource/env, batch ]
            exporters: [ otlphttp/base14 ]
          metrics/k8s:
            receivers: [ k8s_cluster ]
            processors: [
              memory_limiter,
              resource/k8s,
              resourcedetection/eks,
              resource/env,
              k8sattributes,
              batch ]
            exporters: [ otlphttp/base14 ]
        telemetry:
          logs:
            level: warn
            encoding: json

```

```mdx-code-block
</TabItem>
<TabItem value="managed-nodes" label="Managed Nodes">
```

```yaml showLineNumbers title="values.yaml"
scout:
  endpoint: __YOUR_ENDPOINT__
  tokenUrl: __YOUR_TOKEN_URL__
  appName: __YOUR_APP_NAME__
  clientId: __YOUR_CLIENT_ID__
  clientSecret: __YOUR_CLIENT_SECRET__
  environment: <environment>
  clusterName: <cluster-name>
  distribution: eks


  daemon:
    enabled: true
    config: |
      extensions:
        health_check:
          endpoint: ${env:MY_POD_IP}:13133
        zpages:
          endpoint: ${env:MY_POD_IP}:55679
      exporters:
        otlp/agent:
          endpoint: scout-agent-collector.scout.svc.cluster.local:4317
          tls:
            insecure: true

      processors:
        batch:
          timeout: 2s
          send_batch_size: 8192
          send_batch_max_size: 10000
        memory_limiter:
          check_interval: 5s
          limit_percentage: 80
          spike_limit_percentage: 30
        resource:
          attributes:
            - key: service.name
              value: {{ .Values.scout.appName }}
              action: upsert
        resource/k8s:
          attributes:
            - key: service.name
              value: k8s
              action: upsert
        resource/env:
          attributes:
            - key: environment
              value: {{ .Values.scout.environment }}
              action: upsert
            - key: k8s.cluster.name
              value: {{ .Values.scout.clusterName }}
              action: upsert
        resourcedetection/eks:
          detectors: [env, eks]
          override: true
          eks:
            resource_attributes:
              k8s.cluster.name:
                enabled: true
        k8sattributes:
          auth_type: 'serviceAccount'
          extract:
            metadata:
              - k8s.namespace.name
              - k8s.pod.name
              - k8s.pod.hostname
              - k8s.pod.ip
              - k8s.pod.start_time
              - k8s.pod.uid
              - k8s.replicaset.uid
              - k8s.replicaset.name
              - k8s.deployment.uid
              - k8s.deployment.name
              - k8s.daemonset.uid
              - k8s.daemonset.name
              - k8s.statefulset.uid
              - k8s.statefulset.name
              - k8s.cronjob.name
              - k8s.job.uid
              - k8s.job.name
              - k8s.node.name
              - k8s.cluster.uid
              - container.image.name
              - container.image.tag
              - container.id
            annotations:
              - tag_name: service.name
                key: resource.opentelemetry.io/service.name
                from: pod
              - tag_name: service.namespace
                key: resource.opentelemetry.io/service.namespace
                from: pod
              - tag_name: service.version
                key: resource.opentelemetry.io/service.version
                from: pod
              - tag_name: service.instance.id
                key: resource.opentelemetry.io/service.instance.id
                from: pod
            labels:
              - tag_name: kube_app_name
                key: app.kubernetes.io/name
                from: pod
              - tag_name: kube_app_instance
                key: app.kubernetes.io/instance
                from: pod
              - tag_name: kube_app_version
                key: app.kubernetes.io/version
                from: pod
              - tag_name: kube_app_component
                key: app.kubernetes.io/component
                from: pod
              - tag_name: kube_app_part_of
                key: app.kubernetes.io/part-of
                from: pod
              - tag_name: kube_app_managed_by
                key: app.kubernetes.io/managed-by
                from: pod
          pod_association:
            - sources:
                - from: resource_attribute
                  name: k8s.pod.ip
            - sources:
                - from: resource_attribute
                  name: k8s.pod.uid
            - sources:
                - from: connection

      receivers:
        otlp:
          protocols:
            grpc:
              endpoint: ${env:MY_POD_IP}:4317
            http:
              endpoint: ${env:MY_POD_IP}:4318
        kubeletstats:
          collection_interval: 60s
          endpoint: https://${env:K8S_NODE_NAME}:10250
          insecure_skip_verify: true
          auth_type: 'serviceAccount'
          metric_groups:
            - node
            - pod
            - volume
            - container
          extra_metadata_labels:
            - container.id
        filelog:
          include:
            - /var/log/pods/*/*/*.log
          start_at: end
          include_file_path: true
          include_file_name: false
          operators:
            - type: container
              id: container-parser
      service:
        extensions: [zpages, health_check]
        pipelines:
          traces:
            receivers: [otlp]
            processors: [memory_limiter, resource, resource/env, batch]
            exporters: [otlp/agent]
          logs:
            receivers: [otlp, filelog]
            processors: [memory_limiter, resource/env, batch]
            exporters: [otlp/agent]
          metrics:
            receivers: [otlp]
            processors: [memory_limiter, resource/env, batch]
            exporters: [otlp/agent]
          metrics/k8s:
            receivers: [kubeletstats]
            processors:
              [
                memory_limiter,
                resource/k8s,
                resourcedetection/eks,
                resource/env,
                k8sattributes,
                batch,
              ]
            exporters: [otlp/agent]
        telemetry:
          logs:
            level: warn
            encoding: json

  agent:
    enabled: true
    config: |
      extensions:
        health_check:
          endpoint: ${env:MY_POD_IP}:13133
        zpages:
          endpoint: ${env:MY_POD_IP}:55679
        oauth2client:
          client_id: {{ .Values.scout.clientId }}
          client_secret: {{ .Values.scout.clientSecret }}
          endpoint_params:
            audience: b14collector
          token_url: {{ .Values.scout.tokenUrl }}
          expiry_buffer: 10s
          tls:
            insecure_skip_verify: true
      exporters:
        debug:
          verbosity: detailed
        otlphttp/base14:
          endpoint: {{ .Values.scout.endpoint }}
          auth:
            authenticator: oauth2client
          tls:
            insecure_skip_verify: true
      processors:
        batch:
          timeout: 2s
          send_batch_size: 8192
          send_batch_max_size: 10000
        memory_limiter:
          check_interval: 5s
          limit_percentage: 80
          spike_limit_percentage: 30
        resource:
          attributes:
          - key: service.name
            value: {{ .Values.scout.appName }}
            action: upsert
        resource/k8s:
          attributes:
          - key: service.name
            value: k8s
            action: upsert
        resource/env:
          attributes:
          - key: environment
            value: {{ .Values.scout.environment }}
            action: upsert
          - key: k8s.cluster.name
            value: {{ .Values.scout.clusterName }}
            action: upsert
        resourcedetection/eks:
          detectors: [env,  eks]
          override: true
          eks:
            resource_attributes:
              k8s.cluster.name:
                enabled: true
        k8sattributes:
          auth_type: 'serviceAccount'
          extract:
            metadata:
              - k8s.namespace.name
              - k8s.pod.name
              - k8s.pod.hostname
              - k8s.pod.ip
              - k8s.pod.start_time
              - k8s.pod.uid
              - k8s.replicaset.uid
              - k8s.replicaset.name
              - k8s.deployment.uid
              - k8s.deployment.name
              - k8s.daemonset.uid
              - k8s.daemonset.name
              - k8s.statefulset.uid
              - k8s.statefulset.name
              - k8s.cronjob.name
              - k8s.job.uid
              - k8s.job.name
              - k8s.node.name
              - k8s.cluster.uid
              - container.image.name
              - container.image.tag
              - container.id
            annotations:
              - tag_name: service.name
                from: pod
              - tag_name: service.namespace
                key: resource.opentelemetry.io/service.namespace
                from: pod
              - tag_name: service.version
                key: resource.opentelemetry.io/service.version
                from: pod
              - tag_name: service.instance.id
                key: resource.opentelemetry.io/service.instance.id
                from: pod
            labels:
              - tag_name: kube_app_name
                key: app.kubernetes.io/name
                from: pod
              - tag_name: kube_app_instance
                key: app.kubernetes.io/instance
                from: pod
              - tag_name: kube_app_version
                key: app.kubernetes.io/version
                from: pod
              - tag_name: kube_app_component
                key: app.kubernetes.io/component
                from: pod
              - tag_name: kube_app_part_of
                key: app.kubernetes.io/part-of
                from: pod
              - tag_name: kube_app_managed_by
                key: app.kubernetes.io/managed-by
                from: pod
          pod_association:
              - sources:
                  - from: resource_attribute
                    name: k8s.pod.ip
              - sources:
                  - from: resource_attribute
                    name: k8s.pod.uid
              - sources:
                  - from: connection
        resource/k8s-events:
          attributes:
            - key: service.name
              value: "k8s-events"
              action: upsert
      receivers:
        otlp:
          protocols:
            http:
              endpoint: ${env:MY_POD_IP}:4318
            grpc:
              endpoint: ${env:MY_POD_IP}:4317
        k8s_cluster:
          auth_type: serviceAccount
          collection_interval: 60s
          node_conditions_to_report: [
            ready,
            memorypressure,
            diskpressure,
            pidpressure,
            networkunavailable ]
          resource_attributes:
            k8s.container.status.last_terminated_reason:
              enabled: true
          metrics:
            k8s.pod.status_reason:
              enabled: true
            k8s.node.condition:
              enabled: true
            # Requested and limit values, so used-vs-requested comparisons
            # work. Pinned because a receiver default is not a contract.
            k8s.container.cpu_request:
              enabled: true
            k8s.container.memory_request:
              enabled: true
            k8s.container.cpu_limit:
              enabled: true
            k8s.container.memory_limit:
              enabled: true
          # `pods` is the capacity denominator for per-node pod counts.
          allocatable_types_to_report: [
            cpu,
            memory,
            ephemeral-storage,
            storage,
            pods ]
        k8sobjects:
          objects:
            # Events use `watch`, which emits each event once as it happens.
            # `pull` re-ships every event every interval and multiplies rows
            # downstream without adding information.
            - name: events
              mode: watch
              exclude_watch_type: [DELETED]
              group: events.k8s.io
            # Everything below uses `mode: pull`: a watch only fires when an
            # object changes, so an object that is stable would be collected
            # once at startup and then never again.
            #
            # ResourceQuotas and PersistentVolumeClaims are core resources and
            # take no `group:`. Workload kinds live in the `apps` group.
            - name: resourcequotas
              mode: pull
              interval: 60s
            - name: deployments
              mode: pull
              interval: 60s
              group: apps
            # The objects below back the k8X app's node, workload and storage
            # views. They are the bulk of the object-snapshot volume, so drop
            # any you do not need if you are not using k8X.
            - name: pods
              mode: pull
              interval: 60s
            - name: nodes
              mode: pull
              interval: 60s
            - name: persistentvolumeclaims
              mode: pull
              interval: 60s
            - name: replicasets
              mode: pull
              interval: 60s
              group: apps
            - name: daemonsets
              mode: pull
              interval: 60s
              group: apps
            - name: statefulsets
              mode: pull
              interval: 60s
              group: apps
      service:
        extensions: [ oauth2client, zpages, health_check ]
        pipelines:
          traces:
            receivers: [ otlp]
            processors: [ memory_limiter, resource, resource/env, batch ]
            exporters: [ otlphttp/base14 ]
          logs:
            receivers: [ otlp ]
            processors: [ memory_limiter, resource/env, batch ]
            exporters: [ otlphttp/base14, debug ]
          logs/k8s-events:
            receivers: [ k8sobjects]
            processors: [
              memory_limiter,
              resource/k8s-events,
              resourcedetection/eks,
              resource/env,
              batch ]
            exporters: [ otlphttp/base14 ]
          logs/k8s-cluster:
            receivers: [ k8s_cluster ]
            processors: [
              memory_limiter,
              resource/k8s,
              resourcedetection/eks,
              resource/env,
              batch ]
            exporters: [ otlphttp/base14 ]
          metrics:
            receivers: [ otlp ]
            processors: [ memory_limiter, resource/env, batch ]
            exporters: [ otlphttp/base14 ]
          metrics/k8s:
            receivers: [ k8s_cluster ]
            processors: [
              memory_limiter,
              resource/k8s,
              resourcedetection/eks,
              resource/env,
              k8sattributes,
              batch ]
            exporters: [ otlphttp/base14 ]
        telemetry:
          logs:
            level: warn
            encoding: json
```

```mdx-code-block
</TabItem>
</Tabs>
```

## Scout helm chart uses the above configuration to configure the Scout Collector

1. Collects logs for the current cluster(for Managed nodes only).
2. Sends k8s events data.
3. Sends node and pods metrics data.
4. Sends apps metrics data for the configured app endpoints.
5. Sets up a local otlp endpoint for apps to send traces which are then
   forwarded to Scout.

Once deployed, your cluster telemetry flows into
[base14 Scout](https://base14.io/scout) - unified logs, metrics, and
traces from every node and pod in a single platform.

## Related Guides

- [k8X](../../operate/k8x/getting-started.md) - Explore this telemetry as
  clusters, nodes, namespaces, and workloads in Scout
- [Scout Exporter Configuration](./scout-exporter.md) - Configure authentication
  to send data to Scout
- [OpenTelemetry Operator Setup](./opentelemetry-operator-setup.md) -
  Auto-instrumentation and CRD-based collector management
- [Advanced Collector Configuration](./otel-collector-config.md) - Customize
  your collector setup
- [AWS ECS/Fargate Setup](./ecs-setup.md) - Alternative container deployment
  option

## Learn More

- [Why Unified Observability Matters](/blog/unified-observability) - Benefits
  for growing engineering teams
- [Kubernetes Observability Cost](/kubernetes-observability-cost/) - Why
  per-host and custom-metric pricing grows with pod count
