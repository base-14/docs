---
title: scout resources
sidebar_label: resources
sidebar_position: 11
description:
  Pull Scout dashboards, alert rules, and notification settings into a local
  tree and push them back. Keep them in Git, review changes as code, and
  manage the tokens that write them.
keywords:
  - scout resources
  - dashboards as code
  - alert rules as code
  - notification policies as code
  - scout cli dashboards
  - gitops workspace
  - workspace token
---

# scout resources

Pull the dashboards and alert rules you can read into a local directory tree,
edit them in Git, and push them back. The tree mirrors Scout's folder
structure, so a file's location decides which folder it belongs to.

What you can read and write is whatever your token allows. With a personal
workspace token that is your own workspace folder; with a broader token it can
be the whole account.

Requires Scout CLI 0.14.0 or later, and 0.18.0 or later for notification
settings. `scout gitops` still works as an alias.

## Usage

```bash
scout resources <subcommand> [flags]
```

| Subcommand | Description |
|------------|-------------|
| `pull [path]` | Write folders, dashboards, alert rules, and notification settings into a local tree |
| `push [paths]...` | Push files back to where they came from |
| `status` | Show your workspace folder, link, identity, status, and cached token |
| `token` | Mint a workspace token and print it once |
| `tokens` | List the tokens minted for your workspace |
| `revoke <issuance-id>` | Mark one of your workspace tokens revoked |

## The tree

`pull` mirrors Scout's folder tree. Every directory gets a `_folder.json`
naming the folder it stands for, which is how `push` knows where to send each
file back to. A folder's alert rules go in its `alerts/` directory:

```text
resources/
  _folder.json              # General, when it holds dashboards
  home.json
  team-a/
    _folder.json            # {"uid": "...", "title": "Team A"}
    payments/
      _folder.json
      checkout.json
      alerts/
        high-latency.json
  _notifications/
    contact-points/
      oncall.json
    mute-timings/
      night.json
    templates/
      slack.json
    policies.json           # the notification policy tree
```

A dashboard with no `_folder.json` beside it goes to your workspace folder.

