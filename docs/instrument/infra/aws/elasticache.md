---
date: 2025-04-28
id: collecting-aws-elasticache-telemetry
title: AWS ElastiCache Monitoring with OpenTelemetry
sidebar_label: AWS ElastiCache
sidebar_position: 4
description:
  "ElastiCache monitoring with OpenTelemetry: track Redis and Memcached hit
  rate, evictions, memory, latency and connections in base14 Scout."
keywords:
  - aws elasticache monitoring
  - elasticache redis monitoring
  - elasticache metrics
  - elasticache redis metrics
  - elasticache observability
  - cloudwatch metrics stream
  - aws cache monitoring
  - elasticache redis observability
  - monitor elasticache
  - elasticache cloudwatch metrics
---

# AWS ElastiCache monitoring with OpenTelemetry

To monitor ElastiCache for Valkey, Redis OSS or Memcached with
OpenTelemetry, combine two sources. A CloudWatch Metrics Stream delivers
the metrics AWS publishes for every node (CPU, memory, hit rate,
evictions, connections, replication lag), and the OpenTelemetry
Collector's `redis` receiver reads cache internals straight from Valkey or
Redis OSS. Both end up in base14 Scout. The Collector configs on this page
were validated with Collector 0.166.0, and the `redis` receiver was run
against Valkey 9.2.

## What You'll Monitor

ElastiCache monitoring combines CloudWatch metrics with optional
Redis receiver metrics for complete visibility:

**CloudWatch Metrics Stream (infrastructure + cache basics):**

| Metric | What it tells you |
| ------ | ----------------- |
| `CPUUtilization` | Instance CPU usage (%) |
| `EngineCPUUtilization` | Redis/Memcached engine CPU (%) - more relevant than host CPU |
| `FreeableMemory` | Available RAM (bytes) |
| `BytesUsedForCache` | Memory used by the cache engine |
| `CacheHits` / `CacheMisses` | Cache effectiveness |
| `Evictions` | Keys removed due to memory pressure |
| `CurrConnections` / `NewConnections` | Client connection counts |
| `NetworkBytesIn` / `NetworkBytesOut` | Network throughput |
| `ReplicationLag` | Replica delay (seconds, Redis only) |
| `SaveInProgress` | Whether a background save is running (Redis) |
| `CurrItems` | Number of items in the cache |
| `CacheHitRate` | Hit rate as a percentage, calculated by AWS (Valkey and Redis OSS) |
| `DatabaseMemoryUsagePercentage` | `used_memory` / `maxmemory`, as a percentage (Valkey and Redis OSS) |
| `SuccessfulReadRequestLatency` / `SuccessfulWriteRequestLatency` | Server-side request latency (microseconds) |

The full list is in AWS's
[metrics for Valkey and Redis OSS](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.Redis.html)
reference. ElastiCache
for Valkey publishes the same metric names as Redis OSS, in the same
`AWS/ElastiCache` namespace.

**OTel Redis receiver (cache internals, Redis only):**

| Metric | What it tells you |
| ------ | ----------------- |
| `redis.memory.used` | Actual memory consumed by Redis |
| `redis.maxmemory` | Configured memory limit |
| `redis.clients.connected` | Currently connected client count |
| `redis.keyspace.hits` / `redis.keyspace.misses` | Per-keyspace hit/miss rates |
| `redis.keys.expired` | Keys expired by TTL |
| `redis.keys.evicted` | Keys evicted under memory pressure |
| `redis.uptime` | Time since last restart (seconds) |
| `redis.memory.fragmentation_ratio` | Memory fragmentation (> 1.5 is a concern) |
| `redis.commands.processed` | Total commands processed |
| `redis.connections.received` | Total connections received since start |

## Key ElastiCache metrics and alert thresholds

AWS gives numbers for only a few of these, in
[Which metrics should I monitor?](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.WhichShouldIMonitor.html).
Rows marked
"starting point" are ours: tune them to your workload.

