---
title: Capo overview
sidebar_label: Overview
sidebar_position: 0
description:
  Capo manages a fleet of OpenTelemetry Collectors over OpAMP. See every
  collector's health and configuration, change configurations by selector,
  require approval, and keep an audit of every change.
keywords:
  [capo, opamp, opentelemetry collector fleet management, collector configuration, base14]
---

# Capo overview

Capo is base14's fleet manager for OpenTelemetry Collectors. Collectors connect
to it over [OpAMP](https://opentelemetry.io/docs/specs/opamp/), report their
health and the configuration they run, and take new configurations from it.
You use it at [capo.base14.io](https://capo.base14.io), from the
[Scout CLI](../scout-cli/scout-access/capo.md), from an AI agent through its
[MCP server](./ai-agents/connect-an-ai-agent.md), or inside Scout's Console.

## What you can do with it

- **See the fleet**: every collector, its role, version, health and the
  configuration it runs, grouped by cluster and role.
- **Change configurations** for one collector or for every collector a label
  selector matches, and see the diff for each one before anything is applied.
- **Drop and redact telemetry at the source** with log, metric and span filters
  and log redaction, without editing YAML.
- **Roll back** to an earlier revision, or **restart** a collector.
- **Require approval** so a second person agrees before a change reaches a
  collector, and read the **audit** of everything that changed.
- **Control access** with roles and with grants that give a team a role on
  only the collectors it owns.

## How it fits together

| Part | Address | Used by |
| --- | --- | --- |
| Connect endpoint (OpAMP over WebSocket) | `wss://capo.base14.io/v1/connect` | Collectors, through the OpAMP Supervisor |
| REST API | `https://capo.base14.io/v1/...` | The web app, the Scout CLI, CI pipelines |
| Web app | `https://capo.base14.io` | People |
| MCP server | `https://capo.base14.io/mcp/v1/<your-organisation>` | AI agents such as Claude Code, Codex and Cursor |

People sign in with their organisation's short name; collectors sign in with a
[collector credential](./guides/collector-credentials.md).

## Capo and Scout

Capo works on its own, with any OpenTelemetry backend, or alongside Scout.
In a Scout account the same fleet appears under **Collectors** in the Console,
and logX, the Metrics Catalog and traceX use Capo for **Stop collecting** and
**Mark as PII**. See [fleet management](../instrument/collector-setup/fleet-management.md)
and [collector change approval](../operate/collector-change-approval.md) for the
Scout side.

## Where to start

1. [Create an account](./get-started/create-an-account.md)
2. [Connect your first collector](./get-started/connect-your-first-collector.md)
3. [Make your first change](./get-started/make-your-first-change.md)
