---
title: Send host metrics to infraX with OpenTelemetry
sidebar_label: Host Metrics
description:
  What infraX needs from the OpenTelemetry Collector to show your hosts, which
  scrapers to turn on, and which resource attributes name and group them.
keywords:
  [
    host metrics,
    hostmetrics receiver,
    resourcedetection processor,
    infrastructure monitoring,
    server monitoring,
    host.name,
    cloud attributes,
    infraX,
    base14 scout,
  ]
tags: [linux, windows, opentelemetry, base14 scout]
sidebar_position: 3.4
---

# Host metrics for infraX

infraX shows every machine you run as a map or a list, with its CPU, memory,
disk and network. It needs two things from the OpenTelemetry Collector on each
host: the `hostmetrics` receiver for the numbers, and the `resourcedetection`
processor to say which host they came from.

If infraX says "No hosts are sending host metrics in this range", work through
this page.

## Before you start

You need a collector on each host that already sends data to Scout. If you
don't have one, follow [Linux setup](./linux-setup.md) or
[Windows setup](./windows-setup.md) first.

## Configure the collector

Add the receiver and the processor below to your config. If you followed one
of the setup guides, you already have both: check the scrapers and the
`detectors` against this example.

```yaml showLineNumbers title="config.yaml"
receivers:
  hostmetrics:
    collection_interval: 60s
    scrapers:
      cpu:
      memory:
      disk:
      filesystem:
      network:
      load:

processors:
  resourcedetection:
    detectors: [env, ec2, system]
    timeout: 5s
    override: false
```

Then add both names to the metrics pipeline you already have. Keep its other
receivers, processors and exporters, and put `resourcedetection` before
`batch` if you use it. For example:

```yaml showLineNumbers title="config.yaml"
service:
  pipelines:
    metrics:
      receivers: [hostmetrics]
      processors: [resourcedetection]
      exporters: [otlphttp/b14]
```

Your pipeline may have a longer name, such as `metrics/hostmetrics` in the
Windows guide. Any metrics pipeline works.

Replace `ec2` with the detector for your cloud, and leave it out on a machine
that isn't in one:

| Where the host runs | `detectors` |
| --- | --- |
| AWS EC2 | `[env, ec2, system]` |
| Google Compute Engine | `[env, gcp, system]` |
| Azure VM | `[env, azure, system]` |
| Your own hardware, or another provider | `[env, system]` |

Keep the cloud detector before `system`. When two detectors set the same
attribute, the first one wins.

Keep `collection_interval` at 60 seconds or less. infraX marks a host as
**No data** once it has been silent for about three minutes.

## What each scraper provides

| Scraper | What infraX shows |
| --- | --- |
| `cpu` | CPU use, CPU by state, and the number of vCPUs |
| `memory` | Memory use, and total memory |
| `filesystem` | Disk use, for the host and for each mount |
| `disk` | Disk reads and writes |
| `network` | Network traffic in and out |
| `load` | Load average |

You can also add `paging` for swap and `system` for uptime. The default
metrics of each scraper are enough, so you don't need a `metrics:` block.

## Attributes that identify a host

A host needs at least one of these. Rows with neither are not shown.

| Attribute | Set by | Used for |
| --- | --- | --- |
| `host.id` | The `ec2`, `gcp` and `azure` detectors | Telling hosts apart |
| `host.name` | The `system` detector and the cloud detectors | The name you see. Also tells hosts apart when there is no `host.id` |

Without `host.id`, two hosts with the same name in the same cluster, or both
outside a cluster, appear as one.

## Attributes that group hosts

infraX groups the map by cluster to begin with. You can change that with
**Group by**.

| Group by | Attribute | Set by |
| --- | --- | --- |
| Cluster | `k8s.cluster.name` | You, on Kubernetes nodes. The `gcp` detector also sets it on GKE |
| Availability zone | `cloud.availability_zone` | The `ec2` and `gcp` detectors. Off by default in `azure` |
| Instance type | `host.type`, or `azure.vm.size` on Azure | The `ec2`, `gcp` and `azure` detectors |
| Environment | `environment` | You, with the `resource` processor. Scout can be set to read another attribute |

A host with no `k8s.cluster.name` is grouped by where it runs, from
`cloud.platform`: **EC2**, **ECS**, **Compute Engine** or **Azure VM**. Any
other platform shows its own value, and a host without the attribute goes under
**Other hosts**.

You can also filter and group by any other resource attribute your hosts send,
such as a team or a service tier.

To set `environment`, add a `resource` processor and list it in the pipeline
after `resourcedetection`:

```yaml showLineNumbers title="config.yaml"
processors:
  resource:
    attributes:
      - key: environment
        value: production
        action: upsert
```

## Collectors that run in a container

A collector in a container sees the container, not the host. Fix all three of
these, or the numbers and the names will be wrong.

**Read the host's files.** Mount the host's root at `/hostfs`, read-only, and
point the receiver at it:

```yaml showLineNumbers title="config.yaml"
receivers:
  hostmetrics:
    root_path: /hostfs
```

**Use the host's network.** Network traffic is counted for the network the
collector runs in, even with `root_path`. Set `hostNetwork: true` on the
collector's pod, or run the container with `--network host`. Without it, the
network numbers are the container's own.

**Use the host's name.** On Kubernetes, don't rely on the detected name: it can
be the pod's. Pass the node's name to the collector and use that:

```yaml showLineNumbers title="Collector container"
env:
  - name: K8S_NODE_NAME
    valueFrom:
      fieldRef:
        fieldPath: spec.nodeName
```

```yaml showLineNumbers title="config.yaml"
processors:
  resource:
    attributes:
      - key: host.name
        value: ${env:K8S_NODE_NAME}
        action: upsert
      - key: k8s.node.name
        value: ${env:K8S_NODE_NAME}
        action: upsert
      - key: k8s.cluster.name
        value: my-cluster
        action: upsert
      - key: environment
        value: production
        action: upsert
```

If your config already has a `resource` processor, add these entries to it
instead of defining a second one. List `resource` after `resourcedetection` in
the pipeline, so your values win.

infraX also lists Kubernetes nodes from the `k8s_cluster` and `kubeletstats`
receivers, without `hostmetrics`. Those nodes show CPU, memory and disk use,
but not network, disk activity or individual mounts.

## Check that it works

Restart the collector, wait two or three minutes, then open infraX with a
range of 15 minutes or 1 hour. Your hosts should be on the map.

If they are not:

- **Look at the collector's log.** Errors from `hostmetrics`, or from the
  exporter, explain most empty maps.
- **Check the pipeline.** `hostmetrics` and `resourcedetection` must both be
  listed in the same metrics pipeline under `service.pipelines`. Defining them
  is not enough.
- **Check the name.** If infraX warns about agents without `host.id` or
  `host.name`, `resourcedetection` is missing or isn't detecting anything.

## Related Guides

- [Linux setup](./linux-setup.md) - Install the collector on Linux and VMs
- [Windows setup](./windows-setup.md) - Install the collector on Windows
- [Kubernetes (Helm) Setup](./kubernetes-helm-setup.md) - Deploy the
  collector on Kubernetes
- [OTel Collector Configuration](./otel-collector-config.md) - Full
  receiver, processor, and exporter reference
