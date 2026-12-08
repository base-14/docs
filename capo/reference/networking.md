---
title: Capo networking requirements
sidebar_label: Networking
sidebar_position: 3
description:
  The outbound network access collectors, people and AI agents need to use
  Capo.
keywords: [capo network requirements, capo firewall, opamp websocket, capo.base14.io]
---

# Networking

Everything is outbound HTTPS on port 443. Capo never connects to your
collectors: they connect to it and keep the connection open.

| From | To | Why |
| --- | --- | --- |
| Collectors (OpAMP Supervisor) | `capo.base14.io` | The OpAMP connection, a WebSocket at `/v1/connect` |
| Collectors | `id.base14.io` | Get a token with their credential |
| Browsers | `capo.base14.io`, `api.base14.io`, `id.base14.io` | The web app, accounts and sign-in |
| Scout CLI, CI | `capo.base14.io`, `id.base14.io` | The REST API and sign-in |
| AI agents | `capo.base14.io`, `id.base14.io` | The MCP server and sign-in |

Some older organisations sign in at `id.b14.dev` instead of `id.base14.io`:
use the token URL **Collector credentials** shows.

A proxy between collectors and Capo must allow WebSocket upgrades and keep
idle connections open; the Supervisor sends a heartbeat regularly.
