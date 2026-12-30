---
title: Log Analysis, Alerts, and Actions in logX
sidebar_label: Analysis and Actions
sidebar_position: 3
description:
  Analyze logs in logX with extra columns, permalinks, trace and resource links,
  xplain comparisons, Grafana alerts, collector filtering, and PII redaction.
keywords:
  [
    logx analysis,
    logx xplain,
    log permalinks,
    extra columns,
    resource attribute links,
    trace correlation,
    log alerts,
    stop collecting logs,
    pii redaction,
    keyboard shortcuts,
    base14 scout,
  ]
---

# Log Analysis, Alerts, and Actions in logX

Beyond searching and filtering, logX lets you customize the log table, compare
filtered logs against a baseline, jump to traces and related Scout apps, create
alerts, and push drop or PII redaction rules straight to your OpenTelemetry
Collectors.

---

## Extra Columns

You can promote up to 6 resource or log attributes into dedicated columns in
the log table:

1. Hover over an attribute in the **Filter Sidebar** (under Resource Attributes
   or Log Attributes) or inside an expanded log row's attribute tabs.
2. Click the columns icon (**Show as column**) to add it to the table. Click
   the checkmark icon again to remove it.

The table scrolls horizontally once extra columns are added so the **Body**
column stays readable. Selected columns are saved in the `columns` URL
parameter so shared links open with the same layout.

---

## Pinning and Sharing Logs

### Pinning Important Logs

Hover over any log row and click the bookmark icon (**Pin log**) to highlight
and keep track of important entries. Pinned log IDs are stored in the `pinned`
URL parameter so teammates see the same pinned lines.

### Sharing a Permalink to One Log Line

To share a direct link to a specific log entry:

1. Expand the log row.
2. Click **Copy link** in the detail tab header.

The copied URL freezes `from` and `to` to that log's exact second, adds a `log`
parameter identifying the entry, preserves your active filters, search, pins,
and extra columns, and omits your personal `timezone` and `refresh` settings so
recipients see times in their own zone.

When someone opens the link, logX places that exact log at the top of the list
and expands it automatically. If the log is outside retention or no longer
present, logX displays a **Shared log line not found.** notice. Once the reader
changes filters or navigates away, the shared-line anchor clears.

---

## Trace Integration

When a log entry carries OpenTelemetry trace context (`TraceId` and `SpanId`):

1. Expand the log row and open the **Trace Info** tab.
2. Use the copy button beside `TraceId` or `SpanId` to copy either identifier.
3. Click **Open trace details** to navigate to traceX. Use a modified click
   (Cmd-click or Ctrl-click) to open it in a new browser tab.

logX builds the traceX link from the log entry itself, passing its service,
environment, `TraceId`, and a 14-minute time window centered on the log's
timestamp (7 minutes before and after).

![Trace Correlation](/img/logX/logx-trace-corelation.png)

---

## Resource Attribute Links

Resource attribute values inside expanded log details can link directly to
related pages in Scout or Grafana, such as APM service views, metricX charts,
k8X workloads, or host dashboards:

- Clicking a linked attribute opens the target page with that value pre-filled.
- logX carries the time range over automatically: general pages inherit the
  logX time range, while links to metricX open a 5-, 10-, or 15-minute window
  centered on that log's timestamp.

---

## Comparing Filtered Logs with xplain

Click **xplain** beside **Clear all** in the Active Filters row (or press `w`)
to compare the logs matching your current filters and search against the
remaining logs in the same service, environment, and time range:

1. Narrow the logs to the subset you want to investigate (for example,
   `SeverityText = ERROR` or a specific error message). The **xplain** button
   becomes active once at least one filter, expression, or body search is
   applied.
2. Click **xplain** (or press `w`) to open the comparison drawer.
3. Review the ranked attribute cards showing which resource attributes, log
   attributes, or columns differ most between the filtered logs and the
   baseline.
4. Click a value on any card to include or exclude it in logX and re-run your
   query.

xplain respects RBAC service restrictions and persists its open state in the
URL (`xplain=1`). Press `Esc` or click outside the drawer to close it.

---

## Creating Alerts

To turn your current log view into a Grafana alert rule:

1. Filter and search until the table shows the exact logs you want to alert on.
2. Click **Create alert** in the Log Viewer header. This button appears on
   desktop viewports when your Grafana user has permission to create or write
   alert rules.
3. Review the pre-filled Grafana alert rule editor. logX populates a ClickHouse
   `$timeSeries` query counting matching logs over a 10-minute window, summed
   by a reduce expression and firing when the count is greater than `0`, along
   with `app=logx`, `service_name`, and `environment` labels.
4. Adjust the threshold, evaluation interval, folder, and contact point, then
   save the rule.

See [Creating Alerts with LogX](../../guides/creating-alerts-with-logx.md) for
additional alerting best practices and troubleshooting.

---

## Collector Actions

When your deployment uses Capo, the Scout OpenTelemetry Collector control
plane, you can drop noisy logs and redact sensitive fields right at the
collector before logs are stored.

Both actions change what collectors send from that point forward. Logs already
stored in the Scout Telemetry Data Lake are not altered retroactively.

