---
title: Search and Filter Logs in logX
sidebar_label: Search and Filtering
sidebar_position: 2
description:
  Search OpenTelemetry logs in logX using full-text, boolean operators, regex,
  prefix wildcards, multi-value lists, attribute chips, and the filter sidebar.
keywords:
  [
    logx search,
    log filtering,
    boolean log search,
    regex log search,
    prefix wildcards,
    multi-value filter,
    filter sidebar,
    opentelemetry log attributes,
    base14 scout,
  ]
---

# Search and Filter Logs in logX

logX combines full-text body search, structured attribute filtering, boolean
expressions, and a faceted sidebar in one workflow. Every active condition is
shown as a chip above the search bar and synced to the URL.

---

## Text and Regex Search

Press `/` anywhere outside an input to focus the search box.

### Text Search

In standard (**Exact**) mode, the search box matches words in the log body:

- Matching is case-insensitive, and matching terms are highlighted in the log
  table and expanded body.
- Multiple space-separated words are combined with an implicit `AND`, so
  `connection refused` returns lines containing both words.
- Queries use the ClickHouse text index for fast token pruning across large
  time windows.

### Regex Search

Click the `.*` toggle inside the search bar to switch to regular expression
mode:

- Patterns use RE2 regular expression syntax.
- Example: `user_id=[0-9]+` matches `"user_id=12345"`.
- Example: `(error|warn).*database` matches error or warning lines mentioning a
  database.
- In regex mode, boolean operators and attribute key suggestions are disabled,
  so expressions like `status=500` are searched literally against the log body.
- If a regex pattern is invalid, logX reports the syntax error directly instead
  of showing an empty result list.

---

## Boolean Search

Combine search terms and attribute predicates with `AND`, `OR`, and `AND NOT`.

### Building Boolean Queries

You can insert boolean operators in two ways:

1. Type `and`, `or`, or `and not` in any case between two terms, then press the
   space bar. Once you type the trailing space, logX capitalizes and colors the
   keyword so you can see how it will run before pressing Enter.
2. Pick `AND`, `OR`, or `AND NOT` from the dropdown suggestions below the box.
   The dropdown only offers operators where they fit, so you cannot start a
   query with a dangling `AND`.

Keywords that do not join two terms (such as `not found` at the beginning of
the box) remain plain search words. To search for an operator word literally
between terms, wrap it in double quotes (for example, `error "and" timeout`).
Editing the characters of a colored operator turns it back into ordinary text.

| You type | Meaning |
| -------- | ------- |
| `error timeout` | Both words (implicit `AND`) |
| `error and timeout` | Both words |
| `error or warning` | Either word |
| `error and not timeout` | `error`, excluding `timeout` |
| `error "and" timeout` | All three literal words `error`, `and`, `timeout` |
| `status = 500 or path = /` | One composite expression pill matching either attribute predicate |

### Precedence and Safety Rules

- Operator precedence is `NOT`, then `AND`, then `OR`. Parentheses are not used
  for grouping, so `a OR b c` evaluates as `a OR (b AND c)`. Whenever a query
  mixes `AND` and `OR`, the search box displays an **Interpreted as** hint
  showing the exact grouping.
- Exclusion-only queries such as a lone `NOT error` are refused because they
  cannot prune on the log index and would scan every row in the time range. Add
  at least one positive term or attribute predicate.
- Queries combining attribute predicates with `AND`, `OR`, or `NOT` become a
  single composite expression chip in the Active Filters row.
- Committed boolean searches travel in the URL with operators bare and literal
  keywords quoted, so shared links reproduce the exact query.

---

## Attribute Filtering in the Search Box

You can build attribute filters directly from the search box:

1. Start typing part of an attribute name or standard column (for example,
   `http.status_code`, `k8s.pod.name`, `TraceId`, `SpanId`, or `SeverityText`).
   The dropdown lists matching keys from the logs currently in view.
2. Pick a key (or type `key =`, `key !=`, `key >`, or `key <`). The dropdown
   loads distinct values for that attribute from the active time range and
   search scope.
3. Choose a value or type your own, then press Enter to commit the filter chip.
   Pressing Tab completes the value into the box without committing so you can
   keep chaining with `AND` or `OR`.

Key behaviors to know:

- Numeric comparison operators (`>` and `<`) are available on attributes and
  columns and require a numeric value.
- Typing `service.name` or `environment` routes the filter straight to the
  topbar **Service** or **Env** selector instead of creating a duplicate chip.
  Selector keys cannot be combined inside an `OR` or `NOT` expression.
- Adding a `key = value` filter after body search text keeps the text in front
  of it and applies both. For example, picking a value in
  `checkout k8s.pod.name = api-1` creates a `k8s.pod.name = api-1` chip while
  keeping `checkout` as the active body search.
- After typing a search word, press space to reopen the attribute suggestion
  list.