| Metric | Alert when | Source | Why |
| ------ | ---------- | ------ | --- |
| `CacheHitRate` | Below 80% | [AWS](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.Redis.html) | Below about 80%, a large share of keys are evicted, expired or missing, so requests fall through to the database |
| `CPUUtilization` (nodes with fewer than 4 vCPUs) | 90% divided by the vCPU count, for example 45% on 2 vCPUs | [AWS](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.WhichShouldIMonitor.html) | Valkey and Redis OSS run commands on one core, so host CPU understates saturation |
| `EngineCPUUtilization` (4 vCPUs or more) | Above 80% sustained | Starting point | The engine core is busy and commands start to queue |
| `DatabaseMemoryUsagePercentage` | Above 80%, critical above 90% | Starting point | Near `maxmemory`, the eviction policy starts dropping keys |
| `FreeableMemory` / `SwapUsage` | Freeable memory below 100 MB, or swap above freeable memory | [AWS](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.WhichShouldIMonitor.html) | The node is under memory pressure |
| `Evictions` | Above zero and rising | Starting point (AWS: set your own) | Memory pressure is forcing useful keys out |
| `CurrConnections` | A steady climb above your normal level | Starting point | Often a client that opens connections without reusing them |
| `ReplicationLag` | Above 5 s, critical above 30 s | Starting point | Replicas are serving stale data |
| `TrafficManagementActive` | Stays at 1 for long periods | [AWS](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.WhichShouldIMonitor.html) | ElastiCache is throttling traffic; consider scaling |
| `redis.memory.fragmentation_ratio` | Above 1.5 | Starting point | Fragmentation wastes memory |

**Cache hit rate formula:**
`CacheHits / (CacheHits + CacheMisses) * 100`

> **Why EngineCPUUtilization, not CPUUtilization?** ElastiCache Redis
> is single-threaded. `CPUUtilization` shows total host CPU across
> all cores, which can look low even when the Redis engine core is
> saturated. `EngineCPUUtilization` shows the single-core usage that
> actually matters.

## Prerequisites

| Requirement | Minimum | Recommended |
| ----------- | ------- | ----------- |
| ElastiCache | Redis OSS 6.x or Memcached 1.6 | Valkey or Redis OSS 7.x |
| OTel Collector Contrib | - | 0.166.0 (tested) |
| base14 Scout | Any | - |
| AWS permissions | CloudWatch, Amazon Data Firehose, S3, CloudWatch Logs | - |

Before starting:

- ElastiCache cluster must be accessible from the host running the
  OTel Collector (same VPC).
- For the Redis receiver: AUTH token if encryption in transit is
  enabled.
- CloudWatch Metrics Stream infrastructure set up (see Step 1).

## Step 1: Set up CloudWatch Metrics Stream

Follow our comprehensive
[CloudWatch Metrics Stream guide](cloudwatch-metrics/cloudwatch-metrics-stream.md)
to set up the streaming infrastructure (S3 bucket, Amazon Data Firehose,
Metrics Stream).

When configuring the Metrics Stream:

1. Select **specific namespaces** instead of "All namespaces"
2. Choose **AWS/ElastiCache** from the namespace list
3. This ensures you only collect ElastiCache metrics, reducing costs
   and data volume

## Step 2: Configure the OTel Collector for Redis metrics

For Redis clusters, add the Redis receiver for cache-internal metrics
that CloudWatch doesn't expose:

```yaml showLineNumbers title="elasticache-redis-config.yaml"
receivers:
  redis:
    endpoint: ${env:REDIS_ENDPOINT}
    collection_interval: 60s
    password: ${env:REDIS_AUTH_TOKEN}
    tls:
      insecure: false
      ca_file: /etc/ssl/certs/ca-certificates.crt
    metrics:
      redis.maxmemory:
        enabled: true
      redis.clients.connected:
        enabled: true
      redis.uptime:
        enabled: true
      redis.memory.used:
        enabled: true
      redis.memory.fragmentation_ratio:
        enabled: true
      redis.keys.expired:
        enabled: true
      redis.keys.evicted:
        enabled: true
      redis.keyspace.hits:
        enabled: true
      redis.keyspace.misses:
        enabled: true
      redis.commands.processed:
        enabled: true
      redis.connections.received:
        enabled: true

processors:
  resource:
    attributes:
      - key: environment
        value: ${env:ENVIRONMENT}
        action: upsert
      - key: service.name
        value: ${env:SERVICE_NAME}
        action: upsert
      - key: cloud.provider
        value: aws
        action: upsert

  batch:
    timeout: 10s
    send_batch_size: 1024

exporters:
  otlp_http/b14:
    endpoint: ${env:OTEL_EXPORTER_OTLP_ENDPOINT}

service:
  pipelines:
    metrics:
      receivers: [redis]
      processors: [resource, batch]
      exporters: [otlp_http/b14]
```

