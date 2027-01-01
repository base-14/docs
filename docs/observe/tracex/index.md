---
title: base14 Scout traceX
sidebar_label: Overview
sidebar_position: 1
description:
  Explore distributed OpenTelemetry traces with traceX in base14 Scout. Analyze
  latency heatmaps, trace waterfalls, flame graphs, breakdowns, and service maps.
keywords:
  [
    tracex,
    trace explorer,
    opentelemetry traces,
    distributed tracing,
    otel traces,
    latency heatmap,
    trace waterfall,
    flame graph,
    span analysis,
    base14,
    scout,
  ]
---

# traceX

traceX is the OpenTelemetry distributed trace explorer built into base14 Scout.
It queries traces stored in the Scout Telemetry Data Lake and integrates with
logX, APM, metricX, Evals, and Capo so you can isolate slow or failing requests,
inspect end-to-end execution, jump to correlated logs or evaluations, and drop
noisy spans from one place.

![traceX Overview](/img/tracex/overview.png)

---

## Pages at a Glance

| Page | What it covers |
| ---- | -------------- |
| [Overview](./index.md) | Interface layout, scope and time range, duration heatmap, and the traces and spans table |
| [Search and Filtering](./search-and-filtering.md) | Attribute queries, trace ID lookup, boolean operators, duration filters, wildcards, sidebar facets, and filter chips |
| [Trace Details and Actions](./trace-details-and-actions.md) | Waterfall, flame, breakdown, and map views, span details, logX and Evals links, xplain comparisons, collector span filtering, and keyboard shortcuts |

---

## Interface Overview

The traceX workspace is organized into six areas:

| Section | Description |
| ------- | ----------- |
| **Topbar** | Environment group switch, Service, Env, and Span multi-select dropdowns, time range and timezone picker, and manual refresh |
| **Filter Sidebar** | Collapsible panel with a Span Duration slider, Span Status quick filter, Resource Attributes, Span Attributes, Event Attributes, and Trace Fields |
| **Active Filters** | Chips for active service, environment, span, duration, attribute, and composite expression filters, plus Clear all and xplain |
| **Search Bar** | Unified input for attribute queries, boolean expressions, duration predicates, and direct Trace ID lookup |
| **Duration Heatmap** | Latency distribution over time with two-dimensional drag selection for time and duration windows |
| **Traces Table** | Paginated table toggling between Traces and Spans views, opening the full trace detail workspace on click |

On screens narrower than 768 pixels, traceX switches to a compact phone layout.
The filter sidebar collapses into a floating **Filters** drawer, table rows
stack into cards, the trace summary renders as a two-column grid, and span
details appear full-width below the waterfall.

---

## Select Scope and Time Range

1. If the environment group switch (**Production** / **Non Production**) is
   shown in the top-left, choose the group you want to query.
2. Open the **Service** dropdown to select one or more services active in the
   selected time range. You can also type custom values or prefix wildcards
   such as `checkout*`.
3. Open the **Env** dropdown to filter by one or more environments.
4. Open the **Span** dropdown to include or exclude specific operations.
5. Choose a range and timezone in the time picker, then click the refresh icon
   whenever you want fresh results.

Active **Service**, **Env**, and **Span** selections appear as chips in the
Active Filters row so every condition narrowing the query is visible together.
Click any selector chip to reopen its dropdown, or click its `x` to reset it to
**All**.

Time picker controls let you shift the window backward or forward and zoom out.
Moving or zooming converts a relative range into fixed timestamps in the URL so
shared links reproduce the exact window. Changing the timezone updates
timestamps in the table, sidebar, and trace details in 24-hour format without
re-running queries.

---

## Duration Heatmap

The heatmap plots span duration buckets over time, with color intensity showing
how many spans fell into each bucket:

![Heatmap](/img/tracex/heatmap.png)

- **X-axis**: Time across the selected window.
- **Y-axis**: Span duration buckets.
- **Color intensity**: Frequency of spans in that time and duration bucket.

Drag a rectangle across any region of the heatmap (with a mouse or a finger on
touch screens) to narrow both the time range and the duration band in a single
gesture. traceX updates the time picker, adds a duration window chip to Active
Filters, and scopes the table to those spans.

After dragging a box around a latency spike or outlier band, click **xplain**
(or press `w`) to compare the spans inside the box against the rest of the
heatmap.

---

## Browse Traces and Spans

The table below the heatmap supports two modes. Switch between **Traces** and
**Spans** using the mode toggle (or press `t`):

- **Traces mode** shows one entry per trace so you can scan top-level requests.
- **Spans mode** lists individual spans matching your filters so you can inspect
  specific downstream calls, database queries, or errors directly.

Each row displays:

| Column | Description |
| ------ | ----------- |
| **Timestamp** | Start time in the selected timezone (24-hour format) |
| **Trace ID** | OpenTelemetry trace identifier |
| **Service** | Service name with its color indicator |
| **Span** | Operation name |
| **Duration** | Total span duration |
| **Kind** | OpenTelemetry span kind (`Server`, `Client`, `Internal`, `Producer`, or `Consumer`) |
| **Status** | HTTP status code or span error badge (highlights span errors even behind a 2xx response) |

Click the **Start Time** or **Duration** column sort buttons (or press `s` /
`d`) to change sort order; press again to reverse direction. Click **Load
more** (or press `m`) at the bottom of the table to load additional results,
and click any row (or press `o` with a row selected) to open the full
[trace details view](./trace-details-and-actions.md).

---

## FAQ

### What is the difference between Traces mode and Spans mode in the table?

Traces mode groups results by trace so each row represents one end-to-end
request, while Spans mode lists every individual span that matches your active
filters. Press `t` to switch between the two views without losing your filters.

### How do I zoom into slow outlier spans on the heatmap?

Click and drag (or touch and drag on mobile) a box around the slow band on the
Duration Heatmap. traceX narrows the time range to the horizontal span of your
box and adds a duration window filter matching its vertical bounds.

### Why does traceX ask me to select a service and environment for longer ranges?

Longer time ranges require both a **Service** and an **Env** selection so
queries can focus on specific services instead of scanning every span in the
window. Select one or more services and environments in the topbar, then retry
your range.

### Does changing the timezone re-run my trace query?

No, switching the timezone in the time picker only reformats timestamps across
the table, sidebar, and open trace details. Your loaded traces and filters stay
intact.

---

## Related Guides

- [Search and Filtering](./search-and-filtering.md) - Attribute search, boolean
  operators, duration filters, wildcards, and sidebar facets
- [Trace Details and Actions](./trace-details-and-actions.md) - Waterfall,
  flame, breakdown, and map views, logX and Evals links, xplain, and Capo
  filtering
- [logX](../logx/index.md) - Search and filter correlated OpenTelemetry logs
- [APM](../apm/index.md) - Service-level RED metrics, error groups, and
  drill-downs into traceX