---

## Multi-Value Search

You can select several values for the same attribute key in one pass:

- **Typed list**: Enter comma-separated values inside parentheses, such as
  `http.method = (GET, POST)` or `http.status_code != (200, 204)`. Quote items
  that contain commas, spaces, or parentheses (for example, `("a, b", c)`). To
  match a literal value that looks like a list, quote the whole value.
- **Dropdown checkboxes**: While picking values for a key, check multiple boxes
  in the dropdown and click **Apply** (or press Enter).
- **Keyboard picking**: Use the arrow keys to highlight a value, press `Space`
  to check or uncheck it, press `Enter` to apply all checked values, or press
  `Esc` to clear the checked list.

Multiple values under the same key and operator appear as a single grouped chip
in the Active Filters row: `key in (a, b)` for inclusions and
`key not in (a, b)` for exclusions.

---

## Prefix Wildcards

End an attribute or `service.name` value with `*` to match every value sharing
that prefix:

| You type | Matches |
| -------- | ------- |
| `customer = abc-*` | `abc-1`, `abc-22`, and any value starting with `abc-` |
| `customer != abc-*` | Every value that does not start with `abc-` |
| `service.name = user*` | Every service starting with `user` (also accepted as a custom value in the topbar **Service** selector) |

Prefix wildcard rules:

- Only a trailing `*` is supported. Leading wildcards (`*abc`), mid-string
  wildcards (`a*c`), and a bare `*` are refused at commit time.
- Wildcards work on resource attributes, log attributes, and `service.name`
  with `=` and `!=` (`service.name` supports `=` only). They are not supported
  on standard columns or with `>` / `<`.
- Matching is case-sensitive. Escape a literal asterisk as `\*`.
- Attribute wildcards scan every log in the selected time range and can be
  slower over wide windows. Hover over a wildcard chip to see a reminder.

---

## Filter Sidebar

Click the left rail (or the floating **Filters** button on phones) to expand
the Filter Sidebar. The sidebar lists four sections scoped to your current
service, environment, time range, and body search:

1. **Severity**: Always-visible quick filter at the top of the sidebar for
   `SeverityText` levels such as `ERROR`, `WARN`, `INFO`, and `DEBUG`.
2. **Resource Attributes**: Distinct resource attribute keys found in the
   current query scope.
3. **Log Attributes**: Distinct log attribute keys found in the current query
   scope.
4. **Standard Columns**: Built-in columns including `TraceId`, `SpanId`, and
   `SeverityNumber`.

Each collapsible section includes a search input to narrow long attribute lists.
Click any key to load its values and select values to include (`=`) or exclude
(`!=`). Resource and log attribute rows also show a column toggle icon to
promote that attribute into the log table.

---

## Active Filters and Adding Filters from Logs

### Managing Filter Chips

All active conditions appear in the Active Filters row above the search bar:

- Click any attribute chip or composite expression chip to reload it into the
  search box for editing.
- Click `x` on a chip to remove that filter (or reset a selector chip to
  **All**).
- Click **Clear all** (or press `c`) to remove all attribute filters and
  composite expressions. **Clear all** leaves your topbar **Service** and
  **Env** selections intact.
- Use keyboard shortcuts `e` or `x` followed by a chip's number to edit or
  remove any chip without using the mouse.

### Adding Filters from Expanded Log Rows

1. Click a log row to expand its details.
2. Open the **Resource Attributes** or **Log Attributes** tab.
3. Hover over any attribute and click the include or exclude icon to add a
   matching `IN` or `NOT IN` filter immediately.

---

## FAQ

### Why do boolean operators like AND and OR not highlight in my search box?

Boolean operators are active in standard (non-regex) search mode when placed
between two terms and followed by a space, or picked from the dropdown. If regex
mode (`.*`) is enabled, or if a keyword sits at the start of the query without a
preceding term, it stays plain search text.

### How do I search for the literal word "and" or "or" in boolean search?

Wrap the word in double quotes, such as `error "and" timeout`, or leave it at
the start or end of the query where it does not join two terms. Quoted words
are always matched as literal log body text.

### Why is a lone NOT query rejected?

An exclusion-only query such as `NOT healthcheck` cannot use the ClickHouse
text index to skip granules and would scan every log line in the window. Pair
the exclusion with at least one positive term or attribute filter, such as
`http AND NOT healthcheck`.

### Why does Clear all keep my Service and Environment selections?

Keeping **Service** and **Env** selected preserves your scope and prevents
blocking queries over longer time ranges. Each selector chip has its own `x`
button when you want to reset it to **All**.

---

## Related Guides

- [logX Overview](./index.md) - Scope, time range, volume chart, and log
  details
- [Analysis and Actions](./analysis-and-actions.md) - Extra columns, xplain,
  permalinks, alerts, collector drop rules, and PII redaction
