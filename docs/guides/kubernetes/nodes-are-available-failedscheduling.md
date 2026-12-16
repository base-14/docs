---
title: "0/3 nodes are available: fix FailedScheduling"
sidebar_label: 0/3 nodes are available
sidebar_position: 1
description: >-
  Read each clause of the FailedScheduling event, find which one blocks your
  pod, and fix CPU requests, taints or volumes. Real output from Kubernetes
  1.37.
keywords:
  - 0/3 nodes are available
  - failedscheduling
  - 0/3 nodes are available insufficient cpu
  - node(s) had untolerated taint(s)
  - insufficient cpu but usage is low
  - preemption is not helpful for scheduling
  - pod stuck pending
---

# 0/3 nodes are available: fix FailedScheduling

The scheduler checked every node and none can take the pod. Each clause after
the colon counts the nodes rejected for one reason, so start with the clause
for the node you expected to use. The usual cause is a CPU or memory request
that is larger than the free capacity. Start with `kubectl describe pod` and
read the last event.

The second number is your node count. `0/1` on a laptop cluster and `0/4` on a
bigger one mean the same thing.

## Decode the message

| Clause | Meaning | Check |
| --- | --- | --- |
| `Insufficient cpu`, `Insufficient memory` | The pod's request does not fit in what is left after other pods' requests | `Allocated resources` in `kubectl describe nodes` |
| `node(s) had untolerated taint(s)` | The node has a taint and the pod has no matching toleration | `Taints` in `kubectl describe node` |
| `pod has unbound immediate PersistentVolumeClaims` | A claim the pod uses has no volume | [Unbound claims](./unbound-immediate-persistentvolumeclaims.md) |
| `node(s) didn't match Pod's node affinity/selector` | No node label matches the pod's `nodeSelector` or required affinity | Node labels |
| `node(s) were unschedulable` | The node is cordoned | `SchedulingDisabled` in `kubectl get nodes` |
| `Too many pods` | The node is at its pod limit | `Allocatable` in `kubectl describe node` |
| `node(s) didn't have free ports for the requested pod ports` | Another pod on the node holds the same `hostPort` | `hostPort` in the pod spec |
| `node(s) didn't match PersistentVolume's node affinity` | The volume can only be used from another node or zone | Node affinity on the volume |

