---
title: "Helm upgrade failed: context deadline exceeded"
sidebar_label: "Helm: context deadline exceeded"
sidebar_position: 8
description: >-
  Helm stopped waiting because a resource never became ready. Find the pod behind
  the timeout, fix it, and recover the release. Real output from Helm 4.2.4.
keywords:
  - helm upgrade context deadline exceeded
  - timed out waiting for the condition
  - helm upgrade failed
  - helm wait timeout
  - helm resource not ready InProgress
  - helm 4
---

# Helm upgrade failed: context deadline exceeded

Helm waited for your resources to become ready and `--timeout` ran out first.
The timeout is rarely the problem. Most often a new pod cannot start, and Helm
does not say why. Run `kubectl get pods` in the release's namespace, find the
pod that is not ready, and read its events.

## Read the message

```bash
helm -n web-lab upgrade web ./web -f ok.yaml --set image.tag=9.9.9-missing --wait --timeout 25s
```

```text
Error: UPGRADE FAILED: resource Deployment/web-lab/web not ready. status: InProgress, message: Pending termination: 1
context deadline exceeded
```

| Text | Meaning |
| --- | --- |
| `resource Deployment/web-lab/web not ready` | The resource to look at: kind, namespace, name |
| `status: InProgress` | Its rollout had not finished |
| `message: Pending termination: 1` | One old pod had not been replaced yet. This is a symptom |
| `message: Available: 0/1` | No replica became available. We saw this one on a first install |
| `context deadline exceeded` | `--timeout` ran out |
| `timed out waiting for the condition` | The same kind of timeout, worded by Helm 3.11 and earlier and by `kubectl rollout status` |

The message in our run points at the old pod. The real cause was a wrong image
tag on the new one, and Helm's output never mentions the image.

Helm 3.12 and later also print `context deadline exceeded`, but without the line
that names the resource. The steps below are the same.

## Find the pod behind it

Use the namespace from the message:

```bash
kubectl -n web-lab get pods
```

```text
NAME                   READY   STATUS             RESTARTS   AGE
web-86f5fdb8c5-ld28g   1/1     Running            0          26s
web-ddf8cc6cc-g86bk    0/1     ImagePullBackOff   0          25s
```

The old pod still serves traffic. The new one cannot pull its image. The warning
events say why:

```bash
kubectl -n web-lab get events --field-selector type=Warning --sort-by=.lastTimestamp
```

```text
LAST SEEN   TYPE      REASON   OBJECT                    MESSAGE
24s         Warning   Failed   pod/web-ddf8cc6cc-g86bk   Error: ImagePullBackOff
10s         Warning   Failed   pod/web-ddf8cc6cc-g86bk   Failed to pull image "registry.k8s.io/pause:9.9.9-missing": rpc error: code = NotFound desc = failed to pull and unpack image "registry.k8s.io/pause:9.9.9-missing": failed to resolve reference "registry.k8s.io/pause:9.9.9-missing": registry.k8s.io/pause:9.9.9-missing: not found
```

