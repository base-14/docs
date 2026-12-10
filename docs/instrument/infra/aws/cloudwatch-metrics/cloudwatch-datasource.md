---
date: 2026-07-07
id: querying-aws-cloudwatch-metrics-datasource
title: Query AWS CloudWatch in base14 Scout with the CloudWatch Datasource
sidebar_label: CloudWatch Datasource
sidebar_position: 5
description:
  Query AWS CloudWatch metrics directly from base14 Scout using the CloudWatch
  datasource. No ingestion, no storage - dashboards render CloudWatch data
  live. Setup, IAM permissions, and trade-offs.
keywords:
  [
    scout cloudwatch datasource,
    cloudwatch datasource,
    query cloudwatch metrics,
    cloudwatch without ingestion,
    cloudwatch query federation,
    aws cloudwatch scout,
    base14 scout aws,
  ]
---

## Overview

base14 Scout can query AWS CloudWatch directly through a **CloudWatch
datasource**, so you can chart AWS metrics **without ingesting or storing them
in Scout**.

This is a **pull** approach, but unlike the other approaches it stores nothing.
It is query federation: each dashboard render calls CloudWatch live. That makes
it the fastest path to CloudWatch dashboards, at the cost of no retention in
Scout and no correlation with your OTLP telemetry. For a comparison of all
approaches, see the [AWS CloudWatch overview](./overview.md).

:::info Provisioned by base14

Scout provisions datasources centrally. To enable the CloudWatch datasource,
[contact the base14 team](mailto:support@base14.io).

:::

## How it works

```text
Scout ─ query at render time ─▶ CloudWatch API
  │
  └─ renders panels directly; nothing stored in Scout
```

## Is this the right approach?

| Aspect | CloudWatch datasource |
| --- | --- |
| Ingestion | None - queried live at render time |
| Stored in Scout | No |
| Correlate with OTLP telemetry | No - separate from the Scout data lake |
| Retention | Bounded by CloudWatch (up to 15 months) |
| Latency | Query time, bounded by CloudWatch availability |
| Cost driver | CloudWatch `GetMetricData` per dashboard query |
| Setup effort | Lowest of the four approaches |

Use it to visualize CloudWatch quickly. If you need durable storage, long
retention, or correlation with your OTLP metrics, logs, and traces, ingest the
data with a [push](./cloudwatch-firehose-receiver.md) or
[pull](./cloudwatch-prometheus-exporter.md) approach instead.

## Prerequisites

- A base14 Scout tenant with the CloudWatch datasource enabled (see Step 1).
- An IAM role in your AWS account that Scout can assume (see Step 2).
- The AWS region where your metrics and logs live.

## Step 1: Enable the CloudWatch datasource

[Contact the base14 team](mailto:support@base14.io) to enable the CloudWatch
datasource for your tenant. base14 also gives you an **external ID** for
Step 2.

## Step 2: Create a role for Scout in your AWS account

Scout reads CloudWatch by assuming a read-only IAM role in your account. You
share no access keys. Follow
[Connect an AWS Account](../connect-aws-account.md) to create the role, and
attach:

