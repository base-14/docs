---
title: Pod has unbound immediate PersistentVolumeClaims
sidebar_label: Unbound PersistentVolumeClaims
sidebar_position: 2
description: >-
  The claim never bound, so the pod cannot be scheduled. Check the StorageClass,
  then fix a Deployment or StatefulSet claim safely. Tested on Kubernetes 1.37.
keywords:
  - pod has unbound immediate persistentvolumeclaims
  - storageclass not found
  - persistentvolumeclaim pending
  - provisioningfailed
  - statefulset volumeclaimtemplates immutable
  - pvc spec is immutable after creation
---

# Pod has unbound immediate PersistentVolumeClaims

The pod uses a PersistentVolumeClaim that has no volume, so the scheduler will
not place the pod on any node. The usual cause is a claim that names a
StorageClass the cluster does not have, or no class when there is no default.
Run `kubectl get pvc` first, then `kubectl get storageclass`, and compare the
names.

## Decode the claim

`kubectl describe pvc` gives the reason the claim is stuck.

| What you see on the claim | Meaning | Next step |
| --- | --- | --- |
| `storageclass.storage.k8s.io "..." not found` | The class name is wrong, or the class is missing here | [Fix the class](#fix-it-by-cause) |
| `STORAGECLASS` is empty and no class is marked `(default)` | Nothing will create a volume | Set a [default StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/#default-storageclass) |
| `waiting for first consumer to be created before binding` | Normal for a `WaitForFirstConsumer` class. The volume is made when a pod needs it | Look at the pod's other clauses |

The lab reproduced the first row. The other two come from the Kubernetes docs
and the
[volume controller source](https://github.com/kubernetes/kubernetes/blob/v1.37.0/pkg/controller/volume/persistentvolume/pv_controller.go).

"Immediate" is the binding mode. A claim whose class does not exist
[counts as immediate](https://github.com/kubernetes/kubernetes/blob/v1.37.0/staging/src/k8s.io/component-helpers/storage/volume/pv_helpers.go),
so you can get this message even if every class in the cluster uses
`WaitForFirstConsumer`.

## Confirm it

`kafka-0` is Pending with this event:

```bash
kubectl -n infra describe pod kafka-0
```

```text
Events:
  Type     Reason            Age                   From               Message
  ----     ------            ----                  ----               -------
  Warning  FailedScheduling  103s (x5 over 2m18s)  default-scheduler  0/3 nodes are available: pod has unbound immediate PersistentVolumeClaims. not found
```

The claim names a class called `gp3-does-not-exist`:

```bash
kubectl -n infra get pvc
kubectl -n infra describe pvc data-kafka-0
kubectl get storageclass
```

```text
NAME              STATUS    VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS         VOLUMEATTRIBUTESCLASS   AGE
data-kafka-0      Pending                                                                        gp3-does-not-exist   <unset>                 2m18s
```

```text
Events:
  Type     Reason              Age                  From                         Message
  ----     ------              ----                 ----                         -------
  Warning  ProvisioningFailed  5s (x10 over 2m18s)  persistentvolume-controller  storageclass.storage.k8s.io "gp3-does-not-exist" not found
```

```text
NAME                 PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE      ALLOWVOLUMEEXPANSION   AGE
standard (default)   rancher.io/local-path   Delete          WaitForFirstConsumer   false                  4m26s
```

The only class here is `standard`.

## Why you cannot edit the claim

Changing the class on the existing claim is rejected:

```bash
kubectl -n infra patch pvc data-kafka-0 -p '{"spec":{"storageClassName":"standard"}}'
```

```text
The PersistentVolumeClaim "data-kafka-0" is invalid: spec: Forbidden: spec is immutable after creation except resources.requests and volumeAttributesClassName for bound claims
```

So is changing the template on the StatefulSet:

```bash
kubectl -n infra patch statefulset kafka --type=json -p '[{"op":"replace","path":"/spec/volumeClaimTemplates/0/spec/storageClassName","value":"standard"}]'
```

```text
The StatefulSet "kafka" is invalid: spec.volumeClaimTemplates: Invalid value: [{"name":"data","Spec":{"AccessModes":["ReadWriteOnce"],"Selector":null,"Resources":{"Limits":null,"Requests":{"storage":"1Gi"}},"VolumeName":"","StorageClassName":"standard","VolumeMode":"Filesystem","DataSource":null,"DataSourceRef":null,"VolumeAttributesClassName":null},"Status":{"Phase":"Pending","AccessModes":null,"Capacity":null,"Conditions":null,"AllocatedResources":null,"AllocatedResourceStatuses":null,"CurrentVolumeAttributesClassName":null,"ModifyVolumeStatus":null,"HealthStatus":null}}]: field is immutable
```

Both objects have to be created again with the right class.

## Fix it by cause

:::danger Check that the claim is Pending before you delete it

Delete a claim only when its status is `Pending`. A Pending claim has no volume
and holds no data. A `Bound` claim does. If its reclaim policy is `Delete`, as
it is for `standard` above, deleting the claim also deletes the volume and
everything on it.

:::

### The name is right but the class is missing

Create the StorageClass under the name the claim uses. The claim stays as it
is, and nothing is deleted. Choose this when the same manifest works in your
other clusters. We did not test it.

### A StatefulSet has the wrong class

Deleting a StatefulSet stops all its pods. Here `kafka-0` had never started and
`data-kafka-0` was the only claim, so there was nothing to lose. Check both
with `kubectl get pvc` before you continue.

```bash
kubectl -n infra delete statefulset kafka
kubectl -n infra delete pvc data-kafka-0
```

```text
statefulset.apps "kafka" deleted from infra namespace
persistentvolumeclaim "data-kafka-0" deleted from infra namespace
```

Correct `storageClassName` under `volumeClaimTemplates` in your manifest, apply
it with `kubectl apply`, and wait:

```bash
kubectl -n infra rollout status statefulset/kafka --timeout=180s
```

```text
Waiting for 3 pods to be ready...
Waiting for 2 pods to be ready...
Waiting for 1 pods to be ready...
partitioned roll out complete: 3 new pods have been updated...
```

Afterwards `data-kafka-0`, `data-kafka-1` and `data-kafka-2` were all `Bound`
on `standard`.

Do not use this sequence when some pods of the set are running with Bound
claims. Kubernetes can
[delete the StatefulSet and leave its pods running](https://kubernetes.io/docs/tasks/run-application/delete-stateful-set/)
with `--cascade=orphan`, after which you delete only the Pending claim. We did
not test that route.

### A Deployment has the wrong class

A Deployment points at a claim by name, so you replace the claim and leave the
Deployment alone. We did not test these steps:

1. Confirm the claim is `Pending`.
2. Scale the Deployment to zero.
3. Delete the claim, correct `storageClassName` in its manifest and apply it.
4. Scale the Deployment back up.

## Catch it with OpenTelemetry

Both signals come from the Collector setup in
[Kubernetes cluster monitoring](../../instrument/component/k8s-cluster.md):

| Signal | Condition | What it catches |
| --- | --- | --- |
| Events from `k8sobjects` | `reason` is `ProvisioningFailed` | The claim and the missing class by name |
| `k8s.pod.phase` | `== 1` for 10 minutes | The pod that is waiting for the claim |

In the lab the Collector delivered the `ProvisioningFailed` events for
`data-kafka-0`. We did not evaluate the `k8s.pod.phase` condition on lab data.

## Answers to avoid

"Delete the PVC and let it come back" is only safe for a Pending claim. With a
StatefulSet it also fails to fix anything, because the new claim is made from
the same template with the same wrong class. Removing finalizers from a claim to
force it away skips the
[protection Kubernetes gives to storage in use](https://kubernetes.io/docs/concepts/storage/persistent-volumes/#storage-object-in-use-protection).

## FAQ

### Why does the claim stay Pending when a default StorageClass exists?

The default class is used only when the claim does not name a class. This claim
named `gp3-does-not-exist`, so Kubernetes kept looking for that class and
ignored `standard`.

### Does deleting a StatefulSet delete its PersistentVolumeClaims?

No, not by default. The claims stay until you delete them, unless
[`persistentVolumeClaimRetentionPolicy`](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/#persistentvolumeclaim-retention)
sets `whenDeleted: Delete`.

## Tested and not tested

Tested on 16 December 2026 with Kubernetes v1.37.0 on a three-node kind
cluster: the pod event, the claim event, both immutable errors, and the
StatefulSet fix.

Not tested: creating the missing StorageClass, the Deployment steps, deleting
with `--cascade=orphan`, and the `k8s.pod.phase` condition.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [0/3 nodes are available](./nodes-are-available-failedscheduling.md)
