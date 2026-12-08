---
title: Data exports
sidebar_label: Data exports
description:
  Export query results from Scout as CSV, TSV, JSON or a PNG chart. Start
  an export job, wait for it, and download the files through short-lived
  links.
keywords:
  - scout data export
  - export traces csv
  - export logs api
  - export metrics json
  - observability report export
  - presigned download link
---

# Data exports

The export endpoints run one aggregate query over your traces, logs or
metrics and write the result to files you download: CSV, TSV, JSON, and
optionally a PNG chart. Use them for reports that need more than a single
API response can hold, such as the latency of every service across a
six-hour load test.

An export is a job, not a request that returns the data directly:

```text
POST /exports  ->  GET /exports/{id}?wait=20  ->  download files[].url
```

1. **Start** the export. The query is checked before anything runs, so a
   mistake in it fails here with a `422`, not later.
2. **Poll** its status until it is `succeeded` or `failed`. Pass `wait` to
   hold the request open until the export finishes.
3. **Download** each file from its link. Links last 15 minutes; fetch the
   export again for fresh ones.

## Before you start

Exports need two things the rest of the API does not.

- **The Data Export role.** The **Scout Read** role does not include it.
  Ask your Scout administrator or base14 support to grant it to the users
  or the API key that will run exports.
- **Exports enabled for your organization.** Until they are, every export
  endpoint returns `404` with the code `not_enabled`.