Do this soon after the failure. The API server [keeps events for one
hour](https://kubernetes.io/docs/reference/command-line-tools-reference/kube-apiserver/)
by default.

## Fix by cause

| Pod status | Event or clue | Go to |
| --- | --- | --- |
| `ImagePullBackOff` or `ErrImagePull` | `Failed to pull image` | Correct the tag or the registry credentials, then [recover the release](#recover-the-release) |
| `Pending` | `FailedScheduling`, `nodes are available` | [0/3 nodes are available](./nodes-are-available-failedscheduling.md) |
| `Pending` | `pod has unbound immediate PersistentVolumeClaims` | [Unbound PersistentVolumeClaims](./unbound-immediate-persistentvolumeclaims.md) |
| `Running` but `0/1`, or restarting | Probe failures, or an error in the pod log | [Deployment exceeded its progress deadline](./deployment-exceeded-progress-deadline.md) |
| All pods ready, only slow | No warning events | [Raise the timeout](#when-a-longer-timeout-is-right) |

## Recover the release

A timed-out upgrade is recorded as `failed`:

```bash
helm -n web-lab history web
```

```text
REVISION  UPDATED                   STATUS    CHART      APP VERSION  DESCRIPTION
1         Wed Dec 16 13:28:59 2026  deployed  web-0.1.0  1.16.0       Install complete
2         Wed Dec 16 13:29:00 2026  failed    web-0.1.0  1.16.0       Upgrade "web" failed: resource Deployment/web-lab/web not ready. status: InProgress, message: Pending termination...
```

A `failed` release does not block the next upgrade. You have two ways forward.

### Fix the values and upgrade again

We tested this on a first install that had timed out:

```bash
helm -n web-lab install api ./web -f ok.yaml --set image.tag=9.9.9-missing --wait --timeout 15s
helm -n web-lab upgrade api ./web -f ok.yaml
```

```text
Error: INSTALLATION FAILED: resource Deployment/web-lab/api-web not ready. status: InProgress, message: Available: 0/1
context deadline exceeded
Release "api" has been upgraded. Happy Helming!
```

### Roll back first

Use this when the fix will take time, or when the new pods replaced some of the
old ones. Choose the last revision marked `deployed`. A rollback restores
Kubernetes objects only; it does not undo a database migration run by a hook.

```bash
helm -n web-lab rollback web 1 --wait --timeout 60s
```

```text
Rollback was a success! Happy Helming!
```

We ran this rollback after a second upgrade of the same release had been killed,
so its history had one more revision than the one above.

If your CI system killed Helm before it could record the failure, the status is
`pending-upgrade`, and the next run stops with `another operation
(install/upgrade/rollback) is in progress`. See [Helm: another operation is in
progress](./helm-another-operation-in-progress.md).

## When a longer timeout is right

Raise `--timeout` only if the pods do become ready, just later than Helm waited.
A large image, a slow start or a StatefulSet that starts pods one by one can
need more than the [default of 5
minutes](https://helm.sh/docs/helm/helm_upgrade/). If a pod is in
`ImagePullBackOff`, `Pending` or `CrashLoopBackOff`, a longer timeout only
delays the same error.

## What changed in Helm 4

| | Helm 3 | Helm 4 |
| --- | --- | --- |
| Timeout text | 3.11 and earlier: `timed out waiting for the condition`. 3.12 and later: `context deadline exceeded`, with no resource named | Names the resource, then `context deadline exceeded` |
| `--wait` | On or off | Takes a strategy: `watcher`, `hookOnly` or `legacy`. `--wait` alone means `watcher` |
| Roll back on failure | `--atomic` | `--rollback-on-failure` |

The Helm 4 timeout text is from our test. We read the Helm 3 texts from the
source of [3.11](https://github.com/helm/helm/blob/v3.11.0/pkg/kube/wait.go) and
[3.12](https://github.com/helm/helm/blob/v3.12.0/pkg/kube/wait.go), and the flags
from the [Helm 3](https://helm.sh/docs/v3/helm/helm_upgrade/) and [Helm
4](https://helm.sh/docs/helm/helm_upgrade/) references. We did not run Helm 3.

`kubectl` still uses the older wording. This is a different Deployment with the
same kind of fault:

```text
$ kubectl -n storefront rollout status deploy/frontend --timeout=5s
Waiting for deployment "frontend" rollout to finish: 2 out of 4 new replicas have been updated...
error: timed out waiting for the condition
```

## Catch it with OpenTelemetry

Helm reports the timeout only to whoever ran the command. The Collector's
`k8s_cluster` receiver does not read release status, and k8X shows the pods, not
the release. Watch the workload instead, as described in [Kubernetes cluster
monitoring](../../instrument/component/k8s-cluster.md#key-alerts-to-configure):

| Metric | Threshold | What it catches |
| --- | --- | --- |
| `k8s.deployment.available` | `< k8s.deployment.desired` for 10 minutes | An upgrade that took working replicas away |
| `k8s.pod.phase` | `== 1` for 10 minutes | A new pod stuck in `Pending` |

The first rule would miss our example, because the old pod stayed available. The
second covers a pod that cannot pull its image, since its phase is `Pending`. We
did not evaluate these rules on the Helm releases.

## Answers to avoid

- Removing `--wait` to make the error go away. By default Helm 4 then waits only
  for hooks, so the command can succeed while the pods fail.
- Adding `--rollback-on-failure` before you know the cause. The rollback removes
  the failing pods, and their logs go with them. Read the events and logs first,
  then turn it on.
- Uninstalling the release. That deletes everything it created, and neither of
  our recoveries needed it.

## Tested and not tested

Tested on 16 December 2026 with Helm 4.2.4 and Kubernetes 1.37.0: an upgrade and
a first install that timed out on a missing image tag, and both recoveries. The
tabs in Helm's tables are shown as spaces here.

Not tested: Helm 3, `--rollback-on-failure`, hooks, and the other causes in the
table.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [0/3 nodes are available](./nodes-are-available-failedscheduling.md)
- [Pod has unbound immediate
  PersistentVolumeClaims](./unbound-immediate-persistentvolumeclaims.md)
- [Deployment exceeded its progress
  deadline](./deployment-exceeded-progress-deadline.md)
