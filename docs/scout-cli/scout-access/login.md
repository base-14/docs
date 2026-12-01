---
title: scout login
sidebar_label: login
sidebar_position: 1
description:
  Authenticate with the Scout platform using OAuth2. Opens a browser for
  PKCE authentication, or logs in without a browser from CI with client
  credentials.
keywords:
  - scout login
  - scout authentication
  - oauth2 pkce
  - scout cli auth
  - client credentials
  - scout cli ci
---

# scout login

Authenticate with the Scout platform using an OAuth2 authorization code flow
with PKCE. The command opens your browser to complete authentication, then stores
tokens locally for subsequent commands. In CI, where there is no browser, log in
with an API key instead: see
[Client credentials (CI)](#client-credentials-ci).

![scout login demo](/img/scout-cli/01-login.gif)

## Usage

```bash
scout login --account <SLUG> [flags]
```

## Flags

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `-a, --account` | string | *(required)* | Account slug. Env: `SCOUT_ACCOUNT_SLUG` |
| `--auth-url` | string | `https://id.base14.io` | Authentication server URL. Env: `SCOUT_AUTH_URL` |
| `--force` | bool | `false` | Re-authenticate even if a valid session exists |
| `--client-credentials` | bool | `false` | Log in with an API key's client ID and secret instead of a browser. See [Client credentials (CI)](#client-credentials-ci) |
| `--client-id` | string | — | API key client ID, used with `--client-credentials`. Env: `SCOUT_CLIENT_ID` |
| `--client-secret` | string | — | API key client secret, used with `--client-credentials`. Env: `SCOUT_CLIENT_SECRET` |

## Examples

Authenticate with your organization:

```bash
scout login --account my-org
```

Force re-authentication to refresh tokens:

```bash
scout login --account my-org --force
```

Use a custom authentication server:

```bash
scout login --account my-org --auth-url https://auth.example.com
```

Use environment variables instead of flags:

```bash
export SCOUT_ACCOUNT_SLUG=my-org
scout login
```

## How It Works

1. Validates the account exists on the authentication server
2. Starts a local HTTP listener for the OAuth2 callback
3. Opens your browser to the authorization URL
4. Exchanges the authorization code for access and refresh tokens
5. Discovers the Scout API URL and regions via the accounts API
6. Stores tokens in your system keychain (falls back to
   `~/.scout/credentials.json` with mode `0600`)

:::note
The login flow has a 5-minute timeout. If you don't complete browser
authentication within that window, the command will exit.
:::

:::tip
If the browser doesn't open automatically, the command prints a URL you can copy
and paste manually.
:::

## Client credentials (CI)

CI runners have no browser, so the browser login above can't complete there.
Use an API key instead: `scout login --client-credentials` exchanges the key's
client ID and secret for a token without opening a browser.

:::warning Pass the flag
Setting `SCOUT_CLIENT_ID` and `SCOUT_CLIENT_SECRET` on their own does not
switch the login flow. Without `--client-credentials`, `scout login` still
starts the browser login.
:::

### Get a client ID and secret

An account administrator creates the API key in the Console:

1. Open **API Keys** and create a new key.
2. Pick the roles the CI job needs:
   - **Scout Artifact Write** to
     [upload debug artifacts](./artifacts.md#uploading-from-ci).
   - **Scout Read** to query telemetry or list artifacts.
3. Copy the client ID and secret into your CI system's secret store.

### Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SCOUT_ACCOUNT_SLUG` | Yes | Account slug (or pass `--account`) |
| `SCOUT_CLIENT_ID` | Yes | API key client ID (or pass `--client-id`) |
| `SCOUT_CLIENT_SECRET` | Yes | API key client secret (or pass `--client-secret`). Keep it set for the whole job |
| `SCOUT_AUTH_URL` | No | Authentication server URL. Defaults to `https://id.base14.io` |
| `SCOUT_CREDENTIAL_STORE` | No | Set to `file` to keep tokens in `~/.scout/credentials.json` instead of the system keychain |
| `SCOUT_NO_UPDATE_CHECK` | No | Set to `1` to skip the check for a newer CLI release |

### Example

```bash
export SCOUT_ACCOUNT_SLUG=my-org
export SCOUT_CLIENT_ID=<client-id>
export SCOUT_CLIENT_SECRET=<client-secret>
export SCOUT_CREDENTIAL_STORE=file
export SCOUT_NO_UPDATE_CHECK=1

scout login --client-credentials
```

On success the command prints `Authenticated as service client '<client-id>'.`

### Token expiry

Client-credentials tokens have no refresh token. When the token expires, the
CLI gets a new one with the same client ID and secret, so keep
`SCOUT_CLIENT_SECRET` set for every later command in the job. On a developer
machine the secret is also kept in the system keychain; with
`SCOUT_CREDENTIAL_STORE=file` it is never written to disk, and the CLI reads it
from the environment only.

### Keychain on CI runners

By default the CLI stores tokens in the system keychain. On CI runners, macOS
runners in particular, the keychain can be locked or can prompt for access,
which stalls a job that nobody can answer. Set `SCOUT_CREDENTIAL_STORE=file` so
the CLI uses `~/.scout/credentials.json` (mode `0600`) instead.

## See Also

- [logout](./logout.md) — remove stored credentials
- [status](./status.md) — check authentication status
- [context](./context.md) — manage multiple account contexts
- [artifacts](./artifacts.md#uploading-from-ci) — upload debug artifacts from CI
