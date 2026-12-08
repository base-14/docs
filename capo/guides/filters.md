---
title: Drop and redact telemetry at the collector with Capo filters
sidebar_label: Filters
sidebar_position: 5
description:
  Drop logs, metrics and spans, and redact log bodies, at the OpenTelemetry
  Collector with Capo, without editing YAML.
keywords: [capo filters, drop logs at collector, filter metrics, filter spans, redact pii logs]
---

# Filters

A filter drops telemetry at the collector, before anyone pays to send or store
it. Capo adds it where it belongs in every matching pipeline and leaves the rest
of each configuration alone.

1. Open **Filters** and choose **Logs**, **Metrics** or **Spans**, and **Add**.
2. Under **Which collectors**, add the labels to match.
3. Describe what to drop (below), write a **Reason**, and select **Add filter**.

To take a filter off, choose **Remove** with the same collectors and match.

## What you can match

| Type | Match on |
| --- | --- |
| Logs | Severity (e.g. `DEBUG`), body regex, record or resource attributes |
| Metrics | Metric name, data point attributes, resource attributes, instrumentation scope |
| Spans | Span name, span kind, span attributes, resource attributes; optionally only root spans, and keep spans with errors |

A filter drops what matches every field you fill in. Keep error logs and error
spans unless you mean to drop them.

## Redaction

Log redaction replaces text in log bodies at the collector, such as account
numbers or emails, instead of dropping the record. In a Scout account it is
**Mark as PII** in logX; it is also available from the
[REST API](../reference/api.md) (`PATCH /v1/agents/config` with type
`log_redaction`).

## Where it lands

Each filter or redaction becomes a named processor (`filter/b14-…` or
`transform/b14-…`) in the matching pipelines. It is ordinary collector
configuration: you see it in the collector's **Configuration** tab, and a
filter added from Scout's logX, Metrics Catalog or traceX appears here too.
