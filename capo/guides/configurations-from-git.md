---
title: Manage collector configurations from Git with Capo
sidebar_label: Configurations from Git
sidebar_position: 8
description:
  Keep OpenTelemetry Collector configurations in a Git repository and deliver
  them through Capo. A pull request shows what would change across the fleet;
  a merge applies it, with approval when your organisation requires it.
keywords:
  [
    capo gitops,
    collector configuration as code,
    opentelemetry collector gitops,
    opamp ci,
    scout capo apply,
  ]
---

# Configurations from Git

Capo can change a collector's configuration from the app, the CLI or an AI
agent. For a fleet you run in production, you usually want one record of what
each collector should run, reviewed like any other change. Keep that record in
Git and let Capo deliver it:

1. **Propose**: change a configuration file and open a pull request.
2. **Review**: the pipeline reports which collectors the change reaches and the
   diff each of their configurations would get.
3. **Apply**: merging assigns the file to every collector it targets.

Capo records every assignment in the [audit](./audit.md) with the reason your
pipeline gives, so each change in Capo points back to the commit it came from.

## Before you start

- Collectors connected to Capo through the OpAMP Supervisor. See
  [connect your first collector](../get-started/connect-your-first-collector.md).
  A collector without a Supervisor reports its configuration but can't take a
  new one.
- The [Scout CLI](/scout-cli/scout-access/capo) 0.21.1 or later in your
  pipeline.
- An API key for your organisation with the **Collectors Write** role, stored
  as two secrets in your repository: its client ID and client secret.
  Organisations with base14 Scout create it under **API Keys**; for a Capo-only
  organisation, ask base14 support for one. A collector credential (the kind on
  **Collector credentials**) won't work: it lets a collector connect, not
  change configurations.

Check that the key reaches your fleet:

```bash
export SCOUT_CLIENT_ID=<client-id>
export SCOUT_CLIENT_SECRET=<client-secret>
scout login --client-credentials --account <short-name>

scout capo agents drift --match k8s.cluster.name=prod-eu
```

## Lay out the repository

Keep one file per kind of collector, and one selector for each file. A
selector is the set of labels a collector must carry, such as
`k8s.cluster.name=prod-eu` and `collector.role=gateway`
(see [configurations](../concepts/configurations.md#selectors)):

```text
collectors/
  prod-eu/
    gateway.yaml    # k8s.cluster.name=prod-eu, collector.role=gateway
    daemon.yaml     # k8s.cluster.name=prod-eu, collector.role=daemon
  staging/
    gateway.yaml
```

Don't let one selector span collectors that should run different
configurations: it would give every one of them the same file.

Push the configuration the collector should run, not a template. If a tool
renders it (a Helm chart, Jsonnet), render it in the pipeline and push the
output. Use `${env:VAR}` for secrets; Capo stores configurations as they are.

## Review in the pull request

Report what the change would do, without changing anything:

```bash
scout capo agents drift \
  --match k8s.cluster.name=prod-eu \
  --match collector.role=gateway \
  --markdown > comment.md

scout capo agents apply \
  --match k8s.cluster.name=prod-eu \
  --match collector.role=gateway \
  --file collectors/prod-eu/gateway.yaml \
  --dry-run --diff >> comment.md
```

`drift` says how many collectors the selector matches, how many can take a
configuration, and whether they run the same one today. `apply --dry-run
--diff` shows what merging would change in each configuration they run.
Post `comment.md` on the pull request; keep the diff collapsed, since a
collector configuration runs to hundreds of lines.

Capo compares configurations by structure, not text: indentation, key order
and the Supervisor's own extensions don't count as differences. Sequence order
does, because a pipeline's processors run in the order written.

## Apply on merge

```bash
scout capo agents apply \
  --match k8s.cluster.name=prod-eu \
  --match collector.role=gateway \
  --file collectors/prod-eu/gateway.yaml \
  --acknowledge-drift \
  --reason "Collector configuration from Git, ${GITHUB_SHA}"
```

- `--reason` is kept with the change: it's what an approver reads and what the
  audit shows.
- `--acknowledge-drift` is needed when the matching collectors run more than
  one configuration today. Applying the file makes them the same.
- `--expected-match N` refuses the change unless exactly N collectors match,
  so a merge never reaches a set of collectors nobody reviewed.

Apply only the files a merge changed: re-sending an unchanged configuration
records a change that changes nothing.

Each collector applies the configuration and restarts. A collector that's
disconnected gets it when it reconnects.

## With approval on

If your organisation [requires approval](../concepts/changes-and-approval.md),
`apply` doesn't change anything yet. It creates a change request and prints its
ID, and the pipeline still succeeds:

```text
Held for approval as change 272baf64-22a4-49f5-a65a-b392e48d54db (4 collector(s)):
assign a configuration to collector.role=gateway, k8s.cluster.name=prod-eu
```

Someone with the approving role approves it on **Changes** in Capo, or with
`scout capo changes approve <id>`. It then applies to the collectors matching
at that moment. Post the change ID back on the pull request so reviewers can
follow it.

A pending request for the same collectors that a newer merge has replaced is
still pending: withdraw it with `scout capo changes withdraw <id>` so nobody
approves an older configuration by mistake.

## Changes made in Capo

An assignment replaces the whole configuration. Anything changed in Capo since
the last merge is undone by the next one: an edit on a collector's page, or a
[filter](./filters.md) added from Capo, the CLI or an AI agent. The review diff
shows it being removed.

Choose one of two ways to work:

- **Git owns everything.** Make filter changes in Git too, as part of the
  configuration file. Simplest, and the repository is the whole record.
- **Git owns the base, Capo owns the filters.** Before applying, read the
  running configuration and copy Capo's filter processors into the file you
  send: their names start with `filter/b14-logfilter-`,
  `filter/b14-metricfilter-`, `filter/b14-spanfilter-` and
  `transform/b14-redact-`. Keep each in the pipelines it was in, ahead of the
  processors it was ahead of. This keeps filters people add from the Capo app
  working across merges.

## Roll back

To undo a merge for the fleet, revert the commit: the pipeline applies the
previous file. To roll back one collector straight away, use its
**History** in Capo, or:

```bash
scout capo agents history <collector-id>
scout capo agents rollback <collector-id> --hash <revision-hash>
```

The next merge for that collector's file assigns the file again. See
[rollback and restart](./rollback-and-restart.md).

## See also

- [Apply a configuration](./apply-a-configuration.md), the same operation from
  the Capo app
- [scout capo](/scout-cli/scout-access/capo), the full command reference
- [REST API](../reference/api.md), for pipelines that call Capo directly
