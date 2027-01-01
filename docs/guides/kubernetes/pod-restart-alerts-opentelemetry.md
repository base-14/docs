---
title: Kubernetes pod restart alerts with OpenTelemetry
sidebar_label: Pod restart alerts
sidebar_position: 3
description: >-
  Alert on pod restarts with the OpenTelemetry Collector: receiver config, a
  rule that avoids false alarms, and a CrashLoopBackOff traced to its cause.
keywords:
  - k8s pod restarts alert
  - pod restart alert opentelemetry
  - kubernetes pod restart alert
  - crashloopbackoff alert
  - k8s.container.restarts
  - last_terminated_reason
---

# Kubernetes pod restart alerts with OpenTelemetry

Alert when `k8s.container.restarts` has increased in the last 15 minutes, for
each pod and container. The Collector's `k8s_cluster` receiver emits that metric
by default. Turn on one more attribute, the last termination reason, so the
alert tells you whether the container ran out of memory or exited with an error.

## Turn on the termination reason

The restart count is on by default. The reasons are not:

| Field | What it is | Default |
| --- | --- | --- |
| `k8s.container.restarts` | Metric: restarts per container | On |
| `k8s.container.status.last_terminated_reason` | Resource attribute: how the container last ended, such as `OOMKilled` or `Error` | Off |
| `k8s.container.status.reason` | Metric: the current reason, such as `CrashLoopBackOff` or `ImagePullBackOff`. Present from contrib 0.136.0 and marked experimental | Off |
| `k8s.pod.status_reason` | Metric: node-level reasons such as `Evicted`. It does not cover crash loops | Off |

The defaults come from the [receiver's
reference](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/receiver/k8sclusterreceiver/documentation.md).
This is the part of our lab config that the alert needs:

```yaml title="config/otel-collector.yaml"
receivers:
  k8s_cluster:
    auth_type: serviceAccount
    collection_interval: 60s
    resource_attributes:
      k8s.container.status.last_terminated_reason:
        enabled: true
```

Run this receiver in a single Collector replica, because a second one counts
every object twice. The ClusterRole, exporter and pipeline are in
[Kubernetes cluster monitoring](../../instrument/component/k8s-cluster.md).

## Write the alert rule

| Use | Metric | Threshold |
| --- | --- | --- |
| Notify | `k8s.container.restarts` | `increase(...[15m]) > 0`, per pod and container |
| Page someone | `k8s.container.restarts` | `increase(...[30m]) > 2`, per pod and container |

The first rule catches every restart, including one that fixed itself. The
second ignores a single restart and needs a loop. Put
`k8s.container.status.last_terminated_reason` in the alert message so the person
who reads it knows where to start.