### Environment variables

```bash showLineNumbers title=".env"
REDIS_ENDPOINT=your-cluster.xxxxx.ng.0001.use1.cache.amazonaws.com:6379
REDIS_AUTH_TOKEN=your_auth_token
ENVIRONMENT=production
SERVICE_NAME=elasticache-redis
OTEL_EXPORTER_OTLP_ENDPOINT=https://<your-tenant>.base14.io
```

> **Note**: CloudWatch Metrics Stream delivers the infrastructure
> metrics (CPU, memory, connections, evictions) automatically. The
> Redis receiver above adds cache internals like keyspace hit rates,
> memory fragmentation, and connection details. For Memcached
> clusters, use the
> [Memcached receiver](../../component/memcached.md) instead.

### ElastiCache for Valkey

Valkey answers the same `INFO` command as Redis OSS, so the `redis`
receiver works with it unchanged and the metrics keep their `redis.*`
names. We ran the config above against a local `valkey/valkey` 9.2.2
container with Collector 0.166.0 (without TLS or AUTH), and the receiver
reported 27 metrics, including `redis.clients.connected`,
`redis.memory.used`, `redis.keyspace.hits` and `redis.keys.evicted`.

That run proves the receiver reads Valkey. It did not cover ElastiCache's
in-transit encryption, AUTH tokens, cluster mode or ElastiCache Serverless,
so test those against your own cluster. The CloudWatch side needs no
change: Valkey clusters publish the same `AWS/ElastiCache` metrics.

## Step 3: Collect ElastiCache logs

ElastiCache Redis supports two log types through CloudWatch:

- **Slow log** - commands exceeding a latency threshold.
- **Engine log** - connection events, failovers, configuration changes.

Configure the CloudWatch Logs receiver:

```yaml showLineNumbers title="elasticache-logs-config.yaml"
receivers:
  awscloudwatch/elasticache:
    region: ${env:AWS_REGION}
    logs:
      poll_interval: 1m
      groups:
        named:
          # Use the log group names you set as ElastiCache log-delivery
          # destinations (these names are user-chosen, not fixed by AWS)
          /aws/elasticache/cluster/${env:CLUSTER_ID}/slow-log:
          /aws/elasticache/cluster/${env:CLUSTER_ID}/engine-log:

processors:
  attributes/add_source:
    actions:
      - key: source
        value: "elasticache"
        action: insert
      - key: cloud.provider
        value: "aws"
        action: insert

  batch:
    send_batch_size: 10000
    send_batch_max_size: 11000
    timeout: 10s

exporters:
  otlp_http/b14:
    endpoint: ${env:OTEL_EXPORTER_OTLP_ENDPOINT}

service:
  pipelines:
    logs/elasticache:
      receivers: [awscloudwatch/elasticache]
      processors: [attributes/add_source, batch]
      exporters: [otlp_http/b14]
```

### Enable slow log in ElastiCache

In your ElastiCache parameter group, set:

```text
slowlog-log-slower-than = 10000    # Log commands over 10ms (microseconds)
slowlog-max-len = 128              # Keep last 128 slow commands
```

Then in the ElastiCache console, enable **Log delivery** for both
slow log and engine log, targeting CloudWatch Logs.

## Verify the setup

Start the Collector and check for metrics:

```bash showLineNumbers
# Test Redis connectivity from the Collector host
redis-cli -h ${REDIS_ENDPOINT%:*} -p 6379 \
  --tls --cacert /etc/ssl/certs/ca-certificates.crt \
  -a ${REDIS_AUTH_TOKEN} ping
```

Check Scout for both the CloudWatch metrics (named
`amazonaws.com/AWS/ElastiCache/<MetricName>`) and the Redis receiver metrics
(prefixed `redis.*`).

## Troubleshooting

### Redis receiver shows no metrics

**Cause**: Collector can't reach the ElastiCache cluster.

**Fix**:

1. ElastiCache is VPC-only - the Collector must run in the same VPC
   or a peered VPC
2. Check the security group allows inbound on port 6379 from the
   Collector's security group
