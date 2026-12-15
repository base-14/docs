---
title: Search and Filter Traces in traceX
sidebar_label: Search and Filtering
sidebar_position: 2
description:
  Search and filter OpenTelemetry traces and spans in traceX using attribute
  queries, boolean operators, duration filters, wildcards, and the filter
  sidebar.
keywords:
  [
    tracex search,
    trace filtering,
    span attribute filter,
    boolean trace search,
    duration filter,
    trace id search,
    prefix wildcards,
    span status filter,
    base14 scout,
  ]
---

# Search and Filter Traces in traceX

traceX lets you narrow traces and spans from a unified search box, a faceted
filter sidebar, or attributes inside an open span. Every active filter appears
as a chip above the heatmap and stays synced to the URL for sharing.

---

## Search Bar

Press `/` anywhere outside an input to focus the search box.

### Filtering by Attributes, Trace Fields, and Duration

1. Start typing part of a resource attribute, span attribute, event attribute,
   trace field (such as `TraceId`, `SpanId`, `SpanKind`, or `StatusCode`), or
   `Duration`. The dropdown suggests matching keys from the active scope.
2. Pick a key (or type `key =`, `key !=`, `key >`, or `key <`). The dropdown
   loads distinct values for that key from the active time range.
3. Choose a value or type your own, then press Enter to apply the filter chip.
   Press Tab to complete a value without committing so you can keep chaining
   with `AND` or `OR`.

Key behaviors to know:

- **Direct Trace ID lookup**: Paste a Trace ID directly into the search box and
  press Enter to filter by that trace immediately, even with the suggestion
  dropdown closed.
- **Duration queries**: Filter `Duration` using `=`, `!=`, `>`, or `<` with a
  unit such as `250ms`, `1.5s`, or `2m` (supported units: `ns`, `us`, `ms`,
  `s`, `m`, `h`; a bare number defaults to milliseconds).
- **Numeric comparisons**: `>` and `<` are available on `Duration` and on
  attributes with numeric values.
- **Selector routing**: Filtering on `service.name`, `environment`, or
  `span.name` updates the corresponding topbar **Service**, **Env**, or
  **Span** selector directly instead of creating a duplicate chip. Selector
  keys cannot be combined inside an `OR` or `NOT` expression.

---

## Boolean Search

Combine multiple attribute, trace field, or duration predicates with `AND`,
`OR`, and `AND NOT`:

1. Type `and`, `or`, or `and not` in any case between two predicates, then
   press the space bar. traceX capitalizes and colors the keyword once you type
   the trailing space so you can verify the expression before pressing Enter.
2. Or pick `AND`, `OR`, or `AND NOT` from the suggestion dropdown. Operators
   are offered only where they fit so you cannot start a query with a dangling
   operator.

| You type | Meaning |
| -------- | ------- |
| `http.status_code = 500 or http.status_code = 503` | Spans matching either status code |
| `db.system = postgresql and duration > 500ms` | Slow PostgreSQL spans |
| `http.method = GET and not http.route = /health` | GET requests excluding `/health` |

Rules to keep in mind:

- Operator precedence is `NOT`, then `AND`, then `OR`, with no parentheses for
  grouping. Whenever an expression mixes `AND` and `OR`, the box displays an
  **Interpreted as** hint showing the exact grouping.
- Queries combining predicates with `AND`, `OR`, or `NOT` appear as a single
  composite expression chip in the Active Filters row.
- Wrap literal operator words inside quotes when you want to match the word
  itself rather than treat it as syntax.

---

## Prefix Wildcards

End an attribute or `service.name` value with `*` to match every value sharing
that prefix:

| You type | Matches |
| -------- | ------- |
| `http.route = /api/v1/*` | Every route starting with `/api/v1/` |
| `http.route != /internal/*` | Every route that does not start with `/internal/` |
| `service.name = payment-*` | Every service starting with `payment-` (also accepted as a custom value in the topbar **Service** selector) |

Prefix wildcard rules:

- Only a trailing `*` is supported. Leading wildcards (`*abc`), mid-string
  wildcards (`a*c`), and a bare `*` are rejected.
- Wildcards work on attributes and `service.name` with `=` and `!=`
  (`service.name` supports `=` only). They are not supported on `>` or `<`.
- Matching is case-sensitive. Escape a literal asterisk as `\*`.

---

## Filter Sidebar

Click the left rail (or press `[`, or tap the floating **Filters** button on
phones) to toggle the Filter Sidebar:

1. **Span Duration**: Dual-handle range slider covering the current latency
   distribution. Drag either handle to set minimum and maximum span durations,
   or click **Reset** to clear it.
2. **Span Status**: Always-visible quick filter with error statuses sorted
   first. Click a status row or its include/exclude icons to apply immediately,
   or click **Reset** to clear it.
3. **Resource Attributes**: Distinct resource attribute keys in the active
   scope.
4. **Span Attributes**: Distinct span attribute keys in the active scope.
5. **Event Attributes**: Distinct span event attribute keys in the active
   scope.
6. **Trace Fields**: Built-in fields such as `TraceId`, `SpanId`, and
   `SpanKind`.

Each collapsible attribute section includes a search box to narrow long key
lists. Click any key to load its values and select values to include (`=`) or
exclude (`!=`).

---

## Active Filters and Filtering from Span Details

### Managing Filter Chips

All active conditions appear in the Active Filters row above the heatmap:

- Click an attribute chip or composite expression chip to reload it into the
  search box for editing.
- Click `x` on any chip to remove that filter (or reset a selector chip to
  **All**).
- Click **Clear all** (or press `c`) to clear all attribute filters, duration
  filters, composite expressions, and the **Span** selection while leaving
  **Service** and **Env** intact.
- Use keyboard shortcuts `e` or `x` followed by a chip's number to edit or
  remove any chip from the keyboard.

### Adding Filters from an Open Trace

While inspecting a span in the [trace details view](./trace-details-and-actions.md#span-details),
hover over any attribute in the **Attributes** tab and click its add-to-filter
action to append that attribute to your Active Filters.

---

## FAQ

### How do I jump straight to a known Trace ID?

Paste the Trace ID directly into the search bar and press Enter. traceX turns
it into a `TraceId` filter immediately without requiring you to pick the
attribute key from the dropdown first.

### What duration units can I type in the search bar?

You can use `ns`, `us`, `ms`, `s`, `m`, or `h`, such as `Duration > 250ms` or
`Duration < 1.5s`. A bare number without a unit is interpreted as milliseconds.

### How does the Span Duration slider interact with the Duration Heatmap?

Dragging a rectangle on the Duration Heatmap sets a duration window filter that
narrowly bounds both the table and the heatmap, and you can refine or clear it
from the Active Filters row or the **Span Duration** slider in the sidebar.

### Why does Clear all keep my Service and Environment selections?

Keeping **Service** and **Env** selected preserves your top-level scope and
avoids blocking queries over longer time ranges. Click `x` on the Service or
Env chip whenever you want to reset it to **All**.

---

## Related Guides

- [traceX Overview](./index.md) - Scope, duration heatmap, and browsing traces
  and spans
- [Trace Details and Actions](./trace-details-and-actions.md) - Inspecting
  waterfalls, flame graphs, breakdowns, maps, xplain, and Capo actions
- [Search and Filter Logs in logX](../logx/search-and-filtering.md) - Search
  correlated log streams using matching syntax