If your organization has turned on
[Collector Change Approval](../../operate/collector-change-approval.md),
neither action modifies collectors immediately. Instead, logX displays the
pending change ID so an account admin can review and approve it in
**Collectors > Change requests**, and the audit log records the user who
requested it.

### Stop Collecting Noisy Logs

Hover over a noisy or repetitive log row and click the filter icon
(**Stop collecting logs like this**) to open the drop-rule dialog:

1. Review the suggested conditions. By default, logX selects **Messages like
   this one** and **Only from `<service>`**.
2. Edit the **Message pattern** if needed. logX automatically converts variable
   values in the message (UUIDs, IPv4 addresses, ISO timestamps, durations and
   sizes such as `120ms` or `4MB`, and plain numbers) into regex wildcards so
   the pattern matches the whole family of repeated messages.
3. Optionally check **Only at `<severity>`** or expand **Other attributes on
   this log** to require specific resource, log, or scope attributes. Each
   additional checkbox narrows the rule.
4. Check the plain-language summary at the bottom. If you uncheck the service
   filter while keeping a message pattern, logX warns that the rule applies to
   every service flowing through those collectors.
5. Click **Stop collecting these** to apply the rule (or submit it for
   approval).

### Mark Text as PII (needs Capo)

With Capo enabled, you can create collector-side redaction rules directly from
a log message:

1. Highlight the sensitive text (up to 300 characters) inside a log body in the
   table or expanded details.
2. Click the floating **Mark as PII** button that appears above your selection.
3. Choose how to generalize the match in the **Redact** radio list. logX
   automatically detects and prioritizes matching patterns:
   - Built-in detectors: email addresses, IPv4 addresses, Luhn-valid payment card
     numbers, international phone numbers, UUIDs, and JWTs.
   - Contextual key-value detection: **Whatever follows `<key>=`** (or JSON
     keys such as `"token": "`), using a single capture group so the key stays
     readable and only the value is replaced.
   - Shape matching: **Text shaped like this** (for values containing digits,
     such as `AB-1234` becoming `[A-Z]{2}-\d{4}`).
   - Literal fallback: **Exactly this text**.
4. Fine-tune the **Pattern** field if needed. Patterns use RE2 syntax; when a
   pattern contains one `( )` capture group, only the captured group is
   replaced and surrounding text stays intact.
5. Keep **Only in logs from `<service>`** checked (or uncheck it to redact
   across all services) and optionally expand **Other attributes on this log**
   to narrow by resource or log attributes.
6. Verify the **This log will be stored as** preview showing `[PII REDACTED]`
   replacements and review the count of matching logs from the last hour. logX
   blocks submission if the edited pattern fails to cover your selection or
   would match `[PII REDACTED]` itself.
7. Click **Redact** to push the rule to matching collectors (or submit it for
   approval). New matching logs begin showing `[PII REDACTED]` within a minute;
   search for `[PII REDACTED]` in logX to verify.

---

## Keyboard Shortcuts

Press `?` anywhere outside an input field to open or close the shortcuts dialog
(`Esc` also closes it). Shortcuts are inactive while typing in a text input.

### Page Shortcuts

| Key | Action |
| --- | ------ |
| `/` | Focus the search box |
| `j` / `k` | Select the next or previous log row |
| `o` | Expand or collapse the selected log row |
| `r` | Refresh logs |
| `e` | Edit a filter chip, then press its number (`Esc` cancels) |
| `x` | Remove a filter chip, then press its number (`Esc` cancels) |
| `c` | Clear all attribute filters and expressions |
| `w` | Open xplain to compare filtered logs against the rest |
| `?` | Show or hide the keyboard shortcuts list |

### Search Box Value List Shortcuts

When a value dropdown is open in the search box:

| Key | Action |
| --- | ------ |
| `Space` | Check or uncheck the highlighted value |
| `Enter` | Apply all checked values and search |
| `Esc` | Clear checked values |

---

## FAQ

### Do Stop collecting and Mark as PII remove logs that are already stored?

No, both actions configure your OpenTelemetry Collectors to drop or redact
matching logs before ingestion. Logs already stored in the Scout Telemetry Data
Lake remain unchanged, while new logs reflect the rule within a minute of being
applied or approved.

### Why is the xplain button disabled even though I see logs?

xplain needs a subset to compare against a baseline, so it stays disabled when
only the topbar **Service** and **Env** selectors are set. Add at least one
body search term, attribute filter, or severity filter to enable **xplain**.

### Why is the Create alert button missing on my phone?

logX hides **Create alert** on viewports narrower than 768 pixels because
Grafana's alert rule editor requires a desktop layout. The button also requires
permission to create alert rules.

### How does a shared log permalink handle timezones?

A shared permalink stores `from` and `to` as UTC epoch milliseconds covering
the log's exact second and intentionally drops the sender's `timezone`
parameter. Every recipient sees that same instant formatted in their own
timezone.

---

## Related Guides

- [logX Overview](./index.md) - Interface layout, scope, volume chart, and log
  details
- [Search and Filtering](./search-and-filtering.md) - Boolean search, regex,
  wildcards, and multi-value filters
- [Collector Change Approval](../../operate/collector-change-approval.md) -
  Require admin approval before collector filter and redaction rules take effect
- [Creating Alerts with LogX](../../guides/creating-alerts-with-logx.md) - Alert
  rule walkthrough and best practices
