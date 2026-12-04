---
title: Recommended Scout Collector Configuration
sidebar_label: Recommended Collector Configuration
description:
  Configure Scout Collector for optimal reliability. Learn essential settings for compression,
  batching, retries, and memory management to ensure reliable telemetry data delivery.
keywords:
  [
    scout collector,
    collector configuration,
    recommended setup,
    otel collector reliability,
    compression,
    batching,
    retry mechanism,
    memory limiter,
    telemetry delivery,
  ]
tags: [opentelemetry, base14 scout, configuration]
sidebar_position: 3
---

This guide will walk you through tuning the Scout Collector for better  reliability.
We'll focus on compression, batching, retry mechanisms and memory limiter.
These settings help in reducing network bandwidth, improving  preventing the collector
from consuming too much memory.

## Compression

Enabling `gzip` compression on the `otlphttp/b14` exporter reduces the amount of
data sent over the network, which can lower costs and improve throughput. This
is highly recommended when sending data over the internet.

```yaml showLineNumbers title="otel-collector-config.yaml"
exporters:
  otlphttp/b14:
    endpoint: https://otel.play.b14.dev/__YOUR_TENANT__/otlp
    auth:
      authenticator: oauth2client
    tls:
      insecure_skip_verify: true
    compression: gzip
```

## Batch Processor

The batch processor groups telemetry data into batches before sending it to the
next component in the pipeline. This is more efficient than sending individual
data points and can significantly improve performance and reduce network overhead.

```yaml showLineNumbers title="otel-collector-config.yaml"
processors:
  batch:
    timeout: 2s
    send_batch_size: 8192
    send_batch_max_size: 10000
```

## Retry Mechanism

The `retry_on_failure` setting configures the exporter to automatically retry
sending data if the initial attempt fails. This is essential for handling
transient network issues or temporary backend unavailability, making your
data pipeline more resilient.

```yaml showLineNumbers title="otel-collector-config.yaml"
exporters:
  otlphttp/b14:
    retry_on_failure:
      enabled: true
      initial_interval: 2s
      max_interval: 10s
      max_elapsed_time: 60s
```

## Connection Health Checks

Over an `https://` endpoint, the `otlphttp` exporter sends all requests over one
long-lived HTTP/2 connection. If a NAT gateway, firewall or load balancer drops
it silently, the collector can keep sending on the dead connection for about 15
minutes before the operating system closes it. With HTTP/2 health checks, the
exporter sends a ping when nothing has been received on the connection for
`http2_read_idle_timeout`, and replaces the connection if the ping isn't answered
within `http2_ping_timeout`. With these values that takes about 20 seconds.

```yaml showLineNumbers title="otel-collector-config.yaml"
exporters:
  otlphttp/b14:
    http2_read_idle_timeout: 10s
    http2_ping_timeout: 10s
    idle_conn_timeout: 30s
```

`idle_conn_timeout` is separate from the health checks: it closes pooled
connections that haven't been used for 30 seconds. The health checks only apply
over HTTP/2 (`https://` endpoints); a plain `http://` endpoint uses HTTP/1.1.

See
[Export Stalls for About 15 Minutes](debugging-otel-pipelines.md#export-stalls-for-about-15-minutes)
for how this failure shows up, and how to keep data through a stall.

## Memory Limiter Processor

The `memory_limiter` processor prevents the OpenTelemetry Collector from
consuming excessive memory, which can lead to out-of-memory errors.
It monitors the collector's memory usage and can throttle data ingestion
to prevent it from crashing.

`limit_percentage` is the hard limit: above it, the processor forces a garbage
collection. The soft limit is `limit_percentage` minus
`spike_limit_percentage`: above it, the processor refuses new data with a
retryable error. Put `memory_limiter` first in every pipeline, and set the
`GOMEMLIMIT` environment variable at or just below the hard limit. See
[Collector Memory and Garbage Collection](collector-memory-and-gc.md) for what
each setting does and how to tune them.

```yaml showLineNumbers title="otel-collector-config.yaml"
processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
```

## Full Configuration Example

Here is a full example of a pipeline with all the recommended settings.
Note that `batch` and `memory_limiter` are processors and should be defined
in the `processors` section of your configuration, while `compression`,
`retry_on_failure` and the HTTP/2 health checks are part of the exporter
configuration.

```yaml showLineNumbers title="otel-collector-config.yaml"
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp/b14]

exporters:
  otlphttp/b14:
    compression: gzip
    http2_read_idle_timeout: 10s
    http2_ping_timeout: 10s
    idle_conn_timeout: 30s
    retry_on_failure:
      enabled: true
      initial_interval: 2s
      max_interval: 10s
      max_elapsed_time: 60s

processors:
  batch:
    timeout: 2s
    send_batch_size: 8192
    send_batch_max_size: 10000
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
```

## References

- [OpenTelemetry Collector Exporters](https://opentelemetry.io/docs/collector/configuration/#exporters)
- [OpenTelemetry Collector Processors](https://opentelemetry.io/docs/collector/configuration/#processors)
- [OTLP HTTP Exporter](https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/otlphttpexporter/README.md)
- [Batch Processor](https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/batchprocessor/README.md)
- [Memory Limiter Processor](https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md)

## Related Guides

- [OTTL Functions Reference](filters-and-transformations/ottl-functions-reference.md)
  — Transform and filter telemetry with OTTL expressions
- [Collector Memory and Garbage Collection](collector-memory-and-gc.md)
  — tune memory_limiter, GOMEMLIMIT, GOGC and GOMAXPROCS
- [Quick Start](../guides/quick-start.md)
- [OTel Collector Configuration](../instrument/collector-setup/otel-collector-config.md)
