---
title: "Exit code 137 in Kubernetes: OOMKilled or not?"
sidebar_label: Exit code 137
sidebar_position: 4
description: >-
  Exit code 137 means SIGKILL, not always out of memory. Tell an OOM kill from a
  failed liveness probe or an expired grace period, with real kubectl output.
keywords:
  - exit code 137
  - exit code 137 kubernetes
  - exit code 137 not oomkilled
  - reason error exit code 137
  - oomkilled
  - failed liveness probe will be restarted
  - terminationgraceperiodseconds
---

# Exit code 137 in Kubernetes: OOMKilled or not?

Exit code 137 is 128 + 9: something killed the process with signal 9, SIGKILL.
Read the `Reason` above it in `kubectl describe pod`. `OOMKilled` means the
container ran out of memory. `Error` means something else sent the signal,
usually the kubelet after a failed liveness probe or an expired grace period.

## Decode it

| Reason with exit code 137 | What else you see | Cause |
| --- | --- | --- |
| `OOMKilled` | The last log line stops mid-work with no error | The container passed its memory limit |
| `Error` | Event `Killing`: `failed liveness probe, will be restarted` | The probe failed and the process ignored SIGTERM |
| `Error` | The pod was being deleted or replaced | The process was still running when the grace period ended |

Neither `Error` case mentions memory, and raising the limit will not fix either
of them.

## Confirm it

### OOMKilled

`cart-worker` is in a crash loop:

```bash
kubectl -n payments get pods -l app.kubernetes.io/name=cart-worker
```

```text
NAME                           READY   STATUS             RESTARTS       AGE
cart-worker-6b68cb8f77-g785p   0/1     CrashLoopBackOff   7 (114s ago)   14m
cart-worker-6b68cb8f77-r7bsz   0/1     CrashLoopBackOff   7 (106s ago)   14m
```

The previous log has one line and no error, because the kernel gives the
process no chance to write one:

```bash
kubectl -n payments logs cart-worker-6b68cb8f77-r7bsz --previous
```

```text
cart-worker: loading basket cache
```

`kubectl describe pod` has the reason. This output is from a second copy of the
same Deployment:

```text
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
    Restart Count:  4
    Limits:
      cpu:     100m
      memory:  64Mi
```

### Failed liveness probe

This container ignores SIGTERM and has nothing listening on the probe port:

```bash
kubectl -n labx describe pod liveness-kill
```

```text
    Last State:     Terminated
      Reason:       Error
      Exit Code:    137
      Started:      Wed, 16 Dec 2026 13:11:49 +0530
      Finished:     Wed, 16 Dec 2026 13:12:03 +0530
    Ready:          True
    Restart Count:  3
Events:
  Type     Reason     Age                From               Message
  ----     ------     ----               ----               -------
  Normal   Killing    15s (x3 over 45s)  kubelet            spec.containers{app}: Container app failed liveness probe, will be restarted
  Warning  Unhealthy  5s (x7 over 50s)   kubelet            spec.containers{app}: Liveness probe failed: Get "http://10.244.2.64:8080/healthz": dial tcp 10.244.2.64:8080: connect: connection refused
```

The `Killing` event is of type `Normal`, so a filter on `Warning` events hides
it.

### Expired grace period

This pod also ignores SIGTERM and has `terminationGracePeriodSeconds: 5`. It was
deleted at 13:12:13 and killed at 13:12:18 (07:42:18 UTC):

```bash
kubectl -n labx delete pod ignores-sigterm --wait=false
kubectl -n labx get pod ignores-sigterm -o jsonpath='{.status.phase} {.status.containerStatuses[0].state.terminated}'
```

```text
pod "ignores-sigterm" deleted from labx namespace
```

```text
Failed {"containerID":"containerd://a1eda678415cc89fa896d1cb46a8ae113963dccc3add9d415048fad9df70e744","exitCode":137,"finishedAt":"2026-12-16T07:42:18Z","reason":"Error","startedAt":"2026-12-16T07:41:18Z"}
```

A finalizer held this pod in place so its status could be read. A deleted pod
normally disappears, and the exit code goes with it. We did not record its
events.

## Fix it by cause

### The memory limit is too low