3. If encryption in transit is enabled, the Redis receiver must use
   TLS (`tls.insecure: false` with a CA cert)
4. Test connectivity:
   `redis-cli -h <endpoint> -p 6379 --tls -a <token> ping`

### CloudWatch metrics not appearing

**Cause**: Metrics Stream not configured for the AWS/ElastiCache
namespace.

**Fix**:

1. In CloudWatch > Metrics > Streams, verify the stream is active
2. Check that the namespace filter includes `AWS/ElastiCache`
3. Verify Amazon Data Firehose delivery is succeeding
4. Allow 5-10 minutes for initial metrics to flow

### High evictions but low memory usage

**Cause**: The `maxmemory-policy` is set to a volatile policy
(like `volatile-lru`) and keys without TTLs are filling memory,
while keys with TTLs get evicted.

**Fix**:

1. Check the eviction policy:
   `redis-cli CONFIG GET maxmemory-policy`
2. If using `volatile-lru`, consider switching to `allkeys-lru`
3. Review key TTL distribution - sample keys and check their TTLs
   to identify keys without expiration

### Cache hit rate dropping

**Cause**: Application pattern change, insufficient memory, or key
expiration settings.

**Fix**:

1. Check if evictions are increasing (memory pressure pushing out
   useful keys)
2. Review whether application code is requesting keys that were
   never cached
3. Compare `CurrItems` trend - a sudden drop suggests mass
   expiration
4. Consider increasing node size or adding shards

## FAQ

### Should I use CloudWatch Metrics Stream or the Redis receiver?

Use both. CloudWatch Metrics Stream provides host-level metrics (CPU, memory,
network, evictions). The OTel Redis receiver adds cache internals like keyspace
hit rates, memory fragmentation, and per-command detail. Together they give
complete visibility.

### How do I monitor ElastiCache Redis slow commands?

Enable the slow log in your ElastiCache parameter group by setting
`slowlog-log-slower-than` to a threshold in microseconds (10000 = 10ms). Enable
log delivery to CloudWatch Logs, then forward it to Scout via the CloudWatch
Logs receiver.

### What is a good cache hit rate for ElastiCache Redis?

Above 95% is healthy. Below 90% means a significant portion of requests miss
the cache and hit the backend database. Track `CacheHits / (CacheHits +
CacheMisses)` over time - a gradual decline often indicates growing data volume
without proportional cache capacity.

### Can I monitor Memcached clusters with OpenTelemetry?

Yes. CloudWatch Metrics Stream covers Memcached infrastructure metrics. For
cache-specific metrics, the OTel Collector has a
[Memcached receiver](../../component/memcached.md) that collects hit rates,
evictions, connection counts, and memory usage - the Memcached equivalent of
the Redis receiver above.

### How do I monitor multiple ElastiCache clusters?

Add multiple Redis receiver blocks with distinct names:

```yaml
receivers:
  redis/sessions:
    endpoint: sessions-cluster.xxxxx.cache.amazonaws.com:6379
  redis/cache:
    endpoint: cache-cluster.xxxxx.cache.amazonaws.com:6379
```

Then include both in the pipeline:
`receivers: [redis/sessions, redis/cache]`.

### How do I set up alerts for ElastiCache?

Route metrics through CloudWatch Metrics Stream to Scout, then alert on
`CacheHitRate` below 80% (AWS's guidance), `DatabaseMemoryUsagePercentage`
above 80%, evictions that keep rising, CPU over the limits in
[Key ElastiCache metrics and alert thresholds](#key-elasticache-metrics-and-alert-thresholds),
and replication lag above 5 seconds. Tune the starting points to your
workload.

## Related Guides

- Configure AWS metrics streaming with
  [CloudWatch Metrics Stream Setup](./cloudwatch-metrics/cloudwatch-metrics-stream.md).
- [Redis Monitoring](../../component/redis.md) - Self-hosted Redis
  monitoring with OpenTelemetry
- [Memcached Monitoring](../../component/memcached.md) - Self-hosted
  Memcached monitoring
- [RDS Monitoring](./rds.md) - Monitor AWS RDS databases
- [ALB Monitoring](./elb.md) - Monitor AWS Application Load Balancers
- [OTel Collector Configuration](../../collector-setup/otel-collector-config.md)
  for collector setup basics
