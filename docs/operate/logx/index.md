---
title: base14 Scout logX
sidebar_label: Overview
sidebar_position: 1
description:
  Explore and analyze OpenTelemetry logs with logX in base14 Scout. Search log
  bodies, filter attributes, inspect JSON payloads, and correlate with traces.
keywords:
  [
    logx,
    log explorer,
    opentelemetry logs,
    grafana logs,
    log analysis,
    otel logs,
    log volume timeline,
    json log viewer,
    base14,
    scout,
    scout telemetry,
  ]
---

# logX

logX is the OpenTelemetry log explorer built into base14 Scout. It queries logs
stored in the Scout Telemetry Data Lake and integrates with traceX, APM,
metricX, and your OpenTelemetry Collector control plane so you can search,
filter, compare, alert on, and clean up log streams from one place.

![logX Overview](/img/logX/logx-overview.png)

---

## Pages at a Glance

| Page | What it covers |
| ---- | -------------- |
| [Overview](./index.md) | Interface layout, scope and time range, volume chart, log table, and expanded details |
| [Search and Filtering](./search-and-filtering.md) | Text and regex search, boolean operators, multi-value lists, prefix wildcards, sidebar facets, and filter chips |
| [Analysis and Actions](./analysis-and-actions.md) | Extra columns, log permalinks, trace and resource links, xplain comparisons, alerts, collector drop rules, PII redaction, and keyboard shortcuts |

---

## Interface Overview

The logX workspace is organized into six areas:

| Section | Description |
| ------- | ----------- |
| **Topbar** | Optional environment group switch, Service and Env multi-select dropdowns, time range and timezone picker, and manual refresh |
| **Filter Sidebar** | Collapsible panel with a pinned Severity filter, Resource Attributes, Log Attributes, and Standard Columns |
| **Active Filters** | Chips for active service, environment, attribute, and composite expression filters, plus Clear all and xplain |
| **Search Bar** | Unified input for log body search, boolean expressions, regex mode, and key-value attribute filters |
| **Log Volume Timeline** | Stacked bar chart of matching log volume by service with total matching log count and click-and-drag zoom |
| **Log Viewer** | Paginated table of log rows with body wrapping, extra attribute columns, pinning, collector actions, and expandable details |

On screens narrower than 768 pixels, logX switches to a compact phone layout.
The filter sidebar collapses into a floating drawer, log rows stack metadata
above a full-width message, and desktop-only controls such as **Create alert**
stay hidden.

---

## Select Scope and Time Range

1. If the environment group switch (**Production** / **Non Production**) is
   shown in the top-left, choose the group you want to query.
2. Open the **Service** dropdown to select one or more services. The list shows
   services active in the selected time range. You can also type custom values
   or prefix wildcards such as `user*`.
3. Open the **Env** dropdown to filter by one or more environments.
4. Choose a range and timezone in the time picker, then click the refresh icon
   whenever you want fresh results.

Active **Service** and **Env** selections also appear as chips in the Active
Filters row so every condition narrowing the query is visible in one place.
Clicking a selector chip reopens its dropdown, and clicking its `x` resets that
selector to **All**.

Time picker controls also let you shift the window backward or forward and zoom
out. Moving or zooming converts a relative range into fixed timestamps in the
URL so links reproduce the exact window. Changing the timezone redraws timestamps
in the volume chart, log table, and sidebar without re-running queries.

---

## Log Volume Timeline

The bar chart above the log table plots matching log counts over time, stacked
by service:

- The total matching log count appears in the chart header and updates as data
  arrives.
- Click and drag across any interval on the chart to zoom into that time range.
- For wide time ranges, the newest interval paints first while older intervals
  backfill in parallel so you do not wait on a single long query. While older
  intervals load, the total displays a `+` suffix (for example, `12,400+ logs`)
  until backfill finishes.

---

## Browse and Inspect Logs

### Log Table Controls

Logs appear in reverse chronological order, 50 rows at a time by default:

- Each row displays a color-coded severity badge (`ERR`, `WRN`, `INFO`, `DBG`),
  timestamp in the selected timezone, service name, log body, and any
  [extra attribute columns](./analysis-and-actions.md#extra-columns) you added.
- Toggle **Wrap body** in the Log Viewer header to switch between single-line
  truncated rows and wrapped multi-line messages.
- Click **Load older logs** at the bottom of the list to fetch the next batch.
  The counter beside the button shows how many rows are loaded out of the total
  matching logs.

### Expanded Log Details

Click any log row (or press `o` with a row selected) to expand it:

- **Log Body** displays the full message when it is truncated in the table or
  formatted as JSON. Valid JSON bodies render as an interactive collapsible tree
  with syntax-colored values.
- **Trace Info** lists `TraceId` and `SpanId` with one-click copy buttons and an
  **Open trace details** link to traceX.
- **Resource Attributes** lists host, service, Kubernetes, and deployment
  attributes, including clickable
  [resource attribute links](./analysis-and-actions.md#resource-attribute-links)
  where available.
- **Log Attributes** lists event-specific and exception attributes when present.
- **Copy link** in the tab header copies a shareable permalink pinned to that
  specific log line.

![Log Details](/img/logX/logx-body-attributes.png)

Hover over any row in **Resource Attributes** or **Log Attributes** to include
or exclude that value in your query, or toggle the attribute as an extra table
column.

---

## FAQ

### Why does logX ask me to select a service and environment for longer ranges?

Longer time ranges require both a **Service** and an **Env** selection so
queries can focus on specific services instead of scanning all incoming logs.
Select one or more services and environments in the topbar, then retry your
range.

### What happens when I open a shared URL with a very long time range?

logX moves the start time forward to stay within the allowed query window
instead of failing with an error. Relative windows ending at `now` stay
relative, and fixed windows keep their end timestamp.

### Does changing the timezone re-run my log query?

No, switching the timezone in the time picker only reformats timestamps in the
volume chart, log rows, and sidebar header. Your loaded log rows and query
results stay intact.

---

## Related Guides

- [Search and Filtering](./search-and-filtering.md) - Boolean search, regex,
  wildcards, multi-value lists, and sidebar filters
- [Analysis and Actions](./analysis-and-actions.md) - Extra columns, permalinks,
  xplain, alerts, collector drop rules, and PII redaction
- [traceX](../tracex/index.md) - Inspect full distributed traces linked from
  log entries
- [Creating Alerts with LogX](../../guides/creating-alerts-with-logx.md) - Set
  up Grafana alert rules on log patterns
