---
title: Trace Details, Views, and Actions in traceX
sidebar_label: Trace Details and Actions
sidebar_position: 3
description:
  Inspect distributed traces in traceX with waterfall, flame, breakdown, and map
  views, log and Evals links, xplain comparisons, Capo span filters, and
  shortcuts.
keywords:
  [
    tracex waterfall,
    trace flame graph,
    span breakdown treemap,
    trace service map,
    span details,
    view logs tracex,
    open in evals,
    tracex xplain,
    stop collecting spans,
    tracex keyboard shortcuts,
    base14 scout,
  ]
---

# Trace Details, Views, and Actions in traceX

Clicking any trace opens the trace detail workspace, where you can inspect the
same request as a waterfall, flame chart, self-time breakdown, or interactive
service and span map, jump to correlated logs or Evals, compare spans with
xplain, and drop noisy spans at the collector.

![Trace Details](/img/tracex/trace-details-view.png)

---

## Trace Summary and Minimap

Every open trace opens with two overview strips above the visualization tabs:

- **Summary bar**: Displays Root Service, Root Span, Total Duration, Spans
  count, Services count, Errors count, and the trace Time Range with a one-click
  copy button.
- **Interactive minimap**: Plots every span across time and nesting depth, with
  error spans highlighted in red. Click anywhere on the minimap to jump to the
  nearest span, drag horizontally to focus the waterfall on a specific slice of
  the trace, or double-click to reset the zoom.

---

## Trace Views

Switch between visualization tabs using the tab bar or keys `1` through `4`:

### Detailed (Waterfall)

Press `1` for the hierarchical span waterfall. Each row shows the service color,
a boundary icon indicating the kind of work (Inbound request, Outbound request,
Database query, Message published, Message consumed, or RPC call), span name,
and horizontal timing bar.

Use the **Waterfall Filter Bar** above the tree to focus large traces:

- **Filter spans** (`f`): Type text to match span names or services.
- **Span type chips**: Click any type chip (with its span count) to isolate
  specific boundary types such as database queries or outbound HTTP calls.
- **Errors only** (`e`): Show only failing spans together with dimmed ancestor
  context spans so you can see the call path that led to each failure.
- **Clear** (`c`): Remove all in-trace span filters.

Click any span row (or use `j` / `k` and `o`) to collapse or expand child spans
and open the Span Details sidebar.

### Flame

Press `2` for the icicle/flame chart. Each frame represents one span, with real
elapsed time along the horizontal axis, call nesting depth from top to bottom,
service color coding, and errors highlighted in red. Click a frame to zoom into
its subtree and follow the ancestry breadcrumb trail back out.

### Breakdown

Press `3` for a nested treemap of self time grouped by service and split by
span type (Inbound request, Outbound request, Database query, Message published,
Message consumed, RPC call, and Internal work). Outer tile area shows which
service spent the trace's time, and inner tiles show what kind of work consumed
it.

### Map

Press `4` for the interactive graph view of the trace:

![Service Flow](/img/tracex/service-flowchart.png)

- Switch between **Service Map** (service-to-service call counts, errors, and
  durations) and **Span Flow** (operation-to-operation call graph, optionally
  focused on a single service).
- Single-service traces with no cross-service calls automatically switch to
  **Span Flow** so you still see internal operation relationships.

---

## Span Details

Select any span to open the resizable **Span Details** panel on the right (on
phones, it opens full-width below the waterfall).

### Attributes Tab

- **Span Info**: Lists `service.name`, `span.name`, `span.kind`, `status`,
  `duration`, `span.id`, and `status.message` (when present) with one-click
  copy.
- **Attributes list**: Searchable list of Resource and Span attributes with
  **Filter Fields**. SQL statements (`db.query.text`, `db.statement`) and
  GraphQL documents (`graphql.document`) render with syntax highlighting.
- **Resource attribute links**: Linked resource attribute values jump directly
  to related views in Scout or Grafana (such as APM, metricX, k8X, or
  dashboards), carrying over the time range automatically (or a 5-, 10-, or
  15-minute window centered on the span for metricX).
- Hover over any attribute to copy its value or add it to your active traceX
  filters.

### Span Events and Links Tabs

- **Span Events**: Lists timestamped events recorded on the span (such as
  exception stack traces) with **Expand All** and **Collapse All** controls.
- **Links**: Lists OpenTelemetry span links to related traces so you can jump
  across asynchronous or batch boundaries.

---

## Correlated Logs and Evals

Inside the **Attributes** tab of Span Details, two integration links connect
spans to related Scout apps:

- **View Logs**: Opens [logX](../logx/index.md) filtered to the span's
  `TraceId`, service, environment, and a 14-minute window centered on the
  span's timestamp (7 minutes before and after). A plain click opens logX in
  place; Cmd-click or Ctrl-click opens it in a new tab.
- **Open in Evals**: Appears automatically on LLM and AI agent spans carrying
  OpenTelemetry GenAI attributes (`gen_ai.*`), opening the trace directly in
  base14 Evals for inspection and scoring.

---

## Comparing Spans with xplain

