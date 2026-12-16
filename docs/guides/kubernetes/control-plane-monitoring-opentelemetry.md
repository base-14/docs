---
title: Kubernetes control plane monitoring with OTel
sidebar_label: Control plane monitoring
sidebar_position: 9
description: >-
  Scrape the API server, etcd, scheduler and controller manager with the
  OpenTelemetry Collector. Tested config, and what managed clusters do not
  expose.
keywords:
  - kubernetes control plane monitoring
  - monitor etcd scheduler controller-manager opentelemetry
  - kube-scheduler metrics
  - kube-controller-manager metrics
  - kube-apiserver metrics
  - opentelemetry prometheus receiver
---

# Kubernetes control plane monitoring with OTel

Run one OpenTelemetry Collector pod on the control plane node with `hostNetwork:
true`, and scrape four local ports with the `prometheus` receiver. Host
networking is needed because kubeadm binds the scheduler, the controller manager
and etcd's metrics port to `127.0.0.1`. On EKS, GKE and AKS you cannot do this;
use the provider's own route.

This page is for self-managed clusters that run the control plane as static
pods, as kubeadm and kind do. For other distributions, see
[RKE2](../../instrument/component/rke2.md) and
[K3s](../../instrument/component/k3s.md).

## Ports and access

| Component | Address | Protocol | Access |
| --- | --- | --- | --- |
| API server | `127.0.0.1:6443` | HTTPS | Service account token |
| etcd | `127.0.0.1:2381` | HTTP | None |
| Scheduler | `127.0.0.1:10259` | HTTPS | Service account token |
| Controller manager | `127.0.0.1:10257` | HTTPS | Service account token |

