---
title: Capo MCP tools
sidebar_label: Tools
sidebar_position: 2
description:
  The tools Capo's MCP server gives an AI agent, what each does, and which ones
  change collectors.
keywords: [capo mcp tools, collector mcp tools, propose_patch, find_drift, explain_collector]
---

# Tools

Every tool calls Capo as the signed-in person.

## Read

| Tool | What it does |
| --- | --- |
| `whoami` | Your organisation, identity and groups, and whether approval is on. Agents call it first |
| `fleet_summary` | The fleet by cluster, role and deployment: counts, health, configurations, versions, and what needs attention |
| `list_collectors` | Collectors with health, version, configuration and what Capo can do with them. Filters by search, cluster, role, environment and health; pages with a cursor |
| `get_collector` | One collector in full, including how what it runs relates to its assignment |
| `explain_collector` | A diagnosis: health, rejected configurations, the change behind its current configuration, pending changes that would touch it, and what to check next |
| `get_health_history` | Its health changes over time |
| `get_collector_config` | Its configuration, assigned or reported, current or by revision |
| `get_config_history` | Its revisions, with who requested and approved each and how its rollout went |
| `diff_configs` | The difference between two revisions or two collectors, compared by meaning |
| `find_drift` | The distinct configurations under a selector and how many collectors run each |
| `list_changes`, `get_change` | The audit and change requests; one change with what approving it would do now |
| `plan_config_for_selector` | What assigning a configuration to a selector would change, without changing anything |

## Change

These follow your organisation's approval rule.

| Tool | What it does |
| --- | --- |
| `propose_config_for_selector` | Assign a full configuration to every collector a selector matches |
| `propose_patch` | Add or remove a log, metric or span filter on matching collectors |
| `propose_rollback` | Put a collector back on an earlier revision |
| `withdraw_change` | Withdraw a pending change request you made |

There are no tools to approve, reject, restart or change settings.
