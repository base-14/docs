---
title: "Helm: another operation is in progress, how to fix"
sidebar_label: "Helm: operation in progress"
sidebar_position: 7
description: >-
  A Helm run was interrupted and left the release in pending-upgrade or
  pending-install. Check the history, then roll back or uninstall. Tested on
  Helm 4.
keywords:
  - another operation (install/upgrade/rollback) is in progress
  - helm pending-upgrade
  - helm pending-install
  - helm upgrade failed
  - cannot reuse a name that is still in use
  - has no deployed releases
---

# Helm: another operation is in progress, how to fix

Helm found that the newest revision of the release is still marked as pending.
Either another Helm run is working on it now, or an earlier run was killed
before it could finish. Check that no CI job is still running. Then run `helm
history`: roll back if the status is `pending-upgrade`, uninstall if it is
`pending-install`.

## Find your message

| What you see | Meaning | Go to |
| --- | --- | --- |
| `another operation (install/upgrade/rollback) is in progress`, history shows `pending-upgrade` | An upgrade was interrupted | [Roll back](#pending-upgrade-roll-back) |
| The same message, history shows `pending-install` | The first install was interrupted | [Uninstall](#pending-install-uninstall-and-install-again) |
| `cannot reuse a name that is still in use` (Helm 4) or `cannot re-use a name that is still in use` (Helm 3) | You ran `helm install` for a release that exists | [Upgrade instead](#the-name-is-still-in-use) |
| `"<name>" has no deployed releases` | No release with that name in this namespace, or one that was uninstalled with `--keep-history` | [Check the name](#no-deployed-releases) |

## Check that nothing is running

Look at your CI system for a deploy of this release that is still running or
queued. Helm's message is also the correct answer to two deploys at once, and
rolling back under a live upgrade makes things worse.

Then read the history. This is a release whose upgrade we killed on purpose:

```bash
helm -n web-lab history web
```

```text
REVISION  UPDATED                   STATUS           CHART      APP VERSION  DESCRIPTION
1         Wed Dec 16 13:28:59 2026  deployed         web-0.1.0  1.16.0       Install complete
2         Wed Dec 16 13:29:00 2026  failed           web-0.1.0  1.16.0       Upgrade "web" failed: resource Deployment/web-lab/web not ready. status: InProgress, message: Pending termination...
3         Wed Dec 16 13:29:25 2026  pending-upgrade  web-0.1.0  1.16.0       Preparing upgrade
```

Compare the `UPDATED` time with the `--timeout` your deploy uses. A pending
revision much older than that is probably dead.

Revision 3 blocks the release, and every new upgrade fails:

```text
$ helm -n web-lab upgrade web ./web -f ok.yaml
Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress
```

Waiting does not help. Nothing is left running that could change the status.

## pending-upgrade: roll back

Pick the last revision marked `deployed`, here revision 1. The rollback restores
the Kubernetes objects of that revision. It does not undo work that a chart hook
did elsewhere, such as a database migration.

```bash
helm -n web-lab rollback web 1 --wait --timeout 60s
```

```text
Rollback was a success! Happy Helming!
```

The history now has a new `deployed` revision on top:

```text
REVISION  UPDATED                   STATUS           CHART      APP VERSION  DESCRIPTION
1         Wed Dec 16 13:28:59 2026  superseded       web-0.1.0  1.16.0       Install complete
2         Wed Dec 16 13:29:00 2026  failed           web-0.1.0  1.16.0       Upgrade "web" failed: resource Deployment/web-lab/web not ready. status: InProgress, message: Pending termination...
3         Wed Dec 16 13:29:25 2026  pending-upgrade  web-0.1.0  1.16.0       Preparing upgrade
4         Wed Dec 16 13:29:31 2026  deployed         web-0.1.0  1.16.0       Rollback to 1
```

Revision 3 keeps the status `pending-upgrade`. That is fine, because Helm only
checks the newest revision. The next upgrade went through:

```bash
helm -n web-lab upgrade web ./web -f ok.yaml --wait --timeout 60s
```

```text
Release "web" has been upgraded. Happy Helming!
```

## pending-install: uninstall and install again

If the first install was interrupted, there is no good revision to roll back to:

```bash
helm -n web-lab history jobs
```

```text
REVISION  UPDATED                   STATUS           CHART      APP VERSION  DESCRIPTION
1         Wed Dec 16 13:29:47 2026  pending-install  web-0.1.0  1.16.0       Initial install underway
```

`helm upgrade --install` does not get past it:

```text
$ helm -n web-lab upgrade --install jobs ./web -f ok.yaml
Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress
```

:::warning This deletes the release's resources

`helm uninstall` removes [everything the release
created](https://helm.sh/docs/helm/helm_uninstall/), which can include
PersistentVolumeClaims and their data. An interrupted first install rarely holds
data, but check before you run it. Do not use it on a release that has ever been
in service.

:::

```bash
helm -n web-lab uninstall jobs
helm -n web-lab upgrade --install jobs ./web -f ok.yaml --wait --timeout 60s
```

```text
release "jobs" uninstalled
Release "jobs" does not exist. Installing it now.
NAME: jobs
```

## A failed first install needs only an upgrade

`failed` is not `pending-install`. If the first install ended with an error,
Helm recorded the result and the release is not blocked. Fix the cause and run
`helm upgrade`. You do not have to uninstall first. We tested this on an install
that timed out: see [Fix the values and upgrade
again](./helm-upgrade-context-deadline-exceeded.md#fix-the-values-and-upgrade-again).

## The name is still in use

```text
$ helm -n web-lab install web ./web -f ok.yaml
Error: INSTALLATION FAILED: release name check failed: cannot reuse a name that is still in use
```

The release exists, so use `helm upgrade`. In a script, `helm upgrade --install`
covers both cases. Helm 3 spells the message
[`re-use`](https://github.com/helm/helm/blob/dev-v3/pkg/action/install.go),
which helps when you search for it. We tested the Helm 4 text only.

## No deployed releases

```text
$ helm -n web-lab upgrade nope ./web -f ok.yaml
Error: UPGRADE FAILED: "nope" has no deployed releases
```

In our test no release called `nope` existed. Check the name and the namespace
with `helm list`, or add `--install` if you meant to create it. Helm returns the
same error for a release that was uninstalled with `--keep-history`, and
`helm list --uninstalled` shows those. We did not test that case.

## Find stuck releases

In Helm 4, `helm list` shows pending releases without any flag:

```bash
helm -n web-lab list
```

```text
NAME  NAMESPACE  REVISION  UPDATED                               STATUS           CHART      APP VERSION
web   web-lab    3         2026-12-16 13:29:25.442615 +0530 IST  pending-upgrade  web-0.1.0  1.16.0
```

Helm 3 [hides them by default](https://helm.sh/docs/v3/helm/helm_list/), and you
need `helm list -a`. Helm 4 removed that flag:

```text
$ helm -n web-lab list -a
Error: unknown shorthand flag: 'a' in -a
```

## Stop it from happening again

- Set Helm's `--timeout` shorter than the CI job's own time limit, so Helm can
  record a failure before the job is killed.
- Let only one deploy per release run at a time, and queue the next one. Do not
  cancel a deploy that is in progress.
- Do not count on `--rollback-on-failure` for this. Helm does that rollback
  itself, and a killed process cannot run it.

We did not test these settings. They follow from how the release got stuck: the
Helm process was killed before it could write a result.

Helm keeps release status in Kubernetes Secrets, and the Collector's
`k8s_cluster` receiver does not report it. k8X shows the pods, not the release.
What you can alert on is the effect on the workload. `k8s.deployment.available`
below `k8s.deployment.desired` catches lost replicas, but not a rollout that is
stuck while the old pods keep serving. [Deployment exceeded its progress
deadline](./deployment-exceeded-progress-deadline.md) covers both.

## Answers to avoid

Do not delete the release Secret. A popular answer is to remove the newest `sh.helm.release.v1.<name>.v<revision>`
Secret. It clears the message, but it also throws away Helm's record of what the
interrupted run applied. If you pick the wrong one, you lose your working
revision too. The rollback above needs no deletion and keeps the history.

## FAQ

### How do I fix "UPGRADE FAILED: another operation is in progress"?

Check that no other Helm run is active, then run
`helm rollback <release> <revision>` with the last `deployed` revision from
`helm history`. If the only revision is `pending-install`, uninstall the release
and install it again.

### Why can't I install a Helm chart because the name is still in use?

A release with that name already exists in the namespace, possibly a failed or
pending one. Run `helm history <release>` to see its status, then use
`helm upgrade`, or uninstall it if the status is `pending-install`.

## Tested and not tested

Tested on 16 December 2026 with Helm 4.2.4 and Kubernetes 1.37.0. We killed an
upgrade and a first install with `kill -9` and recovered both. The tabs in
Helm's tables are shown as spaces here.

Not tested: Helm 3, `pending-rollback`, and charts with hooks.

## Related guides

- [Kubernetes troubleshooting by error message](./index.md)
- [Helm upgrade failed: context deadline
  exceeded](./helm-upgrade-context-deadline-exceeded.md)
- [Deployment exceeded its progress
  deadline](./deployment-exceeded-progress-deadline.md)
