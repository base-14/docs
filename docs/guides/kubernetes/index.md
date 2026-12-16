---
title: Kubernetes troubleshooting by error message
sidebar_label: Kubernetes Troubleshooting
sidebar_position: 9
description: >-
  Find the fix by the exact Kubernetes or Helm message you see: pods,
  scheduling, storage, nodes, rollouts and releases, each reproduced on a test
  cluster.
keywords:
  - kubernetes troubleshooting
  - kubernetes error messages
  - back-off restarting failed container
  - failedscheduling
  - exit code 137
  - helm upgrade failed
  - kubelet stopped posting node status
---

# Kubernetes troubleshooting by error message

Find your message in the tables below and open the page beside it. If you have
no message yet, run `kubectl describe` on the pod, node or claim that looks
wrong and read the `Events` section at the bottom. We tested each page on a kind
cluster running Kubernetes v1.37.0 on 16 December 2026, and each one lists what
was tested and what was not.

## Pods and scheduling

| Message | Page |
| --- | --- |
| `0/3 nodes are available: 1 Insufficient cpu, 2 node(s) had untolerated taint(s).` | [Fix FailedScheduling](./nodes-are-available-failedscheduling.md) |
| `pod has unbound immediate PersistentVolumeClaims` | [Fix an unbound claim](./unbound-immediate-persistentvolumeclaims.md) |
| `Exit Code: 137`, with reason `OOMKilled` or `Error` | [Exit code 137](./exit-code-137.md) |
| Restart count keeps rising | [Pod restart alerts](./pod-restart-alerts-opentelemetry.md) |

## Nodes and the control plane

| Message | Page |
| --- | --- |
| `Kubelet stopped posting node status.` | [Fix a node that went silent](./kubelet-stopped-posting-node-status.md) |
| No metrics from the API server, etcd, scheduler or controller manager | [Control plane monitoring](./control-plane-monitoring-opentelemetry.md) |

## Rollouts and Helm releases

| Message | Page |
| --- | --- |
| `error: deployment "web" exceeded its progress deadline` | [Fix a stuck rollout](./deployment-exceeded-progress-deadline.md) |
| `another operation (install/upgrade/rollback) is in progress` | [Unblock a Helm release](./helm-another-operation-in-progress.md) |
| `context deadline exceeded` from `helm upgrade` | [Fix a Helm timeout](./helm-upgrade-context-deadline-exceeded.md) |

## Back-off restarting failed container

`Back-off restarting failed container` means the container keeps exiting and
the kubelet is waiting before it starts it again. The event does not say why.
The last exit does: read `Last State` in `kubectl describe pod`, then pick the
row that matches.

| Last exit | What happened | Page |
| --- | --- | --- |
| `OOMKilled`, exit code 137 | The kernel killed the container at its memory limit | [Exit code 137](./exit-code-137.md) |
| `Error`, exit code 1 | The application stopped itself, and its previous log says why | [Worked example](./pod-restart-alerts-opentelemetry.md#worked-example) |
| None. The pod never started and reads `ImagePullBackOff` | The image cannot be pulled. This event reads `Back-off pulling image` | [Stuck rollout](./deployment-exceeded-progress-deadline.md) |

## Related guides

- [Kubernetes cluster monitoring](../../instrument/component/k8s-cluster.md):
  the Collector setup that the alerts on these pages use.
- [k8X](../../operate/k8x/getting-started.md): clusters, nodes and workloads in
  base14 Scout.
