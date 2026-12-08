---
title: Capo REST API
sidebar_label: REST API
sidebar_position: 1
description:
  Endpoints of Capo's REST API at capo.base14.io, how requests authenticate,
  how selectors are passed, and how a change held for approval is returned.
keywords: [capo api, capo rest api, collector api, opamp rest api]
---

# REST API

Base URL: `https://capo.base14.io`. The [Scout CLI](../../scout-cli/scout-access/capo.md)
wraps every endpoint below.

## Authentication

Send a bearer token for the `capo` audience, issued for your organisation:

```shell
curl -H "Authorization: Bearer $TOKEN" https://capo.base14.io/v1/agents
```

## Selectors

Endpoints that act on many collectors take the selector as query parameters,
one per label: `?collector.role=gateway&environment=production`. At least one
label is required.

## Endpoints

### Collectors

| Method and path | What it does |
| --- | --- |
| `GET /v1/agents` | List collectors. Filters: `search`, `cluster`, `role`, `environment`, `healthy`, `stale`; pages with `limit` and `cursor` |
| `GET /v1/agents/{id}` | One collector, with `assignedVsReported` |
| `GET /v1/agents/{id}/config` | Its configuration. `source=assigned` or `reported`; `hash` for one revision |
| `PUT /v1/agents/{id}/config` | Assign it a configuration |
| `GET /v1/agents/{id}/config/history` | Its revisions, newest first |
| `POST /v1/agents/{id}/config/rollback` | Roll back to `{"hash": "...", "reason": "..."}` |
| `POST /v1/agents/{id}/restart` | Restart it |
| `GET /v1/agents/{id}/status/history` | Its health changes |

### Many collectors

| Method and path | What it does |
| --- | --- |
| `GET /v1/agents/config/drift?<selector>` | The configurations the matching collectors run, grouped by meaning |
| `POST /v1/agents/config?<selector>` | Assign `{"config", "reason", "acknowledgeDrift", "expectedMatch"}` to every match |
| `PATCH /v1/agents/config?<selector>` | Add or remove a filter: `{"type", "op", "match", "reason"}`, where `type` is `log_filter`, `metric_filter`, `span_filter` or `log_redaction` and `op` is `add` or `remove` |

`expectedMatch` refuses the request unless exactly that many collectors match;
`acknowledgeDrift` is required when they run different configurations.

### Changes and settings

| Method and path | What it does |
| --- | --- |
| `GET /v1/changes` | The audit and change requests. `status`, `limit`, `before` |
| `GET /v1/changes/{id}` | One change, with what approving it would do now |
| `POST /v1/changes/{id}/approve` | Approve and apply (Admin) |
| `POST /v1/changes/{id}/reject` | Reject, with `{"comment"}` (Admin) |
| `POST /v1/changes/{id}/withdraw` | Withdraw your own request |
| `GET`, `PUT /v1/settings/change-approval` | Read or set `{"required": true}` (Admin) |
| `GET`, `POST /v1/grants`, `DELETE /v1/grants/{id}` | Collector grants (Admin to change) |

## Held changes

When approval is on, a write returns `202 Accepted` with the change request:

```json
{ "changeId": "…", "status": "pending", "kind": "patch", "summary": "add log filter …", "matched": 4 }
```

When it is off, the write returns `200` with the result for each collector.