Paths are relative to your API base URL, as on every other endpoint (see
[Conventions](./conventions.md#base-url)). The token must come from your
own organization: a token issued for another organization gets `403`,
even if it holds the role.

## Start an export

```bash
curl -s -X POST "$SCOUT_API_URL/api/v1/exports" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
        "source": {
          "type": "query",
          "query": {
            "name": "checkout-latency",
            "dataset": "traces",
            "calculations": [{"op": "P95", "column": "duration_ms"}],
            "filters": [{"column": "kind", "op": "=", "value": "Server"}],
            "breakdowns": ["service.name"],
            "granularity": 60,
            "limit": 10
          }
        },
        "time": {
          "from": "2026-11-25T10:00:00Z",
          "to": "2026-11-25T16:00:00Z",
          "timezone": "Asia/Kolkata"
        },
        "formats": ["csv", "png"],
        "idempotency_key": "loadtest-42-latency"
      }'
```

That query gives the 95th percentile server-span latency, per minute, for
the ten services with the highest p95 over the window.

| Field | Required | Description |
| --- | --- | --- |
| `source.type` | Yes | Always `"query"` |
| `source.query` | Yes | The query. See [The query](#the-query) |
| `time.from`, `time.to` | Yes | RFC3339 timestamps. `from` is inclusive, `to` exclusive |
| `time.timezone` | No | IANA name, such as `Europe/London`. Used for timestamps in the files, for the chart's axis, and for where time buckets start. Default `UTC` |
| `formats` | No | Any of `csv`, `tsv`, `json`, `png`. Default `["csv"]` |
| `idempotency_key` | No | 1 to 64 letters, digits, `.`, `-` or `_`. See [Retrying safely](#retrying-safely) |

An optional `environment` query parameter limits the export to one
deployment environment, for example `?environment=production`.

The response is `202` with the export in status `queued`:

```json
{
  "id": "exp-acme-5002f3fbc4c86f69-20261125-loadtest-42-latency",
  "name": "checkout-latency",
  "dataset": "traces",
  "source_type": "query",
  "status": "queued",
  "formats": ["csv", "png"],
  "time": {
    "from": "2026-11-25T10:00:00.000Z",
    "to": "2026-11-25T16:00:00.000Z",
    "timezone": "Asia/Kolkata"
  },
  "created_at": "2026-11-25T16:05:12.031Z",
  "updated_at": "2026-11-25T16:05:12.031Z",
  "expires_at": "2026-12-02T16:05:12.031Z",
  "notes": [],
  "files": []
}
```

Treat `id` as opaque.

## Get the result

```bash
curl -s "$SCOUT_API_URL/api/v1/exports/$EXPORT_ID?wait=20" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

`wait` is a number of seconds, up to 20. The response comes back as soon
as the export finishes, or when the wait runs out. Without `wait`, the
current status returns at once.

| Status | Meaning |
| --- | --- |
| `queued` | Accepted, not started yet |
| `running` | The query is running or the files are being written |
| `succeeded` | Finished. `files` holds the download links |
| `failed` | Finished without files. `error` says why |

Once the export has succeeded, each entry in `files` carries a link:

```json
{
  "status": "succeeded",
  "notes": [],
  "files": [
    {
      "name": "checkout-latency.csv",
      "format": "csv",
      "bytes": 48213,
      "rows": 3600,
      "url": "https://...",
      "url_expires_at": "2026-11-25T16:21:40.000Z"
    },
    {
      "name": "checkout-latency.png",
      "format": "png",
      "bytes": 71541,
      "url": "https://...",
      "url_expires_at": "2026-11-25T16:21:40.000Z"
    }
  ]
}
```

Download with a plain `GET` and no `Authorization` header; the link
carries its own signature. Every call to `GET /exports/{id}` returns new
links, so fetch the export again rather than storing a link.

A small export usually finishes within seconds, so a short loop is
enough:

```bash
while :; do
  EXPORT=$(curl -s "$SCOUT_API_URL/api/v1/exports/$EXPORT_ID?wait=20" \
    -H "Authorization: Bearer $ACCESS_TOKEN")
  STATUS=$(echo "$EXPORT" | jq -r .status)
  case "$STATUS" in succeeded|failed) break ;; esac
done

echo "$EXPORT" | jq -r '.files[] | "\(.name) \(.url)"' |
  while read -r NAME URL; do curl -s -o "$NAME" "$URL"; done
```

Only the person or API key that started an export can read it. Anyone
else gets `404`, as for an id that does not exist.

## List your exports

```bash
curl -s "$SCOUT_API_URL/api/v1/exports?limit=20" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

Returns your exports that have not expired, newest first, without links.
Pass `status` to show only one status, and `next_cursor` from the
response as `cursor` for the next page. `limit` is 1 to 100, default 20.

## The query

A query names a dataset, what to calculate, and how to group and narrow
the rows. Only `dataset` is required; with nothing else it counts the
records in the window.

| Field | Description |
| --- | --- |
| `dataset` | `traces`, `logs` or `metrics` |
| `metric` | The metric name. Required for `metrics`, not allowed otherwise |
| `name` | Base name of the files: 1 to 64 lowercase letters, digits, `-` or `_`. Default `query` |
| `calculations` | What to compute for each group. Default `[{"op": "COUNT"}]` |
| `filters` | Conditions on records. Combined with AND unless `filter_combination` is `OR` |
| `breakdowns` | Columns to group by |
| `havings` | Conditions on a group's calculated values |
| `orders` | How to sort and rank the groups |
| `granularity` | Bucket size in seconds, at least 10. Omit it for one row per group over the whole window |
| `limit` | How many groups to keep, 1 to 10,000. Default 1,000 |

Unknown fields inside `source` are rejected rather than ignored, so a
misspelled query field fails with `400` instead of quietly changing the
result.

### Columns

Each dataset has a fixed set of columns, plus the attributes on its
records.

| Dataset | Columns | Attributes |
| --- | --- | --- |
| `traces` | `service.name`, `name`, `kind`, `status_code`, `status_message`, `duration_ms`, `trace_id`, `span_id`, `parent_span_id` | `resource.<key>`, `span.<key>` |
| `logs` | `service.name`, `severity`, `severity_number`, `body`, `trace_id`, `span_id` | `resource.<key>`, `log.<key>` |
| `metrics` | `service.name`, `value` | `resource.<key>`, `attr.<key>` |

All three datasets also have `environment`, the deployment environment.

`duration_ms`, `severity_number` and `value` are numbers; the other fixed
columns are text. Attribute values are stored as text. A numeric
calculation or comparison on an attribute reads it as a number and skips
values that are not numbers.

For example, `span.http.route` is the span attribute `http.route`, and
`resource.k8s.namespace.name` is the resource attribute
`k8s.namespace.name`.

### Calculations

| `op` | `column` | Result |
| --- | --- | --- |
| `COUNT` | None | Number of records |
| `COUNT_DISTINCT` | Any | Number of distinct values |
| `SUM`, `AVG`, `MIN`, `MAX` | Numeric | As named |
| `P50`, `P75`, `P90`, `P95`, `P99` | Numeric | Percentile |
| `RATE` | None | Per second, per bucket. Needs a `granularity` |

On `metrics`, `RATE` is the sum of the values per second, and it is not
defined for gauges.

In the files, each calculation is a column named after it: `COUNT`,
`P95(duration_ms)`.

### Filters

```json
{"column": "span.http.status_code", "op": ">=", "value": 500}
```

| `op` | `value` |
| --- | --- |
| `=`, `!=` | A string, number or boolean |
| `>`, `>=`, `<`, `<=` | A number |
| `in`, `not-in` | An array of 1 to 100 values |
| `contains`, `does-not-contain`, `starts-with` | A string. Text columns only |
| `exists`, `does-not-exist` | None. Attributes and text columns |

On a text column, `exists` means not empty.

### Grouping, ranking and time buckets

`breakdowns` groups by one or more columns, and `limit` keeps the top
groups. Groups are ranked by `orders`, or by the first calculation,
highest first, if you give none:

```json
"orders": [{"op": "P95", "column": "duration_ms", "order": "descending"}]
```

To sort by a breakdown instead, give only `column` and `order`. `havings`
drops groups by a calculated value, and must name one of the query's
calculations:

```json
"havings": [{"calculate_op": "COUNT", "op": ">", "value": 100}]
```

With `granularity`, each row is one time bucket of one group, with a
`time` column first. `limit` then picks the top groups over the whole
window, and every bucket is reported for those groups. Two caps apply:

- At most 1,500 buckets over the window. A 24-hour window needs a
  granularity of at least 60 seconds.
- At most 500,000 rows: `limit` × buckets. Above that the request fails
  with `too_many_rows`. Lower `limit` or raise `granularity`.

### Metrics

Name the metric in `metric`. Gauges and delta sums are supported.
Cumulative sums are refused with `unsupported_temporality`, and a metric
with no gauge or sum data in the window is refused with `invalid_query`.

```json
{
  "dataset": "metrics",
  "metric": "http.server.request.count",
  "calculations": [{"op": "RATE"}],
  "breakdowns": ["service.name"],
  "granularity": 60
}
```

## The files

| Format | Contents |
| --- | --- |
| `csv` | A header row, then one row per result row |
| `tsv` | The same, tab-separated. Tabs, newlines and backslashes in values are escaped as `\t`, `\n` and `\\` |
| `json` | `{"columns": [{"name", "type"}], "rows": [[...]], "truncated": false}` |
| `png` | A chart. See below |

The columns are `time` (with a granularity), then each breakdown, then
each calculation. Times use the export's timezone, such as
`2026-11-25T15:31:00.000+05:30`. Breakdown values are text even when the
column is numeric.

The chart is a single number when the query has no granularity, no
breakdowns and at most one calculation. Anything else is a time series,
showing at most 20 series; the files still have all of them. A query
without a granularity gets a suitable bucket size for its chart.

### Size limits

Each file holds at most 500,000 rows and 64 MiB. A result that is larger
is cut, and every file is cut at the same row. When that happens the
file has `"truncated": true` and the export's `notes` say so. Narrow the
time range, add filters, or lower `limit` to get the whole result.

## Limits

| Limit | Default |
| --- | --- |
| Longest time range, traces and logs | 7 days |
| Longest time range, metrics | 31 days |
| Exports running at once | 2 per organization, 1 per user or API key |
| Query time | 25 seconds per query |
| Download link lifetime | 15 minutes |
| Export lifetime | 7 days, then `GET` returns `410` |

Starting an export while you already have one running returns `429`.
Wait for the running export to finish and try again.

## Retrying safely

A network error after `POST` leaves you not knowing whether the export
started. Send an `idempotency_key` and retry with the same body:

- The same key and the same body, on the same UTC day, returns `200` with
  the export that already exists instead of starting another one.
- The same key with a different body returns `409`.

Keys are scoped to you and to the UTC day, so a key such as
`loadtest-42-latency` can be reused for tomorrow's run.

## Errors

Export errors carry a `path` field, the JSON path of the field at fault:

```json
{
  "code": "invalid_query",
  "message": "P95 needs a column",
  "path": "source.query.calculations[0].column"
}
```

Unlike the rest of the API, `code` here is always a lowercase identifier,
so you can branch on it.

| Status | `code` | Meaning |
| --- | --- | --- |
| `400` | `invalid_request` | Malformed body, an unknown field, a bad `limit`, `status` or `cursor` |
| `400` | `invalid_idempotency_key` | The key does not match the allowed characters |
| `403` | `forbidden` | Missing role, or a token from another organization |
| `404` | `not_enabled` | Exports are not enabled for your organization |
| `404` | `export_not_found` | No export with this id that you started |
| `409` | `idempotency_conflict` | The key was used today with a different body |
| `410` | `export_expired` | The export is older than 7 days |
| `422` | `invalid_query` | The query is not valid. `path` names the field |
| `422` | `unsupported_temporality` | The metric is a cumulative sum |
| `422` | `too_many_rows` | Groups × buckets is above 500,000 |
| `422` | `invalid_range`, `range_too_long` | `to` is not after `from`, or the range is too long for the dataset |
| `422` | `invalid_timezone`, `invalid_formats` | An unknown timezone or format |
| `429` | `too_many_exports` | Too many exports running. Retry when one finishes |

An export that fails while it runs has `status: "failed"` and an `error`
with one of these codes:

| `error.code` | Meaning | What to do |
| --- | --- | --- |
| `query_timeout` | The query took longer than allowed | Narrow the range, add filters, or raise `granularity` |
| `query_failed` | The query could not run | Check the query. Retrying unchanged will not help |
| `render_failed` | The chart could not be drawn | Retry without `png` |
| `export_timeout`, `export_failed` | The export stopped before finishing | Start it again. If it keeps failing, contact support |

## FAQ

### Why does my export return 403 when my key works on other endpoints?

Exports need the Data Export role, which the Scout Read role does not
include. Ask your Scout administrator or base14 support to grant it to
the user or API key. A token from a different organization is also
refused with `403`.

### Why did my download link stop working?

Links last 15 minutes. Call `GET /exports/{id}` again for fresh links;
the files stay available for 7 days after the export was started.

### Can I export raw spans or log lines?

No. An export is always an aggregate: calculations over groups, with or
without time buckets. To read individual records, use
[`/telemetry/traces`](./reference/list-traces.api.mdx) and
[`/telemetry/logs`](./reference/query-logs.api.mdx).

### How do I export more than seven days of traces?

Start one export per week of the range and join the files. The 7-day
range limit is per export.