`_notifications/` holds the account's notification settings: one file per
contact point, mute timing, and message template, plus the policy tree in
`policies.json`. See [Notification settings](#notification-settings).

## pull

```bash
scout resources pull [path] [flags]
```

| Argument | Description |
|----------|-------------|
| `path` | Pull only this folder and its subfolders, as a path in the tree, such as `team-a/payments` |

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--uid` | string | — | Pull only the dashboard or alert rule with this uid |
| `--dir` | path | `resources` | Directory to write the tree into |
| `--only` | list | `dashboards,alerts` | Kinds to pull, comma-separated: `dashboards`, `alerts`, `notifications` |
| `--names-from` | path | value of `--dir` | Tree whose contact point files name the `SCOUT_SECRET_*` placeholders to reuse |

Notification settings are pulled only when `--only` names `notifications`.
They are pulled whole, so `notifications` can't be combined with a folder
`path` or `--uid`.

The server-managed `id` and `version` fields are dropped, so pulled files
diff cleanly against what you push back.

When your token has no alerting access, alert rules are skipped with a
warning. If you asked for `--only alerts`, the pull fails instead, so an empty
result is never silent.

## push

```bash
scout resources push [paths]... [flags]
```

| Argument | Default | Description |
|----------|---------|-------------|
| `paths` | `resources` | JSON files, or directories of them, walked recursively |

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--only` | list | all | Kinds to push, comma-separated: `dashboards`, `alerts`, `notifications` |

Every dashboard and alert rule needs a `uid` and a `title`. The `uid` is what
makes a second push update a resource rather than create another one. Alert
rules also need a `ruleGroup`.

Push overwrites whatever holds that uid, so pull before you edit. Pushed
alert rules stay editable in the Scout UI.

Dashboard files may hold a bare dashboard or Grafana's export format, so you
can start from **Export > Export as JSON** on any existing dashboard.

Files under `_notifications/` are pushed before dashboards and alert rules, in
dependency order: templates, mute timings, contact points, then the policy
tree. Every `${SCOUT_SECRET_*}` placeholder must be set in the environment
first; the push names all unset ones in a single error and sends nothing.

## Notification settings

Pushing or pulling notification settings needs an org-level token, such as the
GitOps CI token or an Admin service account. With a workspace token, Scout
refuses the request and the CLI points you to one of those.

Secrets stay out of the files:

- Fields Scout stores encrypted, such as Slack tokens and webhook passwords,
  are written as `"secureFields": {"token": true}`. A push leaves the stored
  value alone.
- Settings that carry credentials in plain text, such as webhook URLs, are
  written as placeholders like `${SCOUT_SECRET_<INTEGRATION_UID>_URL}`. A push
  fills each one from the environment variable of the same name.

Rename a placeholder to something readable, such as
`${SCOUT_SECRET_ONCALL_URL}`, and later pulls into the same directory keep the
name. When you pull into another directory, pass `--names-from` with the
original tree so the names carry over. A pull warns when a placeholder's
environment variable is set to a value that differs from Scout's.

Contact points, mute timings, templates, and policy trees provisioned by other
means are skipped with a message, as are Scout's built-in templates.

A push creates and updates contact points but never deletes them; remove
unwanted ones in the UI. It also cannot create a Slack integration's token, so
create a new Slack contact point in the UI and pull it before you edit it.

## status

```bash
scout resources status [--raw]
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--raw` | bool | `false` | Output JSON. Prints `{"workspace": null}` when you have no workspace |

## token

```bash
scout resources token
```

Mints a 180-day workspace token. The token alone goes to standard output and
everything else to standard error, so it can be redirected into a file. Each
call mints a new token; `push` and `pull` reuse the cached one.

## tokens

```bash
scout resources tokens [--raw]
```

Lists each token's issuance id, status (`ACTIVE`, `REVOKED`, or `EXPIRED`),
and issue and expiry times. The cached token is marked `(cached)`.

## revoke

```bash
scout resources revoke <issuance-id>
```

Revokes one of your own workspace's tokens. Revoking records the token as
revoked, but Scout accepts it until it expires. To cut off every workspace
token at once, ask your account admin to disable the workspace.

## Token resolution

`push` and `pull` choose a token in this order:

1. `SCOUT_GITOPS_TOKEN`, if set.
2. The cached token, if it belongs to this workspace and has more than a day
   left.
3. A newly minted token, which is then cached.

Cached tokens are kept in your keychain, or in `~/.scout/gitops-tokens.json`
with mode `0600`.

With both `SCOUT_GITOPS_TOKEN` and `SCOUT_GRAFANA_URL` set, `push` and `pull`
need no `scout login`; they act on whatever the token can reach.

## Environment Variables

| Variable | Description |
|----------|-------------|
| `SCOUT_GITOPS_TOKEN` | Token for `push` and `pull`. A broader token than your workspace's widens what they reach |
| `SCOUT_GRAFANA_URL` | Scout dashboard address, when `status` shows no URL or for login-free use. Must be `https` |
| `SCOUT_SECRET_*` | Values for the placeholders in contact point files, read by `push` |

## Examples

Pull everything you can read:

```bash
scout resources pull
```

Pull one folder, or one resource:

```bash
scout resources pull team-a/payments
scout resources pull --uid cdx7f2k9
```

Push the whole tree back, or part of it:

```bash
scout resources push
scout resources push resources/team-a
scout resources push resources/team-a/payments/checkout.json
```

Work on alert rules alone:

```bash
scout resources pull --only alerts
scout resources push --only alerts
```

Pull alert rules and notification settings together, then check for drift
before pushing:

```bash
scout resources pull --only alerts,notifications
scout resources pull --only alerts,notifications --dir .pull --names-from resources
diff -r resources .pull
scout resources push --only alerts,notifications
```

Mint a token for another tool that sends `Authorization: Bearer`, such as
[gcx](https://github.com/grafana/gcx):

```bash
scout resources token > ~/.config/scout-gitops.token
```

## See also

- [GitOps Developer Workspaces](../../operate/gitops-workspaces.md), for the
  develop, test, and deploy workflow
- [Route Scout alerts with notification policies](../../operate/alerts/notification-policies.md),
  for a policy tree you can manage with these commands