`cart-worker` holds a 90 MiB buffer under a 64Mi limit, so it dies at every
start. Raise the limit above what it needs:

```bash
kubectl -n payments set resources deployment/cart-worker --requests=memory=128Mi --limits=memory=160Mi
kubectl -n payments rollout status deployment/cart-worker --timeout=120s
```

```text
deployment.apps/cart-worker resource requirements updated
```

```text
deployment "cart-worker" successfully rolled out
```

Six minutes later both new pods had 0 restarts and used 91 MiB each. Make the
same change in your manifest.

Do not stop at a higher limit if memory grows for as long as the process runs.
That is a leak, and a bigger limit only makes the crash come later.

### The liveness probe fails

Find out why the probe fails. Here the port refused connections. If the
application is slow to start, add a
[startup probe](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
so the liveness probe waits for it. We did not test a fix for this case.

### The grace period runs out

Kubernetes
[sends SIGTERM, waits for the grace period, then sends SIGKILL](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination).
Make the process exit on SIGTERM. If it does and needs longer to finish its
work, raise `terminationGracePeriodSeconds`. We did not test a fix for this
case.

## Two memory kills this table does not cover

Both of these come from the Kubernetes docs, and we did not test them.

- The node runs out of memory. The kernel
  [picks a process to kill](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/#node-out-of-memory-behavior),
  and it can pick a container that is under its own limit.
- A child process is killed and the main process lives on. On cgroup v2 the
  kernel kills the whole container as a group by default. With cgroup v1, or
  with
  [`singleProcessOOMKill: true`](https://kubernetes.io/docs/reference/config-api/kubelet-config.v1beta1/)
  in the kubelet config, it kills processes one at a time. The container may
  then keep running, or exit later with a different reason.

## Catch it with OpenTelemetry

The `k8s_cluster` receiver counts restarts and can attach the last termination
reason once you turn that attribute on. The config and the alert rule are in
[Pod restart alerts](./pod-restart-alerts-opentelemetry.md). These are the
highest values in each five-minute bucket for `cart-worker`:

| Time (UTC) | Reason | Restarts |
| --- | --- | --- |
| 07:15 | `OOMKilled` | 3 |
| 07:20 | `OOMKilled` | 5 |
| 07:25 | `OOMKilled` | 6 |
| 07:30 | `OOMKilled` | 7 |
| 07:35, new pods | empty | 0 |
| 07:40, new pods | empty | 0 |

The count climbs during the failure and stays at 0 after the fix.

The attribute holds the reason and not the exit code. A liveness kill and an
application that exits with code 1 both read `Error`. Collect events as well, and
look for a `Killing` event that says `failed liveness probe`.

## In k8X

The pod drawer shows the last reason beside the restart count. This is
`cart-worker-6b68cb8f77-r7bsz` before the fix.

![Part of the k8X pod drawer for cart-worker: 6 restarts in this window, 7 since the pod started, last reason OOMKilled, container not ready](/img/guides/kubernetes/cart-worker-oomkilled.png)

[Step through this failure and its fix](https://base14.io/scout/k8x#cart-worker).

## Answers to avoid

Many guides treat 137 and out of memory as the same thing and tell you to raise
the memory limit. Check the reason first. Removing the liveness probe is the
other common reply. It stops the restarts and leaves a hung process running.

## FAQ

### Why is my container OOMKilled when the node has plenty of memory?

The limit applies to the container, not the node. Once the container passes its
own `limits.memory`, the kernel can kill it however much memory the node has
free. `cart-worker` was killed at 64Mi.

### Why do I see exit code 137 with reason Error instead of OOMKilled?

Something other than the memory limit sent SIGKILL. In our tests a failed
liveness probe and an expired grace period both gave `Error` with 137. Look for
a `Killing` event that says `failed liveness probe`, then check whether the pod
was being deleted.

## Tested and not tested

Tested on 16 December 2026 with Kubernetes v1.37.0 on a three-node kind
cluster: all three rows of the first table, the memory fix, and the restart
counts by reason.

Not tested: fixes for the probe and grace period cases, node memory exhaustion,
and a killed child process.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [Pod restart alerts](./pod-restart-alerts-opentelemetry.md)
- [Deployment exceeded its progress
  deadline](./deployment-exceeded-progress-deadline.md)
