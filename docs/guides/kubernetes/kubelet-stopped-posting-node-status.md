---
title: "Kubelet stopped posting node status: how to fix"
sidebar_label: Kubelet stopped posting status
sidebar_position: 5
description: >-
  The control plane lost contact with the node, so Ready is Unknown, not False.
  Restart the kubelet, find why it stopped, and alert on both states.
keywords:
  - kubelet stopped posting node status
  - NodeStatusUnknown
  - node ready unknown
  - kubernetes node notready
  - k8s.node.condition_ready
  - node.kubernetes.io/unreachable
---

# Kubelet stopped posting node status: how to fix

The control plane has stopped hearing from the kubelet on that node, so it marks
the node `NotReady` and sets its `Ready` condition to `Unknown`. The kubelet has
stopped, the machine is down, or the network between them is broken. Log in to
the node and run `systemctl is-active kubelet`. If it says `inactive`, start it.

## Unknown or False

`kubectl get nodes` prints `NotReady` in both cases. The condition tells you
which one you have, and they need different fixes:

| | `Ready` is `Unknown` | `Ready` is `False` |
| --- | --- | --- |
| Meaning | The control plane hears nothing from the kubelet | The kubelet is running and reports a problem |
| Reason | `NodeStatusUnknown` | `KubeletNotReady` |
| Message | `Kubelet stopped posting node status.` | Names the problem. Ours said `container runtime is down` |
| Taint | `node.kubernetes.io/unreachable` | `node.kubernetes.io/not-ready` |
| `k8s.node.condition_ready` | `-1` | `0` |
| Start with | The kubelet, the machine, the network | The message |

We produced the first by stopping the kubelet and the second by stopping
containerd.

## Confirm it

```bash
kubectl get nodes
kubectl describe node k8x-dev-worker2
```

```text
NAME                    STATUS     ROLES           AGE   VERSION
k8x-dev-control-plane   Ready      control-plane   47m   v1.37.0
k8x-dev-worker          Ready      <none>          46m   v1.37.0
k8x-dev-worker2         NotReady   <none>          46m   v1.37.0
```

```text
Conditions:
  Type             Status    LastHeartbeatTime                 LastTransitionTime                Reason              Message
  ----             ------    -----------------                 ------------------                ------              -------
  MemoryPressure   Unknown   Wed, 16 Dec 2026 13:24:50 +0530   Wed, 16 Dec 2026 13:30:40 +0530   NodeStatusUnknown   Kubelet stopped posting node status.
  DiskPressure     Unknown   Wed, 16 Dec 2026 13:24:50 +0530   Wed, 16 Dec 2026 13:30:40 +0530   NodeStatusUnknown   Kubelet stopped posting node status.
  PIDPressure      Unknown   Wed, 16 Dec 2026 13:24:50 +0530   Wed, 16 Dec 2026 13:30:40 +0530   NodeStatusUnknown   Kubelet stopped posting node status.
  Ready            Unknown   Wed, 16 Dec 2026 13:24:50 +0530   Wed, 16 Dec 2026 13:30:40 +0530   NodeStatusUnknown   Kubelet stopped posting node status.
```

Every condition is `Unknown`, so `MemoryPressure` and `DiskPressure` tell you
nothing here. They are not the cause.