- [CloudWatch metrics](../connect-aws-account.md#cloudwatch-metrics)
  permissions, for metric panels.
- [CloudWatch Logs](../connect-aws-account.md#cloudwatch-logs) permissions,
  if you also want to run Logs Insights queries.

The AWS managed `CloudWatchReadOnlyAccess` policy covers both.

Send the role ARN to base14 when it is ready.

## Step 3: Configure the datasource in Scout UI

In Scout UI, go to **Connections > Data sources**, open the **CloudWatch**
datasource, and set:

| Field | Value |
| --- | --- |
| Authentication Provider | `AWS SDK Default` |
| Assume Role ARN | Your role ARN from Step 2, for example `arn:aws:iam::123456789012:role/scout-cw-integration` |
| External ID | The external ID base14 gave you |
| Default Region | The region your data lives in, for example `ap-south-1` |
| Namespaces of Custom Metrics | Optional, only if you publish custom namespaces |

Leave **Access Key ID** and **Secret Access Key** empty. `AWS SDK Default`
uses base14's Scout identity, which then assumes your role.

Click **Save & test**. A green result confirms Scout can reach CloudWatch
through your role.

:::note Several AWS accounts or regions

Add one CloudWatch datasource per AWS account, each with that account's role
ARN. One datasource can query any region: the region is a per-query setting
that defaults to **Default Region**.

:::

## Step 4: Build panels against the CloudWatch datasource

When you create a panel, select the **CloudWatch** datasource instead of the
Scout data lake. Then choose:

- **Namespace** - for example `AWS/EC2`, `AWS/RDS`, `AWS/ApplicationELB`.
- **Metric name** - for example `CPUUtilization`, `RequestCount`.
- **Statistic** - for example `Average`, `Sum`, `p99`.
- **Dimensions** - for example `InstanceId`, `DBInstanceIdentifier`.

The panel now renders CloudWatch data live. Repeat for each panel; every
panel that uses this datasource queries CloudWatch when the dashboard loads.

## Verify the setup

1. On the datasource page, **Save & test** returns a green success message.
2. A new panel using the CloudWatch datasource renders data for a namespace
   you know is active (for example `AWS/EC2` `CPUUtilization`).
3. Changing the dashboard time range re-queries CloudWatch and updates the
   panel.

## Troubleshooting

### The CloudWatch datasource is not available in Scout

**Cause**: the datasource is not enabled for your tenant.

**Fix**: [contact the base14 team](mailto:support@base14.io) (Step 1).

### Save & test fails

**Cause**: credentials, permissions, or region are wrong.

**Fix**:

1. Confirm **Authentication Provider** is `AWS SDK Default` and the
   **External ID** matches the one base14 gave you.
2. Confirm your role's trust policy matches
   [Connect an AWS Account](../connect-aws-account.md#trust-policy).
3. Confirm the CloudWatch metrics permissions from Step 2 are attached.
4. Check the default region matches where the metrics live.

### Log queries fail with AccessDenied

**Cause**: the role has CloudWatch metrics permissions but not CloudWatch Logs
ones.

**Fix**: add the
[CloudWatch Logs](../connect-aws-account.md#cloudwatch-logs) statement to the
role.

### A panel shows no data

**Cause**: the namespace, metric, dimension, or region does not match.

**Fix**: confirm the namespace and metric exist in that region, and that the
dimension names and values are exact (they are case-sensitive).

### Dashboards are slow or CloudWatch cost is rising

**Cause**: frequent queries against many metrics.

**Fix**: widen the dashboard auto-refresh interval, reduce the number of
high-cardinality panels, and remember each query bills `GetMetricData`. For
heavy or always-on dashboards, ingesting the metrics with a
[push](./cloudwatch-firehose-receiver.md) or
[pull](./cloudwatch-prometheus-exporter.md) approach is usually cheaper.

## FAQ

### What is the CloudWatch datasource in base14 Scout?

base14 Scout can query the AWS CloudWatch API directly through a CloudWatch
datasource, so you can chart AWS metrics without ingesting or storing them in
Scout. base14 enables the datasource for your tenant.

### Is CloudWatch data stored in Scout when I use the datasource?

No. This is query federation, not ingestion. Nothing is written to the Scout
data lake. Each dashboard load queries CloudWatch live, so the data is bound by
CloudWatch retention and cannot be joined with your OTLP telemetry in Scout.

### How do I enable the CloudWatch datasource in Scout?

Scout provisions datasources centrally. To enable the CloudWatch datasource,
[contact the base14 team](mailto:support@base14.io).

### Do I need to give base14 AWS access keys for the CloudWatch datasource?

No. You create a read-only IAM role in your account and Scout assumes it with
an external ID that is unique to your tenant. See
[Connect an AWS Account](../connect-aws-account.md).

### When should I use the CloudWatch datasource instead of ingesting metrics?

Use it when you only need to visualize CloudWatch and do not need the data
stored, retained, or correlated with OTLP telemetry in Scout. It is the
fastest path to standing up CloudWatch dashboards. For durable storage and
correlation, ingest with a push or pull approach instead.

## Related Guides

- [Connect an AWS Account](../connect-aws-account.md) - the cross-account
  role Scout uses to read your AWS data.
- [AWS CloudWatch Overview](./overview.md) - compare all four approaches.
- [Firehose to the OTel Collector](./cloudwatch-firehose-receiver.md) - push
  ingestion with the lowest latency.
- [Prometheus CloudWatch exporter](./cloudwatch-prometheus-exporter.md) - pull
  ingestion with fine-grained metric selection.
- [CloudWatch Metrics Stream (S3 + Lambda)](./cloudwatch-metrics-stream.md) -
  push ingestion without an inbound endpoint.
- [Create Your First Dashboard](../../../../guides/create-your-first-dashboard.md)
  - build panels in Scout.
