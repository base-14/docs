---
title: "Deployment exceeded its progress deadline: the fix"
sidebar_label: Exceeded its progress deadline
sidebar_position: 6
description: >-
  ProgressDeadlineExceeded means the new ReplicaSet never became ready. Find the
  failing pod, roll back, and alert on a stuck rollout. Tested on 1.37.
keywords:
  - exceeded its progress deadline
  - progressdeadlineexceeded
  - deployment exceeded its progress deadline
  - kubectl rollout status error
  - progressdeadlineseconds
  - has timed out progressing
  - stuck rollout
---

# Deployment exceeded its progress deadline: the fix

The new version's pods did not become ready in time, so Kubernetes marked the
rollout as failed. It does not roll back for you. The cause is in the new pods,
most often an image that cannot be pulled, a pod that cannot be scheduled or a
container that keeps crashing. Run `kubectl get rs` to find the new ReplicaSet,
then describe one of its pods.

## Decode the message

| Where you see it | Text | Meaning |
| --- | --- | --- |
| `kubectl rollout status` | `error: deployment "web" exceeded its progress deadline` | The Deployment passed its own deadline |
| `kubectl describe deployment` | `Progressing    False   ProgressDeadlineExceeded` | The same fact, stored as a condition |
| Condition message | `ReplicaSet "frontend-64859cc45d" has timed out progressing.` | Names the ReplicaSet to look at |
| `kubectl rollout status --timeout` | `error: timed out waiting for the condition` | Only kubectl gave up. The deadline may not have passed yet |