Why 15 minutes: the kubelet waits longer after each crash, up to [5
minutes](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#restart-policy).
A shorter window can fall between two restarts and clear an alert while the
container is still crashing.

Two details cause false alarms or missed ones:

- **Do not alert on a fixed total.** A rule such as `restarts > 5` stays true
  for as long as the pod exists, even weeks after the problem ended. The
  receiver's reference also says the value can reset to 0 at any time, so read
  the paging threshold as "more than a couple of restarts", not an exact count.
- **Do not split the increase by reason.** The reason is a resource attribute,
  so the series changes identity when it goes from empty to `Error`. Calculate
  the increase per pod and container, then show the reason beside it.

### Result on lab data

We broke two Deployments on a test cluster and fixed both at 07:34 UTC. These
are the 5-minute maximums of `k8s.container.restarts`, with the termination
reason:

| Bucket start (UTC) | `cart-worker` | `checkout` |
| --- | --- | --- |
| 07:20 | 5, `OOMKilled` | 5, `Error` |
| 07:25 | 6, `OOMKilled` | 6, `Error` |
| 07:30, old pods | 7, `OOMKilled` | 7, `Error` |
| 07:30, new pods | 0, no reason | 0, no reason |
| 07:35 to 07:45 | 0, no reason | 0, no reason |

When we fixed them, the old pods were 14 minutes old and had each restarted 7
times, so both conditions are true for both workloads. The new pods stay at 0,
so both conditions are false for them. We worked this out from the captured
counts; the lab did not run `increase()` or an alert engine.

## Worked example

`checkout` is the Deployment with the reason `Error`. All six pods were
restarting:

```bash
kubectl -n payments get pods -l app.kubernetes.io/name=checkout
```

```text
NAME                       READY   STATUS             RESTARTS        AGE
checkout-8bdf5cc48-7b24l   0/1     CrashLoopBackOff   7 (3m9s ago)    14m
checkout-8bdf5cc48-7w2kr   0/1     CrashLoopBackOff   7 (3m30s ago)   14m
checkout-8bdf5cc48-gd8dg   0/1     CrashLoopBackOff   7 (3m33s ago)   14m
checkout-8bdf5cc48-nc4v4   0/1     CrashLoopBackOff   7 (3m27s ago)   14m
checkout-8bdf5cc48-tzmtr   0/1     CrashLoopBackOff   7 (3m9s ago)    14m
checkout-8bdf5cc48-vnjmc   0/1     CrashLoopBackOff   7 (3m3s ago)    14m
```

`Error` covers every non-zero exit that is not an out-of-memory kill, so check
the exit code in `Last State`. Here it was 1: the process stopped itself, and its
own log is the next place to look. With 137 the container was killed, which is a
[different problem](./exit-code-137.md). Add `--previous` to read the container
that crashed:

```bash
kubectl -n payments logs <pod> --previous
```

```text
checkout: starting, ledger=ledger:8080
wget: bad address 'ledger:8080'
checkout: cannot reach ledger at ledger:8080, exiting
```

`bad address` is a failed DNS lookup. The app asks for a host called `ledger`.
Compare that with the Services in the namespace:

```bash
kubectl -n payments get svc
```

```text
NAME         TYPE        CLUSTER-IP    EXTERNAL-IP   PORT(S)    AGE
ledger-api   ClusterIP   10.96.85.62   <none>        8080/TCP   14m
```

The Service is called `ledger-api`. Check what the Deployment passes in:

```bash
kubectl -n payments get deploy checkout \
  -o jsonpath='{.spec.template.spec.containers[0].env}'
```

```text
[{"name":"LEDGER_HOST","value":"ledger"}]
```

Point it at the right name and wait for the rollout:

```bash
kubectl -n payments set env deployment/checkout LEDGER_HOST=ledger-api
kubectl -n payments rollout status deployment/checkout --timeout=120s
```

```text
deployment.apps/checkout env updated
deployment "checkout" successfully rolled out
```

The new pods run without restarts:

```text
NAME                        READY   STATUS    RESTARTS        AGE
checkout-584bb959d9-9x6l8   1/1     Running   0               1s
checkout-584bb959d9-m4jgk   1/1     Running   0               1s
checkout-584bb959d9-qvgd2   1/1     Running   0               2s
checkout-584bb959d9-sjjpx   1/1     Running   0               2s
checkout-584bb959d9-v4sbr   1/1     Running   0               2s
checkout-584bb959d9-x5t5j   1/1     Running   0               1s
```

Make the same change in your manifest or Helm values, or the next deploy brings
the old name back.

The other Deployment, `cart-worker`, had the reason `OOMKilled`. More retries or
new configuration would not help it; it needed a higher memory limit. See
[exit code 137](./exit-code-137.md) for that case.

## Answers to avoid

- Deleting the pod to clear the alert. The replacement starts at 0 restarts, and
  the crashed container's log goes away with the old pod. Read `logs --previous`
  first.
- Alerting on the `BackOff` event alone. It says `Back-off restarting failed
  container` for an out-of-memory kill and for a wrong hostname, so it cannot
  tell you which one you have.

## FAQ

### My pods keep crashing but I can't find any log. Where is it?

The log is in the previous container, so run `kubectl logs <pod> --previous`.
Without that flag you read the container that just started, which may not have
written anything yet. If the previous log ends without an error, check the last
termination reason. Our out-of-memory container logged only
`cart-worker: loading basket cache` before the kernel killed it.

### How do I send a Kubernetes pod restart alert without Prometheus?

Use the OpenTelemetry Collector's `k8s_cluster` receiver. It reads restart
counts from the Kubernetes API and sends them over OTLP to your backend, where
the alert rule runs. You do not need a Prometheus server or kube-state-metrics
for this metric.

## Tested and not tested

Tested on 16 December 2026 with Kubernetes 1.37.0 and Collector contrib 0.130.1:
the receiver config, the restart counts and reasons, and the `checkout` fix.

Not tested: `k8s.container.status.reason`, which our Collector version does not
have, and the rules running in an alert engine.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [Exit code 137 in Kubernetes](./exit-code-137.md)
- [Deployment exceeded its progress
  deadline](./deployment-exceeded-progress-deadline.md)
- [Creating alerts](../creating-alerts-with-logx.md)