Do not use `LastHeartbeatTime` to work out when the kubelet stopped. We stopped
it at 13:29:54, five minutes after the time shown. The kubelet [updates this
status every 5
minutes](https://kubernetes.io/docs/reference/node/node-status/#heartbeats) when
nothing changes, and renews a separate Lease object every 10 seconds.

The change to `Unknown` came 46 seconds after the stop in this run and 51 seconds
after it in an earlier one. The controller manager waits for
`--node-monitor-grace-period`, which [defaults to 50
seconds](https://kubernetes.io/docs/reference/command-line-tools-reference/kube-controller-manager/),
counted from the last Lease renewal it saw. That renewal can be up to 10 seconds
older than the stop, so the change can come a little sooner than 50 seconds.

## Fix it

Log in to the node. Check the kubelet, then start it:

```bash
systemctl is-active kubelet
systemctl start kubelet
systemctl is-active kubelet
```

```text
inactive
active
```

The first check printed `inactive` and the second `active`. The node was `Ready`
again when we looked 16 seconds after the start:

```text
NAME                    STATUS   ROLES           AGE   VERSION
k8x-dev-control-plane   Ready    control-plane   47m   v1.37.0
k8x-dev-worker          Ready    <none>          47m   v1.37.0
k8x-dev-worker2         Ready    <none>          47m   v1.37.0
```

### Find out why it stopped

Starting the kubelet does not explain the failure. Read its log for the minutes
before the stop. We ran the command with `-n 3`; use a larger number to go
further back:

```bash
journalctl -u kubelet --no-pager -n 3
```

Our cause was known, because we stopped the kubelet ourselves. The other rows are
common causes that we did not test. For the machine and network ones, see the
Kubernetes list of [cluster failure
causes](https://kubernetes.io/docs/tasks/debug/debug-cluster/#cluster-failure-modes).

| What you find on the node | Likely cause | Next step |
| --- | --- | --- |
| `inactive` | Someone or something stopped the service | Start it, then read the log from before the stop |
| It starts and stops again | The kubelet cannot run: bad configuration, full disk, swap settings | Read the last lines of the log after each start |
| `active`, but the node stays `Unknown` | The kubelet cannot reach or log in to the API server: network, firewall, expired client certificate | Look for connection or certificate errors in the log |
| You cannot log in | The machine is off, frozen or cut off from the network | Use your cloud or hypervisor console |

### If Ready is False

Do not start with a kubelet restart. The kubelet is running, and its message
names what to fix. Our node showed this with containerd stopped:

```text
  Ready            False   Wed, 16 Dec 2026 13:14:51 +0530   Wed, 16 Dec 2026 13:14:51 +0530   KubeletNotReady              container runtime is down
```

We started the runtime and then restarted the kubelet as well. We did not test
whether the node recovers without that restart:

```bash
systemctl start containerd
systemctl restart kubelet
```

The node was `Ready` at the next check, about 30 seconds later.

## What happens to the pods

The node gets an `unreachable` taint. By default, pods [stay bound to it for 5
minutes](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/#taint-based-evictions)
and are then marked for eviction. DaemonSet pods are not evicted for this taint.

A stopped kubelet does not stop the containers on the node. They can keep
running and serving traffic while the control plane reports the node as lost.

## Catch it with OpenTelemetry

The Collector's `k8s_cluster` receiver reports `k8s.node.condition_ready` by
default: 1 for `True`, 0 for `False` and -1 for `Unknown` ([receiver
README](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/receiver/k8sclusterreceiver/README.md#node_conditions_to_report)).

| Metric | Threshold | What it catches |
| --- | --- | --- |
| `k8s.node.condition_ready` | `< 1` for one interval | Both `False` and `Unknown` |

Many rules use `== 0`. That misses a stopped kubelet. We evaluated both
conditions on the same node after each kind of failure. Times are UTC, newest
first, with some healthy rows removed:

```text
    ┌─t────────┬─Value─┬─lt_1─┬─eq_0─┐
 2. │ 08:02:06 │     1 │    0 │    0 │
 3. │ 08:01:06 │    -1 │    1 │    0 │
 4. │ 08:00:06 │     1 │    0 │    0 │
10. │ 07:47:46 │     1 │    0 │    0 │
11. │ 07:46:46 │     0 │    1 │    1 │
12. │ 07:45:46 │     0 │    1 │    1 │
13. │ 07:44:47 │     1 │    0 │    0 │
    └──────────┴───────┴──────┴──────┘
```

`lt_1` is the result of `< 1` and `eq_0` the result of `== 0`. With the kubelet
stopped the value is -1, so only `< 1` is true.

Also alert when the metric is missing. One Collector replica reports for the
whole cluster, and it may be running on the node that fails. Setup and access
rules are in [Kubernetes cluster
monitoring](../../instrument/component/k8s-cluster.md).

## In k8X

Issues lists the node and, below it, the DaemonSet that lost a pod because of
it. Fix the node first.

![k8X Issues table with two critical rows: node k8x-dev-worker2 is NotReady because its Ready condition is not True, and DaemonSet infra/log-collector has 2 of 3 nodes ready](/img/guides/kubernetes/node-notready-issues.png)

In the Nodes list, the same node showed 0% CPU and 0% memory. That means no data
was arriving; it does not mean the node was idle. You can
[step through this failure in k8X](https://base14.io/scout/k8x#node).

## Answers to avoid

- Force-deleting the stuck pods. The API server removes the pod without hearing
  from the kubelet, and the container may still be running. For a StatefulSet,
  two pods with the same identity [can lead to data
  loss](https://kubernetes.io/docs/tasks/run-application/force-delete-stateful-set-pod/).
  Make sure the machine is off first.
- Restarting the kubelet from a cron job. The node looks healthy between
  failures and the cause stays hidden.

## FAQ

### Why does my node say "Kubelet stopped posting node status"?

The control plane has not heard from the node's kubelet for about 50 seconds.
The usual reasons are a stopped kubelet, a machine that is down, or a broken
network path to the API server.

### How do I debug a Kubernetes node in the Not Ready state?

Run `kubectl describe node <node>` and read the `Ready` condition first.
`Unknown` means the kubelet is silent, so log in to the machine. `False` means
the kubelet is working and its message names the problem.

## Tested and not tested

Tested on 16 December 2026 on a kind cluster with Kubernetes 1.37.0 and
Collector contrib 0.130.1: a stopped kubelet (twice), a stopped container
runtime, both recoveries, and both alert conditions.

Not tested: a machine that is powered off, a network failure, an expired
certificate, and pod eviction after 5 minutes.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [Kubernetes pod restart alerts](./pod-restart-alerts-opentelemetry.md)
- [Kubernetes control plane
  monitoring](./control-plane-monitoring-opentelemetry.md)