The lab reproduced `Insufficient cpu`, the taint clause and the unbound claim.
The rest come from the
[scheduler source for v1.37.0](https://github.com/kubernetes/kubernetes/tree/v1.37.0/pkg/scheduler/framework/plugins).

Two clauses changed wording between releases:

| Clause | Release | Text |
| --- | --- | --- |
| Taint | 1.23 and earlier | `had taint {key: value}, that the pod didn't tolerate` |
| Taint | 1.24 to 1.34 | `had untolerated taint {key: value}` |
| Taint | 1.35 and later | `had untolerated taint(s)` |
| Volume | 1.32 and earlier | `had volume node affinity conflict` |
| Volume | 1.33 and later | `didn't match PersistentVolume's node affinity` |

From 1.35 the event no longer names the taint, so you have to read it from the
node.

## Confirm it

Here `report-builder` has been Pending since it was created:

```bash
kubectl -n storefront describe pod/report-builder-545b6d4889-jj9cp
```

```text
Events:
  Type     Reason            Age                  From               Message
  ----     ------            ----                 ----               -------
  Warning  FailedScheduling  48s (x6 over 2m18s)  default-scheduler  0/3 nodes are available: 1 Insufficient cpu, 2 node(s) had untolerated taint(s). preemption: 0/3 nodes are available: 3 Preemption is not helpful for scheduling.
```

Two of the three nodes are ruled out by taints: the control plane node and
`k8x-dev-worker2`, which carries `workload=restricted:NoSchedule`. That leaves
`k8x-dev-worker`, and it cannot supply the CPU this pod asks for. The preemption
clause adds that evicting lower-priority pods would not make room either.

The scheduler
[stops at the first check a node fails](https://github.com/kubernetes/kubernetes/blob/v1.37.0/pkg/scheduler/framework/runtime/framework.go),
and by default it checks taints before CPU. A tainted node that is also full
only reports the taint. Expect a new clause to appear after you fix the first.

## Insufficient cpu but usage is low

The scheduler adds up requests and ignores actual use. The
[Kubernetes docs](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/#how-pods-with-resource-requests-are-scheduled)
say it refuses a node when the capacity check fails, even if real CPU use is
very low.

CPU use on these three nodes was 2.95%, 2.89% and 0.502%. Requests were low as
well. We ran this while a pod with the same request was Pending:

```bash
kubectl describe nodes | grep -E '^Name:|^  Resource|^  cpu  '
```

```text
Name:               k8x-dev-control-plane
  Resource           Requests     Limits
  cpu                1060m (13%)  0 (0%)
Name:               k8x-dev-worker
  Resource           Requests      Limits
  cpu                1300m (16%)   900m (11%)
Name:               k8x-dev-worker2
  Resource           Requests    Limits
  cpu                210m (2%)   0 (0%)
```

No node has more than 16% of its 8 CPUs requested, so the cluster is not full.
The pod is asking for too much:

```bash
kubectl -n storefront get deploy report-builder -o jsonpath='{.spec.template.spec.containers[0].resources}'
```

```text
{"requests":{"cpu":"500","memory":"1Gi"}}
```

`500` means 500 cores. The author meant `500m`, which is half a core.

## Fix it by cause

### The request is too large

Set a request the node can hold:

```bash
kubectl -n storefront set resources deployment/report-builder --requests=cpu=500m,memory=1Gi
kubectl -n storefront rollout status deployment/report-builder --timeout=120s
kubectl -n storefront get pods -l app.kubernetes.io/name=report-builder -o wide
```

```text
deployment.apps/report-builder resource requirements updated
deployment "report-builder" successfully rolled out
NAME                              READY   STATUS    RESTARTS   AGE   IP            NODE             NOMINATED NODE   READINESS GATES
report-builder-74cd59546d-vv4gh   1/1     Running   0          0s    10.244.2.55   k8x-dev-worker   <none>           <none>
```

Make the same change in Git, or the next deploy brings the old value back.
Do not lower a request that matches what the application really uses. In that
case add a node or free some capacity.

### The node has a taint

Read the taint first. If the pod belongs on that node, add a
[toleration](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)
for that key to the pod template. If the taint is
`node.kubernetes.io/not-ready` or `node.kubernetes.io/unreachable`, the node
itself is broken, and a toleration would only place the pod on a dead node. See
[Kubelet stopped posting node status](./kubelet-stopped-posting-node-status.md).
We did not test adding a toleration.

### The claim is not bound

Changing CPU or taints will not help. Follow
[Pod has unbound immediate PersistentVolumeClaims](./unbound-immediate-persistentvolumeclaims.md).

## Catch it with OpenTelemetry

Two signals cover this failure, and both come from the Collector setup in
[Kubernetes cluster monitoring](../../instrument/component/k8s-cluster.md):

| Signal | Condition | What it catches |
| --- | --- | --- |
| `k8s.pod.phase` | `== 1` for 10 minutes | A pod that stays Pending, whatever the reason |
| Events from `k8sobjects` | `reason` is `FailedScheduling` | The clause text, which names the cause |

The lab Collector delivered the `FailedScheduling` events. We did not evaluate
the `k8s.pod.phase` condition on lab data. For alert setup, see
[Kubernetes scheduling: observing silent failures](/blog/kubernetes-scheduling-observing-silent-failures).

## In k8X

The pod drawer shows the state, the empty node field and the full scheduler
message, here repeated 16 times.

![k8X pod drawer for report-builder: state Pending, no node, and a FailedScheduling event reading 0/3 nodes are available, 1 Insufficient cpu, 2 nodes had untolerated taints](/img/guides/kubernetes/report-builder-failedscheduling.png)

[Step through this failure and its fix](https://base14.io/scout/k8x#report-builder).

## Answers to avoid

A common reply is to remove the control plane taint. That puts your workloads
next to the API server and etcd, and it does nothing when the taint that blocks
you is on another node. Deleting the pod does not help either: its replacement
has the same request and meets the same nodes.

## FAQ

### Why is my pod pending with Insufficient cpu when the nodes look idle?

The scheduler compares CPU requests with node capacity and does not look at
CPU use. An idle node can be fully requested, or your pod can ask for more than
any node has. Compare the pod's `requests` with `Allocated resources` on the
node.

### What does "Preemption is not helpful for scheduling" mean?

It means evicting lower-priority pods would not make the node usable for this
pod. Fix the clauses in the first half of the message instead.

## Tested and not tested

Tested on 16 December 2026 with Kubernetes v1.37.0 on a three-node kind
cluster: the event, the requests, the CPU fix and the recovered pod.

Not tested: the toleration fix, the `k8s.pod.phase` condition, and the clauses
marked above as coming from source. The wording table was read from the source
tags of each release.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [Pod has unbound immediate
  PersistentVolumeClaims](./unbound-immediate-persistentvolumeclaims.md)
- [Deployment exceeded its progress
  deadline](./deployment-exceeded-progress-deadline.md)