Click **xplain** beside **Clear all** in the Active Filters row (or press `w`)
to explain what distinguishes a subset of spans from the rest:

- **From filters**: Add at least one attribute, status, or duration filter and
  open **xplain** to compare matching spans against the remaining spans in the
  same service, environment, and time range.
- **From the Duration Heatmap**: Drag a box around a latency spike or slow band
  on the heatmap and open **xplain** to compare the spans inside the box
  against the rest of the heatmap.

Review the ranked attribute cards showing which resource attributes, span
attributes, or trace fields differ most between the two groups, and click any
value to include or exclude it in traceX. xplain respects RBAC service
restrictions and persists its open state in the URL (`xplain=1`).

---

## Stop Collecting Spans (needs Capo)

When your deployment uses Capo, the Scout OpenTelemetry Collector control
plane, you can stop collecting noisy spans (such as repetitive health checks)
directly from a span's details:

1. Open a trace, select the span you want to drop, and click **Stop
   collecting** in the **Span Details** header.
2. Review the pre-selected match criteria. By default, traceX checks the span
   name, span kind, **Only from `<service>`**, **Only when it starts a trace**
   (for root spans), and **Keep spans that are errors** so failing requests are
   still captured.
3. Optionally expand **Narrow by attributes** to require specific span
   attributes, resource attributes, or instrumentation scope. Each checked
   condition narrows the rule.
4. Review the plain-language summary, the count of matching spans from the last
   hour, and any warnings (for example, child spans below this one will still
   be collected without it as their parent, or unchecking the service/span name
   widens the rule).
5. Click **Stop collecting** to push the rule to matching collectors.

Already stored spans are unaffected; new matching spans stop reaching traceX
and the service map within a minute. If your organization has turned on
[Collector Change Approval](../../operate/collector-change-approval.md),
traceX displays a pending change ID for an account admin to approve in
**Collectors > Change requests**, and the audit log records who requested the
change.

---

## Keyboard Shortcuts

Press `?` anywhere outside an input field to open or close the shortcuts dialog
(`Esc` also closes it). traceX provides two shortcut scopes depending on
whether you are viewing the traces list or an open trace.

### Traces List Shortcuts

| Key | Action |
| --- | ------ |
| `/` | Focus the search box |
| `j` / `k` | Select the next or previous trace |
| `o` | Open the selected trace |
| `r` | Refresh |
| `t` | Switch between Traces and Spans mode |
| `s` | Sort by start time (press again to reverse) |
| `d` | Sort by duration (press again to reverse) |
| `m` | Load more results |
| `e` | Edit a filter chip, then press its number (`Esc` cancels) |
| `x` | Remove a filter chip, then press its number (`Esc` cancels) |
| `c` | Clear all filters and the Span selection |
| `w` | Open xplain to compare the selection against the rest |
| `[` | Collapse or expand the filter sidebar |
| `?` | Show or hide the shortcuts list |

### Trace Detail View Shortcuts

| Key | Action |
| --- | ------ |
| `1` / `2` / `3` / `4` | Switch between Detailed, Flame, Breakdown, and Map views |
| `j` / `k` | Select the next or previous span |
| `o` | Collapse or expand the selected span |
| `f` | Focus the span filter box |
| `e` | Toggle Errors only |
| `c` | Clear in-trace span filters |
| `Esc` | Return to the traces list |
| `?` | Show or hide the shortcuts list |

---

## FAQ

### Does Stop collecting remove spans that are already stored?

No, **Stop collecting** instructs your OpenTelemetry Collectors (via Capo) to
drop matching spans before ingestion. Previously stored spans remain untouched,
and new matching spans stop arriving within a minute of applying or approving
the rule.

### What happens to child spans if I stop collecting a parent span?

Child spans below the dropped span are still collected unless they also match a
drop rule, appearing without the dropped span as their parent. The **Stop
collecting** dialog tells you how many descendant spans exist in the current
trace before you apply the rule.

### When does the Open in Evals link appear on a span?

**Open in Evals** appears in Span Details whenever a span carries OpenTelemetry
GenAI attributes (`gen_ai.*`), such as model calls, agent steps, or tool
invocations. Clicking it opens the same trace in base14 Evals.

### How does xplain work with a heatmap selection?

When you drag a box on the Duration Heatmap and press `w` (or click **xplain**),
traceX compares the spans inside that time-and-duration box against the rest of
the heatmap before the drag, ranking the attributes that best explain the
outliers.

---

## Related Guides

- [traceX Overview](./index.md) - Scope, duration heatmap, and browsing traces
  and spans
- [Search and Filtering](./search-and-filtering.md) - Attribute queries,
  boolean operators, duration filters, wildcards, and sidebar facets
- [logX](../logx/index.md) - Correlated OpenTelemetry logs opened from View Logs
- [Collector Change Approval](../../operate/collector-change-approval.md) -
  Require admin approval before Capo collector filter rules take effect
- [Send AI Agent Traces to base14
  Evals](../../guides/ai-observability/send-agent-traces-to-evals.md) -
  Instrument LLM and agent traces that open in Evals
