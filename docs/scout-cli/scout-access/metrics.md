---
title: scout metrics
sidebar_label: metrics
sidebar_position: 7
description:
  Query service metrics from the Scout platform. List metric names and types,
  or read a metric's values over time with filters and grouping.
keywords:
  - scout metrics
  - metric query
  - opentelemetry metrics
  - scout cli metrics
  - service metrics
  - metric values
---

# scout metrics

Query metrics for a specific service from the Scout platform.
`scout metrics <SERVICE>` lists metric names, types, descriptions, and when
they were first and last seen. [`scout metrics data`](#scout-metrics-data)
returns a metric's values over time.

![scout metrics demo](/img/scout-cli/06-metrics.gif)

## Usage

```bash
scout metrics <SERVICE> [flags]
scout metrics data --svc <SERVICE> --metric <NAME> [flags]
```

## Arguments

| Argument | Type | Description |
|----------|------|-------------|
| `SERVICE` | string | *(required)* Service name to query metrics for |

## Flags

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--since` | duration | `1h` | Time window (max: 1 hour). Conflicts with `--start` |
| `--start` | RFC 3339 | — | Start time. Conflicts with `--since` |
| `--end` | RFC 3339 | — | End time. Requires `--start` |
| `--type` | string | — | Filter by metric type (e.g., `counter`, `gauge`, `histogram`) |
| `--search` | string | — | Filter metrics by name substring (case-insensitive) |
| `--wide` | bool | `false` | Show full descriptions without truncation |
| `--raw` | bool | `false` | Output JSON |
| `--environment <ENV>` | string | — | Restrict to metrics emitted by services tagged with this `environment` resource attribute (e.g. `production`, `staging`). Services without the tag return no metrics. |

## Examples

List all metrics for a service:

```bash
scout metrics payment-service
```

Filter by metric type:

```bash
scout metrics payment-service --type histogram
```

Search by metric name:

```bash
scout metrics payment-service --search latency
```

Combine type and search filters:

```bash
scout metrics payment-service --type counter --search request
```

Show full descriptions:

```bash
scout metrics payment-service --wide
```

Restrict to a specific deployment environment:

```bash
scout metrics payment-service --environment production
```

Output as JSON:

```bash
scout metrics payment-service --raw
```

:::note
The maximum time range is 1 hour. Metrics are sorted alphabetically by name in
the default output.
:::

## scout metrics data

Read a metric's values over time, aggregated into time buckets. Find the metric
name with `scout metrics <SERVICE> --search` first.

```bash
scout metrics data --svc <SERVICE> --metric <NAME> [flags]
```

### Flags

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--svc` | string | — | *(required)* Service name. Alias: `--service` |
| `--metric` | string | — | *(required)* Metric name |
| `--since` | duration | `1h` | Time window (max: 1 hour). Conflicts with `--start` |
| `--start` | RFC 3339 | — | Start time. Conflicts with `--since` |
| `--end` | RFC 3339 | — | End time. Requires `--start` |
| `--env` | string | — | Restrict to telemetry from this deployment environment (exact match). Alias: `--environment` |
| `--group-by` | string | — | Return one series per value of this metric attribute. Repeatable |
| `--interval` | string | chosen from the window | Bucket size: `1m`, `5m` or `15m` |
| `--limit` | integer | `1000` | Maximum number of data points (max: 5000) |
| `--attr` | KEY=VALUE | — | Filter by metric attribute. Repeatable |
| `--resource` | KEY=VALUE | — | Filter by resource attribute. Repeatable |
| `--raw` | bool | `false` | Output JSON |

Repeat a key in `--attr` or `--resource` to match any of its values; different
keys must all match.

### Output

The header shows the service, the metric with its type and unit, the time
window and the bucket interval. Each group gets its own table, labeled with its
`--group-by` values, or `(all)` when the query is not grouped:

| Column | Description |
|--------|-------------|
| `BUCKET (UTC)` | Start of the time bucket |
| `AVG`, `MIN`, `MAX` | Average, minimum and maximum value in the bucket |
| `SAMPLES` | Number of data points in the bucket |
| `COUNT`, `SUM` | Total count and sum, for histograms and summaries only |

When the result reaches `--limit`, a note under the tables says more data is
available. Narrow the window, add filters, or raise `--limit`.

With `--raw`, the API response is printed as JSON: `metric_name`,
`metric_type`, `unit`, `aggregate_interval`, `series` (each with `group` and
`data_points`), `count` and `has_more`.

### Examples

Request duration over the last 30 minutes, one series per route:

```bash
scout metrics data --svc payment-service --metric http.server.request.duration \
  --since 30m --group-by http.route
```

Only `GET` requests in production, in 5-minute buckets:

```bash
scout metrics data --svc payment-service --metric http.server.request.duration \
  --env production --attr http.request.method=GET --interval 5m
```

An explicit window, as JSON:

```bash
scout metrics data --svc payment-service --metric process.cpu.utilization \
  --start 2026-12-18T10:00:00Z --end 2026-12-18T10:45:00Z --raw
```

:::note
The maximum time range is 1 hour. `data` is a subcommand, so a service named
`data` is listed with `scout metrics -- data`.
:::

## See Also

- [logs](./logs.md) — query service logs
- [traces](./traces.md) — query distributed traces
- [alerts](./alerts.md) — query alert history