kubeadm binds the scheduler, the controller manager and etcd's metrics port to
loopback, in its [control plane
manifests](https://github.com/kubernetes/kubernetes/blob/release-1.37/cmd/kubeadm/app/phases/controlplane/manifests.go)
and its [etcd
manifest](https://github.com/kubernetes/kubernetes/blob/release-1.37/cmd/kubeadm/app/phases/etcd/local.go).
The API server listens on every interface. We use `127.0.0.1` for it too, so that
all four jobs stay on the node.

Some guides tell you to change `--bind-address` to `0.0.0.0` so that a scraper
elsewhere can connect. With a Collector on the host network you do not need to,
and those three ports stay private to the node.

## Allow the Collector to read metrics

The token needs `get` on the `/metrics` path. `labx` is our test namespace;
replace it with yours.

```yaml title="rbac.yaml"
apiVersion: v1
kind: ServiceAccount
metadata: {name: otel-control-plane, namespace: labx}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata: {name: otel-control-plane}
rules:
  - nonResourceURLs: ["/metrics"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata: {name: otel-control-plane}
roleRef: {apiGroup: rbac.authorization.k8s.io, kind: ClusterRole, name: otel-control-plane}
subjects: [{kind: ServiceAccount, name: otel-control-plane, namespace: labx}]
```

## Configure the Collector

Four scrape jobs, then a filter that keeps 16 metrics and drops the rest. The
API server alone serves thousands of series, so keep the filter.

```yaml title="configmap.yaml"
apiVersion: v1
kind: ConfigMap
metadata: {name: otel-control-plane, namespace: labx}
data:
  config.yaml: |
    receivers:
      prometheus:
        config:
          scrape_configs:
            - job_name: kube-apiserver
              scheme: https
              tls_config: {ca_file: /var/run/secrets/kubernetes.io/serviceaccount/ca.crt, server_name: kubernetes}
              authorization: {credentials_file: /var/run/secrets/kubernetes.io/serviceaccount/token}
              scrape_interval: 30s
              static_configs: [{targets: ["127.0.0.1:6443"]}]
            - job_name: kube-scheduler
              scheme: https
              tls_config: {insecure_skip_verify: true}
              authorization: {credentials_file: /var/run/secrets/kubernetes.io/serviceaccount/token}
              scrape_interval: 30s
              static_configs: [{targets: ["127.0.0.1:10259"]}]
            - job_name: kube-controller-manager
              scheme: https
              tls_config: {insecure_skip_verify: true}
              authorization: {credentials_file: /var/run/secrets/kubernetes.io/serviceaccount/token}
              scrape_interval: 30s
              static_configs: [{targets: ["127.0.0.1:10257"]}]
            - job_name: etcd
              scrape_interval: 30s
              static_configs: [{targets: ["127.0.0.1:2381"]}]
    processors:
      filter/keep:
        error_mode: ignore
        metric_conditions:
          - 'not IsMatch(metric.name, "^(up|apiserver_request_total|apiserver_request_duration_seconds|apiserver_current_inflight_requests|apiserver_flowcontrol_rejected_requests_total|apiserver_admission_webhook_rejection_count|scheduler_pending_pods|scheduler_schedule_attempts_total|workqueue_depth|workqueue_adds_total|etcd_server_has_leader|etcd_server_leader_changes_seen_total|etcd_disk_wal_fsync_duration_seconds|etcd_disk_backend_commit_duration_seconds|etcd_mvcc_db_total_size_in_bytes|etcd_server_quota_backend_bytes)$")'
      batch: {}
    exporters:
      debug: {verbosity: detailed}
    service:
      pipelines:
        metrics: {receivers: [prometheus], processors: [filter/keep, batch], exporters: [debug]}
```

The `debug` exporter prints to the Collector log, which is how we checked the
result. To send the data to Scout, replace it with the `otlp_http/b14` exporter
from [Kubernetes cluster
monitoring](../../instrument/component/k8s-cluster.md#configuration). The
top-level `metric_conditions` field needs contrib 0.146.0 or later.

### Why two jobs skip TLS verification

The API server's certificate is signed by the cluster CA, so the Collector can
check it with `ca.crt`. The scheduler and controller manager are different.
Unless you pass them `--tls-cert-file` and `--tls-private-key-file`, each one
generates a [self-signed
certificate](https://kubernetes.io/docs/reference/command-line-tools-reference/kube-scheduler/)
that no CA can confirm. Skipping the check is acceptable here because the
connection never leaves the node. Do not copy that setting to a job that
connects over the network.

## Run it on the control plane node

```yaml title="pod.yaml"
apiVersion: v1
kind: Pod
metadata: {name: otel-control-plane, namespace: labx}
spec:
  serviceAccountName: otel-control-plane
  hostNetwork: true
  nodeSelector: {node-role.kubernetes.io/control-plane: ""}
  tolerations: [{key: node-role.kubernetes.io/control-plane, effect: NoSchedule}]
  containers:
    - name: otelcol
      image: otel/opentelemetry-collector-contrib:0.166.0
      args: ["--config=/etc/otel/config.yaml"]
      volumeMounts: [{name: cfg, mountPath: /etc/otel}]
  volumes: [{name: cfg, configMap: {name: otel-control-plane}}]
```

Our cluster had one control plane node, so a single pod was enough. With
several, use a DaemonSet with the same `nodeSelector` and `tolerations`, so that
each node scrapes itself. We did not test that setup.

## Check the result

```bash
kubectl -n labx logs otel-control-plane
```

Each job should report `up` as 1. This is the controller manager's entry, with
the lines in between removed:

```text
     -> service.name: Str(kube-controller-manager)
     -> service.instance.id: Str(127.0.0.1:10257)
     -> Name: up
Value: 1.000000
```

All four jobs returned 1 in our run, and sent these metrics:

| `service.name` | Metrics received besides `up` |
| --- | --- |
| `kube-apiserver` | `apiserver_request_total`, `apiserver_request_duration_seconds`, `apiserver_current_inflight_requests`, `workqueue_depth`, `workqueue_adds_total` |
| `etcd` | `etcd_server_has_leader`, `etcd_server_leader_changes_seen_total`, `etcd_disk_wal_fsync_duration_seconds`, `etcd_disk_backend_commit_duration_seconds`, `etcd_mvcc_db_total_size_in_bytes`, `etcd_server_quota_backend_bytes` |
| `kube-scheduler` | `scheduler_pending_pods`, `scheduler_schedule_attempts_total`, `workqueue_depth`, `workqueue_adds_total` |
| `kube-controller-manager` | `workqueue_depth`, `workqueue_adds_total` |

Two metrics in the filter sent nothing:
`apiserver_flowcontrol_rejected_requests_total` and
`apiserver_admission_webhook_rejection_count`. Do not treat their absence as a
broken scrape.

### Keep the job name

The receiver turns the scrape job name into `service.name`. Three components
send `workqueue_depth`, and the job name is the only clear way to tell them
apart. If your pipeline has a `resource` processor that overwrites
`service.name`, leave it out here or copy the job name to another attribute
first.

## What to alert on

| Metric | Threshold | What it means |
| --- | --- | --- |
| `up` | `== 0`, or no data, per job | The component is down or the scrape is broken. |
| `etcd_server_has_leader` | `== 0` | This etcd member has no leader, so writes fail. |
| `scheduler_pending_pods`, `queue="unschedulable"` | `> 0` for 10 minutes | Pods fit on no node. See [FailedScheduling](./nodes-are-available-failedscheduling.md). |
| `workqueue_depth`, job `kube-controller-manager` | Rising for 15 minutes | Controllers are falling behind. |

Evaluated on lab data, the first three conditions were false, as they should be
on a healthy control plane: `up` read 1, `etcd_server_has_leader` read 1, and
every `scheduler_pending_pods` queue read 0. We did not break the control plane
to see them become true.

If the whole node goes down, the Collector on it goes down too. That is why the
first rule also covers missing data. For more etcd alerts, see
[etcd monitoring](../../instrument/component/etcd.md).

## Managed clusters

The provider runs the control plane on machines you cannot schedule pods on, so
the setup above does not apply. The table is from the providers' documentation.
We did not test it.

| Provider | What you can get | Limits |
| --- | --- | --- |
| [EKS](https://docs.aws.amazon.com/eks/latest/userguide/view-raw-metrics.html) | API server metrics at `/metrics`. From Kubernetes 1.28, scheduler and controller manager metrics through the `metrics.eks.amazonaws.com` API group | The page lists no etcd endpoint |
| [GKE](https://docs.cloud.google.com/kubernetes-engine/docs/how-to/control-plane-metrics) | API server, scheduler and controller manager metrics, once you enable them | They go to Cloud Monitoring, and etcd is not one of the components you can select |
| [AKS](https://learn.microsoft.com/en-us/azure/aks/control-plane-metrics-monitor) | API server and etcd by default; scheduler and controller manager if you turn them on | Works only with the managed Prometheus service in Azure Monitor |

## Tested and not tested

Tested on 16 December 2026 on a kind cluster with Kubernetes 1.37.0, one control
plane node and Collector contrib 0.166.0: the RBAC, the four scrape jobs and the
filter.

Not tested: several control plane nodes, the managed clusters, and the alert
conditions during a real failure.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [0/3 nodes are available](./nodes-are-available-failedscheduling.md)
- [Kubelet stopped posting node
  status](./kubelet-stopped-posting-node-status.md)
