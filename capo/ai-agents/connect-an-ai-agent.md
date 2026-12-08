---
title: Connect an AI agent to Capo over MCP
sidebar_label: Connect an AI agent
sidebar_position: 1
description:
  Connect Claude Code, Codex, Cursor, Gemini CLI, opencode, ChatGPT and other
  MCP clients to Capo's MCP server, signed in as yourself.
keywords:
  [capo mcp, mcp server, claude code mcp, codex mcp, cursor mcp, chatgpt connector, opentelemetry collector ai]
---

# Connect an AI agent

Capo's MCP server lets an AI agent read your fleet and make changes, signed in
as you. It sees exactly what you may see and can do what you may do, with
three exceptions: it can't approve or reject changes, restart collectors, or
change settings.

## Your organisation's URL

```text
https://capo.base14.io/mcp/v1/<short name>
```

**Settings → AI agents** shows it filled in. If the page is missing, ask
base14 support to turn on AI agent connections for your organisation and say
which clients you use: each client has to be allowed before it can sign in.

## Clients

Each client signs you in through your browser the first time.

### Claude Code

```shell
claude mcp add --transport http capo https://capo.base14.io/mcp/v1/<short name>
claude mcp login capo
```

### Codex

```shell
codex mcp add capo --url https://capo.base14.io/mcp/v1/<short name>
codex mcp login capo
```

### Cursor

Add to `.cursor/mcp.json`, then sign in from Cursor's MCP settings or with
`cursor-agent mcp login capo`:

```json
{ "mcpServers": { "capo": { "url": "https://capo.base14.io/mcp/v1/<short name>" } } }
```

### Gemini CLI

Gemini CLI asks for every scope the sign-in server lists unless you name them.
Add to `.gemini/settings.json`, then run `/mcp auth capo`:

```json
{
  "mcpServers": {
    "capo": {
      "httpUrl": "https://capo.base14.io/mcp/v1/<short name>",
      "oauth": { "enabled": true, "scopes": ["capo", "profile", "email", "offline_access"] }
    }
  }
}
```

### opencode

Add to `opencode.json`, then run `opencode mcp auth capo`:

```json
{ "mcp": { "capo": { "type": "remote", "url": "https://capo.base14.io/mcp/v1/<short name>" } } }
```

### ChatGPT

Add a custom connector with the URL above and **OAuth** authentication. Under
advanced OAuth settings, set the scopes to `capo profile email offline_access`.

### Desktop apps through mcp-remote

```shell
npx -y mcp-remote https://capo.base14.io/mcp/v1/<short name> \
  --static-oauth-client-metadata '{"client_uri":"http://localhost"}'
```

Qwen Code can't connect yet: it sends a client registration Capo's sign-in
service rejects.

## Changes an agent makes

An agent's changes follow your organisation's
[approval rule](../concepts/changes-and-approval.md), exactly like yours:

- **Approval on**: the change waits as a change request, and the agent gives
  you its link.
- **Approval off**: the change applies at once. Agents are told to show you
  what will change and ask before they make it.

Every change is recorded in the audit as yours.

## Troubleshooting

- **"This service doesn't accept sign-ins from …"**: the client is not
  allowed for your organisation yet. Ask base14 support.
- **Sign-in works but every tool says Capo refused the sign-in**: the client
  signed in without the `capo` scope. Remove the server from the client, add it
  again, and name the scopes as shown for Gemini CLI or ChatGPT.
- **"does not implement OAuth"**: the URL is wrong; it must end in
  `/mcp/v1/<short name>`.