The deadline is `progressDeadlineSeconds`, and it
[defaults to 600 seconds](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#progress-deadline-seconds).

## Confirm it

A Deployment named `web` with a 30 second deadline and an image tag that does
not exist gives the error:

```bash
kubectl -n labx rollout status deployment/web --timeout=20s
kubectl -n labx describe deployment web
```

```text
error: deployment "web" exceeded its progress deadline
```

```text
Conditions:
  Type           Status  Reason
  ----           ------  ------
  Available      False   MinimumReplicasUnavailable
  Progressing    False   ProgressDeadlineExceeded
OldReplicaSets:  <none>
```

No event records the deadline. The Deployment's only event was the scale-up:

```bash
kubectl -n labx get events --field-selector involvedObject.kind=Deployment
```

```text
LAST SEEN   TYPE     REASON              OBJECT           MESSAGE
70s         Normal   ScalingReplicaSet   deployment/web   Scaled up replica set web-85cc54b764 from 0 to 1
```

## The Deployment can read 4/4 while the release is stuck

`web` had no older version to fall back on. `frontend` did, and that failure is
easier to miss. With four replicas, `maxUnavailable: 0` and `maxSurge: 2`, the
old pods keep serving while the new ones fail:

```bash
kubectl -n storefront get rs
```

```text
NAME                        DESIRED   CURRENT   READY   AGE
frontend-64859cc45d         2         2         0       117s
frontend-75bb4c89b5         4         4         4       2m17s
```

The ReplicaSet with `READY` at 0 is the new version. Run `kubectl describe pod`
on one of its pods and read the `Failed` event:

```text
  Warning  Failed     7s (x4 over 102s)   kubelet            spec.containers{frontend}: Failed to pull image "busybox:v3.2.2-does-not-exist": rpc error: code = NotFound desc = failed to pull and unpack image "docker.io/library/busybox:v3.2.2-does-not-exist": failed to resolve reference "docker.io/library/busybox:v3.2.2-does-not-exist": docker.io/library/busybox:v3.2.2-does-not-exist: not found
```

`not found` is the answer here: the registry has no image with that tag.

## Fix it by cause

### Roll back first if users are affected

Check that there is a revision to return to, then undo:

```bash
kubectl -n storefront rollout history deploy/frontend
kubectl -n storefront rollout undo deployment/frontend
kubectl -n storefront rollout status deployment/frontend --timeout=120s
```

```text
REVISION  CHANGE-CAUSE
1         <none>
2         roll to v3.2.2 (tag does not exist)
```

```text
Warning: resource deployments/frontend was previously managed with 'kubectl apply'. Rolling back will not update the kubectl.kubernetes.io/last-applied-configuration annotation, which may cause unexpected behavior on future 'kubectl apply' operations. Consider using 'kubectl apply' with your previous configuration file instead.
deployment.apps/frontend rolled back
```

```text
deployment "frontend" successfully rolled out
```

```bash
kubectl -n storefront get rs -l app.kubernetes.io/name=frontend
```

```text
NAME                  DESIRED   CURRENT   READY   AGE
frontend-64859cc45d   0         0         0       17m
frontend-75bb4c89b5   4         4         4       17m
```

Your manifest still holds the bad tag, so correct it in Git or the next
`kubectl apply` starts the same failed rollout. The rollback itself is recorded
as a new revision, number 3 here.

A rollback restores the pod template only. Do not rely on it when the release
also changed a database schema or a ConfigMap. It cannot help a first release
like `web`, which has no older ReplicaSet.

### Fix forward by what the new pod shows

| New pod shows | Cause | Where to go |
| --- | --- | --- |
| `ImagePullBackOff` or `ErrImagePull` | Wrong tag, or no access to the registry | Correct the image and apply again |
| `Pending` with `FailedScheduling` | No node can take the pod | [0/3 nodes are available](./nodes-are-available-failedscheduling.md) |
| `OOMKilled`, or exit code 137 | Memory limit, probe or shutdown | [Exit code 137](./exit-code-137.md) |
| `Running` but not ready | The readiness probe fails | The probe's `Unhealthy` event and the container log |
| No new pod at all | The ReplicaSet cannot create one, for example because of a quota | Events on the new ReplicaSet |

The lab reproduced the first two rows. `report-builder`, a pod that never found
a node, ended with the same `ProgressDeadlineExceeded` and `0/1` replicas. We did
not test the crash row under this message. The last two are among the
[causes listed in the Kubernetes docs](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#failed-deployment).

## Catch it with OpenTelemetry

No event marks the deadline, so an event alert cannot catch it. Comparing
available replicas with desired replicas misses it too, because `frontend` read
`4/4` while its rollout was stuck. Compare replicas per ReplicaSet instead:

| Source | Condition | Notes |
| --- | --- | --- |
| [kube-state-metrics](https://github.com/kubernetes/kube-state-metrics/blob/main/docs/metrics/workload/deployment-metrics.md) | `kube_deployment_status_condition{condition="Progressing", status="false"} == 1` | Reads the condition itself. From v2.17.0 a `reason` label can narrow it to `ProgressDeadlineExceeded` |
| [`k8s_cluster` receiver](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/v0.166.0/receiver/k8sclusterreceiver/documentation.md) | `k8s.replicaset.available < k8s.replicaset.desired` for longer than the deadline | One series per ReplicaSet, so the new revision shows up alone |

We checked the receiver's condition by repeating the `frontend` failure, then
rolling it back:

| Metric | During the stuck rollout | After the rollback |
| --- | --- | --- |
| `k8s.deployment.available` and `k8s.deployment.desired` | 4 and 4 | 4 and 4 |
| `k8s.replicaset.available` and `k8s.replicaset.desired`, new ReplicaSet | 0 and 2 | 0 and 0 |

The condition was true only while the rollout was stuck. It is also true for any
other ReplicaSet that is short of pods, such as one in a crash loop, and for a
short time during a normal rollout. That is why it needs to hold for longer than
the deadline. We checked the values, not a running alert rule, and we did not
run kube-state-metrics.

Setup for the receiver is in
[Kubernetes cluster monitoring](../../instrument/component/k8s-cluster.md).

## In k8X

The Deployment drawer puts the healthy count and the failed rollout on one
screen: replicas `4/4`, `ProgressDeadlineExceeded`, and revision 2 at `0/2`.

![k8X Deployment drawer for frontend: replicas 4/4, rollout ProgressDeadlineExceeded, ReplicaSet revision 2 at 0/2 and revision 1 at 4/4, two pods Pending](/img/guides/kubernetes/frontend-progress-deadline.png)

[Step through this failure and its fix](https://base14.io/scout/k8x#frontend).

## Answers to avoid

Raising `progressDeadlineSeconds` is a common reply. It helps only when the pods
do become ready and need longer than the deadline. With a missing image or an
impossible CPU request, it delays the error and changes nothing else.

## FAQ

### Does Kubernetes roll back when the progress deadline is exceeded?

No. Kubernetes
[takes no action on a stalled Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#failed-deployment)
beyond setting the condition. You, or the tool that runs your deploys, must roll
back.

### Why does the error remain after I change progressDeadlineSeconds?

The deadline only sets how long Kubernetes waits before it reports the problem.
If the new pods can never become ready, a longer deadline ends in the same
error. Describe a pod from the new ReplicaSet to find the cause.

## Tested and not tested

Tested on 16 December 2026 with Kubernetes v1.37.0 on a three-node kind
cluster: the error and condition on `web`, the failed image pull and rollback on
`frontend`, the same condition on `report-builder`, and the
`k8s.replicaset.available` comparison.

Not tested: the kube-state-metrics condition, the crash, readiness and
quota rows, and raising the deadline.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [Helm upgrade failed: context deadline
  exceeded](./helm-upgrade-context-deadline-exceeded.md)
- [0/3 nodes are available](./nodes-are-available-failedscheduling.md)
