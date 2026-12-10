---
title: >
  MongoDB Advanced OpenTelemetry Monitoring with mongoX - Query Shapes,
  Indexes, Sharding, and Housekeeping
sidebar_label: MongoDB Advanced
id: collecting-mongodb-advanced-telemetry
sidebar_position: 5
description: >
  Install the mongoX collector beside every mongod and mongos to collect
  slow-op query shapes, index usage, WiredTiger checkpoints, chunk
  migrations and replication state, and explore them in mongoX on base14
  Scout.
keywords:
  - mongodb advanced monitoring
  - mongox
  - mongodb query shapes
  - mongodb index usage monitoring
  - mongodb sharding monitoring
  - mongodb slow query opentelemetry
  - mongodb wiredtiger checkpoint monitoring
  - mongodb opentelemetry collector
---

# Advanced MongoDB monitoring with OpenTelemetry

The mongoX collector is the Scout uplink distribution
(`scout-otel-uplink`) run beside every mongod and mongos, one instance per
MongoDB process. It reads only the node it sits on and ships OTLP to your
Scout tenant. mongoX, the MongoDB app in Scout, reads that telemetry from
Scout. It never connects to MongoDB itself.

> For basic metrics with the stock receiver only, see
> [MongoDB Monitoring](./mongodb.md). This guide adds query shapes, index
> usage, sharding, housekeeping events and the mongoX app.

## What You'll Monitor

Each collector runs three receivers:

| Receiver | Reads | Feeds in mongoX |
| --- | --- | --- |
| `mongodb` (contrib) | `serverStatus`, replica-set status, query samples and top queries | Stat rows, topology, replication, and the `mongodb.health` signal behind the cluster and shard lists |
| `mongodbext` (base14) | WiredTiger cache and checkpoints, admission queues, flow control, TTL, index builds; on one mongos also chunks, balancer, index usage and definitions, plan cache, shard keys and the config changelog | Capacity, Housekeeping, Indexes and Sharding tabs |
| `filelog` | `mongod.log` or `mongos.log` (JSON) | Slow-op samples rolled up into query shapes (Queries tab, p99 latency) and event lanes (checkpoints, migrations, elections, index builds, TTL) |

Host or container metrics (`hostmetrics`, or `kubeletstats` on Kubernetes)
feed the Capacity tab. mongoX works without slow-op sampling, but latency
panels then fall back to the average from the contrib receiver and the
query shapes table stays empty.

## Prerequisites

| Requirement | Details |
| --- | --- |
| MongoDB | 8.0, sharded cluster or replica set, self-managed |
| Logs | JSON logs written to a file (`systemLog.destination: file`) |
| Network | Each collector reaches its own node on `localhost`, plus outbound HTTPS to the Scout OTLP endpoint and token URL |
| Scout | An OTLP endpoint, OAuth2 client ID and secret, and token URL for your tenant |
| mongoX | Enabled on your tenant by base14, which also creates the query-shape rollup and event views mongoX reads. Contact base14 support to turn it on |

### Monitoring user

Create the same user on each shard replica set and on the config server
replica set (shard-local users, for the per-node collectors), and through
mongos (for the cluster-wide instance):

```js
db.getSiblingDB("admin").createRole({
  role: "scoutPlanCacheRead",
  privileges: [{ resource: { db: "", collection: "" }, actions: ["planCacheRead"] }],
  roles: [],
})
db.getSiblingDB("admin").createUser({
  user: "monitor",
  pwd: passwordPrompt(),
  roles: ["clusterMonitor", { role: "read", db: "config" }, "scoutPlanCacheRead"],
})
```

Do not grant `directShardOperations`. Without `scoutPlanCacheRead`,
everything works except the plan-cache metrics and events.

### Slow-op sampling

Set this on every mongod and every mongos:

```yaml
operationProfiling:
  slowOpThresholdMs: 0
  slowOpSampleRate: 0.02
```

Or apply it without a restart:

```js
db.setProfilingLevel(0, { slowms: 0, sampleRate: 0.02 })
```

This logs about 2% of all operations without turning the profiler on.
Raise the rate on low-traffic clusters. Whatever rate you choose must also
go into the collector's `mongodb.slow_op_sample_rate` resource attribute,
so mongoX can scale counts back up.

## Install

Run `docker.io/base14/scout-otel-uplink:v0.3.1` next to every mongod and
mongos, one collector per MongoDB process. The image is multi-arch
(`linux/amd64` and `linux/arm64`), so the same tag runs on x86 and ARM
hosts. Pin the tag rather than `latest`. The image runs `/app/collector`
as a non-root user and takes `--config=<path>`.

Every collector needs:

| Mount or variable | Purpose |
| --- | --- |
| Collector config (read-only) | The per-role config from [Configure](#configure) |
| MongoDB log directory (read-only) | `filelog` tails `mongod.log` or `mongos.log` |
| A writable directory, about 256 MiB | `file_storage`: log offsets and changelog cursors, so restarts neither drop nor resend events |
| MongoDB CA certificate (read-only) | When the node uses TLS |
| OAuth2 client secret file (read-only) | Exporter authentication to Scout |
| `MONGO_USER`, `MONGO_PASSWORD` | The monitoring user |
| `MONGODB_CLUSTER`, `MONGODB_SHARD`, `HOST_NAME` | Identity attributes: cluster name, shard and node |
| `SCOUT_OTLP_ENDPOINT`, `SCOUT_CLIENT_ID`, `SCOUT_TOKEN_URL` | Your Scout tenant |

### Kubernetes

Add a `collector` container to each mongod and mongos pod, sharing the
volume MongoDB writes its log file to:

```yaml
- name: collector
  image: docker.io/base14/scout-otel-uplink:v0.3.1
  args: ["--config=/etc/otelcol/config.yaml"]
  env:
    - name: HOST_NAME
      valueFrom: {fieldRef: {fieldPath: metadata.name}}
    - {name: MONGODB_CLUSTER, value: prod-eu}
    - {name: MONGODB_SHARD, value: shard0}
    - {name: MONGO_USER, value: monitor}
    - name: MONGO_PASSWORD
      valueFrom: {secretKeyRef: {name: mongo-monitor, key: password}}
    - {name: SCOUT_OTLP_ENDPOINT, value: "https://<your-scout-otlp-endpoint>/otlp"}
    - {name: SCOUT_CLIENT_ID, value: "<client-id>"}
    - {name: SCOUT_TOKEN_URL, value: "https://<identity-host>/realms/<tenant>/protocol/openid-connect/token"}
  resources:
    requests: {cpu: 100m, memory: 256Mi}
    limits: {memory: 320Mi}
  volumeMounts:
    - {name: collector-config, mountPath: /etc/otelcol, readOnly: true}
    - {name: otlp, mountPath: /etc/scout-collector, readOnly: true}
    - {name: tls-ca, mountPath: /etc/mongodb/tls, readOnly: true}
    - {name: logs, mountPath: /var/log/mongodb, readOnly: true}
    - {name: otelcol-storage, mountPath: /var/lib/otelcol}
```

MongoDB must log to a file on the shared volume, not to stdout. For
container CPU, memory and volume metrics, run one `kubeletstats`
DaemonSet per Kubernetes cluster; see
[Kubelet Stats](./kubelet-stats.md).

### Virtual machines

Run the same image with Docker on each MongoDB host, on the host network
so `localhost` reaches the local mongod:

```bash
docker run -d --name mongox-collector --restart unless-stopped --network host \
  -e MONGO_USER=monitor -e MONGO_PASSWORD \
  -e MONGODB_CLUSTER=prod-eu -e MONGODB_SHARD=shard0 -e HOST_NAME=$(hostname) \
  -e SCOUT_OTLP_ENDPOINT -e SCOUT_CLIENT_ID -e SCOUT_TOKEN_URL \
  -v /etc/mongox-collector/config.yaml:/etc/otelcol/config.yaml:ro \
  -v /etc/scout-collector:/etc/scout-collector:ro \
  -v /etc/mongodb/tls/ca.pem:/etc/mongodb/tls/ca.crt:ro \
  -v /var/log/mongodb:/var/log/mongodb:ro \
  -v /var/lib/mongox-collector:/var/lib/otelcol \
  docker.io/base14/scout-otel-uplink:v0.3.1 --config=/etc/otelcol/config.yaml
```

The container user must be able to read the MongoDB log files and write
`/var/lib/mongox-collector`. On VMs, add the `hostmetrics` receiver (cpu,
memory, disk, filesystem, network, load) to the metrics pipeline for the
Capacity tab; see
[Linux Setup](../collector-setup/linux-setup.md).

## Configure

There is one config per role: shard mongod, config server mongod, and
mongos. They differ only in the lines listed in the table below. The
`transform/mongolog` processor classifies log lines into event kinds,
extracts slow-op fields and removes query values. Copy it unchanged;
mongoX depends on the attribute names it sets.

The full config for a shard mongod:

```yaml
extensions:
  file_storage:
    directory: "/var/lib/otelcol/file_storage"
    create_directory: true
  oauth2client:
    client_id: ${env:SCOUT_CLIENT_ID}
    client_secret_file: "/etc/scout-collector/otlp-client-secret"
    token_url: ${env:SCOUT_TOKEN_URL}
    endpoint_params:
      audience: b14collector

receivers:
  mongodb:
    hosts:
      - endpoint: "localhost:27018"
    username: ${env:MONGO_USER}
    password: ${env:MONGO_PASSWORD}
    auth_source: admin
    direct_connection: true
    collection_interval: 15s
    tls:
      insecure: false
      ca_file: "/etc/mongodb/tls/ca.crt"
    top_query_collection:
      collection_interval: 60s
    metrics:
      mongodb.active.reads: {enabled: true}
      mongodb.active.writes: {enabled: true}
      mongodb.commands.rate: {enabled: true}
      mongodb.deletes.rate: {enabled: true}
      mongodb.flushes.rate: {enabled: true}
      mongodb.getmores.rate: {enabled: true}
      mongodb.health: {enabled: true}
      mongodb.inserts.rate: {enabled: true}
      mongodb.lock.acquire.count: {enabled: true}
      mongodb.lock.acquire.time: {enabled: true}
      mongodb.lock.acquire.wait_count: {enabled: true}
      mongodb.lock.deadlock.count: {enabled: true}
      mongodb.oplog.limit: {enabled: true}
      mongodb.oplog.usage: {enabled: true}
      mongodb.oplog.window: {enabled: true}
      mongodb.operation.latency.time: {enabled: true}
      mongodb.operation.repl.count: {enabled: true}
      mongodb.page_faults: {enabled: true}
      mongodb.queries.rate: {enabled: true}
      mongodb.repl_commands_per_sec: {enabled: true}
      mongodb.repl_deletes_per_sec: {enabled: true}
      mongodb.repl_getmores_per_sec: {enabled: true}
      mongodb.repl_inserts_per_sec: {enabled: true}
      mongodb.repl_queries_per_sec: {enabled: true}
      mongodb.repl_updates_per_sec: {enabled: true}
      mongodb.replica_set.headroom: {enabled: true}
      mongodb.replica_set.lag: {enabled: true}
      mongodb.updates.rate: {enabled: true}
      mongodb.uptime: {enabled: true}
      mongodb.wt.concurrent_transaction.ticket.in_use: {enabled: true}
      mongodb.wt.fsync.count: {enabled: true}
      mongodb.wt.log.operation.count: {enabled: true}
      mongodb.wt.log.sync.time: {enabled: true}
      mongodb.wt.log.write: {enabled: true}
      mongodb.wtcache.bytes.read: {enabled: true}
    events:
      db.server.query_sample: {enabled: true}
      db.server.top_query: {enabled: true}
  mongodbext:
    endpoint: "localhost:27018"
    username: ${env:MONGO_USER}
    password: ${env:MONGO_PASSWORD}
    direct_connection: true
    collection_interval: 15s
    slow_interval: 60s
    cluster: ${env:MONGODB_CLUSTER}
    cluster_metrics: "false"
    storage: file_storage
    tls:
      insecure: false
      ca_file: "/etc/mongodb/tls/ca.crt"
  file_log:
    include: ["/var/log/mongodb/mongod.log"]
    start_at: end
    max_log_size: 1048576
    storage: file_storage
    operators:
      - type: json_parser
        parse_to: attributes["mongo"]
        on_error: send_quiet
        timestamp:
          parse_from: attributes["mongo"]["t"]["$date"]
          layout_type: gotime
          layout: "2006-01-02T15:04:05.000Z07:00"

processors:
  memory_limiter:
    check_interval: 1s
    limit_mib: 256
    spike_limit_mib: 64
  batch: {}
  resource/node:
    attributes:
      - {key: host.name, value: "${env:HOST_NAME}", action: upsert}
      - {key: service.name, value: "mongod", action: upsert}
      - {key: mongodb.cluster, value: "${env:MONGODB_CLUSTER}", action: insert}
      - {key: mongodb.shard, value: "${env:MONGODB_SHARD}", action: insert}
      - {key: mongodb.slow_op_sample_rate, value: 0.02, action: upsert}
  transform/contribevents:
    error_mode: ignore
    log_statements:
      - conditions:
          - 'log.event_name == "db.server.query_sample" or log.event_name == "db.server.top_query"'
        statements:
          - 'set(log.cache["raw"], log.attributes["mongodb.operation.comment"][0]) where IsList(log.attributes["mongodb.operation.comment"]) and Len(log.attributes["mongodb.operation.comment"]) > 0'
          - 'set(log.cache["raw"], log.attributes["mongodb.operation.comment"]) where IsString(log.attributes["mongodb.operation.comment"])'
          - 'set(log.cache["c"], ParseJSON(log.cache["raw"])) where IsString(log.cache["raw"]) and IsMatch(log.cache["raw"], "^\\s*\\{")'
          - 'delete_key(log.attributes, "mongodb.operation.comment")'
          - 'delete_key(log.attributes, "db.query.text")'
          - 'delete_key(log.attributes, "client.address")'
          - 'delete_key(log.attributes, "user.name")'
          - 'delete_key(log.attributes, "mongodb.cursor.originating_command")'
          - 'delete_key(log.attributes, "mongodb.explain_plan.text")'
          - 'set(log.cache["cc"], {}) where IsMap(log.cache["c"])'
          - 'set(log.cache["cc"]["svc"], log.cache["c"]["svc"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["svc"])'
          - 'set(log.cache["cc"]["shape"], log.cache["c"]["shape"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["shape"])'
          - 'set(log.cache["cc"]["scenario"], log.cache["c"]["scenario"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["scenario"])'
          - 'set(log.attributes["mongodb.operation.comment"], String(log.cache["cc"])) where IsMap(log.cache["cc"]) and Len(log.cache["cc"]) > 0'
          - 'set(log.attributes["mongodb.comment.svc"], log.cache["c"]["svc"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["svc"])'
          - 'set(log.attributes["mongodb.comment.shape"], log.cache["c"]["shape"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["shape"])'
          - 'set(log.attributes["mongodb.comment.scenario"], log.cache["c"]["scenario"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["scenario"])'
  transform/mongolog:
    error_mode: ignore
    log_statements:
      - conditions:
          - 'log.attributes["mongo"] != nil'
        statements:
          - 'set(log.attributes["mongodb.log.id"], Int(log.attributes["mongo"]["id"]))'
          - 'set(log.attributes["mongodb.log.component"], log.attributes["mongo"]["c"])'
          - 'set(log.severity_text, log.attributes["mongo"]["s"])'
          - 'set(log.severity_number, SEVERITY_NUMBER_FATAL) where log.severity_text == "F"'
          - 'set(log.severity_number, SEVERITY_NUMBER_ERROR) where log.severity_text == "E"'
          - 'set(log.severity_number, SEVERITY_NUMBER_WARN) where log.severity_text == "W"'
          - 'set(log.severity_number, SEVERITY_NUMBER_INFO) where log.severity_text == "I"'
          - 'set(log.severity_number, SEVERITY_NUMBER_DEBUG) where IsMatch(log.severity_text, "^D[0-9]$")'
          - 'set(log.attributes["mongodb.member.state"], ToLowerCase(log.attributes["mongo"]["attr"]["newState"])) where log.attributes["mongodb.log.id"] == 21358 and IsString(log.attributes["mongo"]["attr"]["newState"])'
      - conditions:
          - 'log.attributes["mongo"] == nil and IsString(log.body)'
        statements:
          - 'set(log.attributes["mongodb.log.truncated"], true) where Len(log.body) >= 1048576'
          - 'set(log.attributes["mongodb.log.continuation"], true) where not IsMatch(log.body, "^\\{\"t\":") and (Len(log.body) >= 1048576 or IsMatch(log.body, "\\}\\s*$"))'
          - 'set(log.cache["h"], ExtractPatterns(log.body, "\"c\":\"(?P<c>[A-Z_0-9]+)\",\\s*\"id\":(?P<id>[0-9]+)")) where IsMatch(log.body, "^\\{\"t\":")'
          - 'set(log.cache["m"], ExtractPatterns(log.body, "\"msg\":\"(?P<msg>[^\"]*)\"")) where IsMatch(log.body, "^\\{\"t\":")'
          - 'set(log.cache["n"], ExtractPatterns(log.body, "\"ns\":\"(?P<ns>[^\"]*)\"")) where IsMatch(log.body, "^\\{\"t\":")'
          - 'set(log.attributes["mongodb.log.id"], Int(log.cache["h"]["id"])) where log.cache["h"] != nil and log.cache["h"]["id"] != nil'
          - 'set(log.attributes["mongodb.log.component"], log.cache["h"]["c"]) where log.cache["h"] != nil and log.cache["h"]["c"] != nil'
          - 'set(log.body, "Slow query") where log.attributes["mongodb.log.id"] == 51803'
          - 'set(log.body, log.cache["m"]["msg"]) where log.attributes["mongodb.log.id"] == 51803 and log.cache["m"] != nil and IsString(log.cache["m"]["msg"])'
          - 'set(log.body, Concat([log.body, log.cache["n"]["ns"]], " ")) where log.attributes["mongodb.log.id"] == 51803 and log.cache["n"] != nil and IsString(log.cache["n"]["ns"])'
          - 'set(log.body, "") where log.attributes["mongodb.log.continuation"] == true'
      - conditions:
          - 'log.attributes["mongodb.log.id"] != nil'
        statements:
          - 'set(log.attributes["mongodb.event.kind"], "slow_query") where log.attributes["mongodb.log.id"] == 51803'
          - 'set(log.attributes["mongodb.event.kind"], "checkpoint") where (log.attributes["mongodb.log.id"] == 22430) and log.attributes["mongodb.log.component"] == "WTCHKPT"'
          - 'set(log.attributes["mongodb.event.kind"], "migration") where log.attributes["mongodb.log.id"] == 21993 or log.attributes["mongodb.log.id"] == 22000 or log.attributes["mongodb.log.id"] == 22004 or log.attributes["mongodb.log.id"] == 22005 or log.attributes["mongodb.log.id"] == 22008 or log.attributes["mongodb.log.id"] == 22016 or log.attributes["mongodb.log.id"] == 22017 or log.attributes["mongodb.log.id"] == 22018 or log.attributes["mongodb.log.id"] == 22019 or log.attributes["mongodb.log.id"] == 23893 or log.attributes["mongodb.log.id"] == 5004703 or log.attributes["mongodb.log.id"] == 5899108 or log.attributes["mongodb.log.id"] == 5899114 or log.attributes["mongodb.log.id"] == 6107801 or log.attributes["mongodb.log.id"] == 6107802 or log.attributes["mongodb.log.id"] == 6386803 or log.attributes["mongodb.log.id"] == 6718401 or log.attributes["mongodb.log.id"] == 6718404 or log.attributes["mongodb.log.id"] == 6718405 or log.attributes["mongodb.log.id"] == 6718408 or log.attributes["mongodb.log.id"] == 6718415 or log.attributes["mongodb.log.id"] == 6718416 or log.attributes["mongodb.log.id"] == 7627801'
          - 'set(log.attributes["mongodb.event.kind"], "range_deletion") where log.attributes["mongodb.log.id"] == 23769 or log.attributes["mongodb.log.id"] == 6180601 or log.attributes["mongodb.log.id"] == 6777800'
          - 'set(log.attributes["mongodb.event.kind"], "index_build") where log.attributes["mongodb.log.id"] == 20345 or log.attributes["mongodb.log.id"] == 20346 or log.attributes["mongodb.log.id"] == 20384 or log.attributes["mongodb.log.id"] == 20391 or log.attributes["mongodb.log.id"] == 20438 or log.attributes["mongodb.log.id"] == 20440 or log.attributes["mongodb.log.id"] == 20447 or log.attributes["mongodb.log.id"] == 20663 or log.attributes["mongodb.log.id"] == 20685 or log.attributes["mongodb.log.id"] == 20689 or log.attributes["mongodb.log.id"] == 3856201 or log.attributes["mongodb.log.id"] == 3856203 or log.attributes["mongodb.log.id"] == 3856204 or log.attributes["mongodb.log.id"] == 4847600 or log.attributes["mongodb.log.id"] == 7568000'
          - 'set(log.attributes["mongodb.event.kind"], "election") where log.attributes["mongodb.log.id"] == 21438 or log.attributes["mongodb.log.id"] == 21444 or log.attributes["mongodb.log.id"] == 21450 or log.attributes["mongodb.log.id"] == 4615652 or log.attributes["mongodb.log.id"] == 6015300'
          - 'set(log.attributes["mongodb.event.kind"], "state_change") where log.attributes["mongodb.log.id"] == 21331 or log.attributes["mongodb.log.id"] == 21358'
          - 'set(log.attributes["mongodb.event.kind"], "ttl") where log.attributes["mongodb.log.id"] == 22533 or log.attributes["mongodb.log.id"] == 5479200'
          - 'set(log.attributes["mongodb.event.kind"], "connection_accepted") where log.attributes["mongodb.log.id"] == 22943'
          - 'set(log.attributes["mongodb.event.kind"], "connection_ended") where log.attributes["mongodb.log.id"] == 22944'
      - conditions:
          - 'log.attributes["mongodb.log.id"] != nil and log.attributes["mongodb.log.id"] != 51803 and not (log.attributes["mongodb.event.kind"] == "checkpoint" or log.attributes["mongodb.event.kind"] == "election" or log.attributes["mongodb.event.kind"] == "state_change" or log.attributes["mongodb.event.kind"] == "connection_accepted" or log.attributes["mongodb.event.kind"] == "connection_ended")'
        statements:
          - 'set(log.cache["redact"], true) where log.attributes["mongo"] != nil'
          - 'set(log.cache["redact"], true) where log.attributes["mongo"] == nil and IsString(log.body) and IsMatch(log.body, "^\\{\"t\":")'
          - 'set(log.cache["msg"], log.attributes["mongo"]["msg"]) where log.attributes["mongo"] != nil and IsString(log.attributes["mongo"]["msg"])'
          - 'set(log.cache["ns"], log.attributes["mongo"]["attr"]["ns"]) where log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsString(log.attributes["mongo"]["attr"]["ns"])'
          - 'set(log.cache["ns"], log.attributes["mongo"]["attr"]["namespace"]) where log.cache["ns"] == nil and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsString(log.attributes["mongo"]["attr"]["namespace"])'
          - 'set(log.cache["ns"], log.attributes["mongo"]["attr"]["nss"]) where log.cache["ns"] == nil and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsString(log.attributes["mongo"]["attr"]["nss"])'
          - 'set(log.cache["m"], ExtractPatterns(log.body, "\"msg\":\"(?P<msg>[^\"]*)\"")) where log.attributes["mongo"] == nil and log.cache["redact"] == true'
          - 'set(log.cache["msg"], log.cache["m"]["msg"]) where log.cache["m"] != nil and IsString(log.cache["m"]["msg"])'
          - 'set(log.cache["n"], ExtractPatterns(log.body, "\"(?:ns|namespace|nss)\":\"(?P<ns>[^\"]*)\"")) where log.attributes["mongo"] == nil and log.cache["redact"] == true'
          - 'set(log.cache["ns"], log.cache["n"]["ns"]) where log.cache["n"] != nil and IsString(log.cache["n"]["ns"])'
          - 'set(log.attributes["db.namespace"], log.cache["ns"]) where log.cache["redact"] == true and IsString(log.cache["ns"])'
          - 'set(log.attributes["mongodb.ttl.num_deleted"], Int(log.attributes["mongo"]["attr"]["numDeleted"])) where log.attributes["mongodb.event.kind"] == "ttl" and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and log.attributes["mongo"]["attr"]["numDeleted"] != nil'
          - 'set(log.attributes["mongodb.index.name"], log.attributes["mongo"]["attr"]["index"]) where (log.attributes["mongodb.event.kind"] == "index_build" or log.attributes["mongodb.event.kind"] == "ttl") and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsString(log.attributes["mongo"]["attr"]["index"])'
          - 'set(log.attributes["mongodb.index.name"], log.attributes["mongo"]["attr"]["properties"]["name"]) where log.attributes["mongodb.index.name"] == nil and (log.attributes["mongodb.event.kind"] == "index_build" or log.attributes["mongodb.event.kind"] == "ttl") and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsMap(log.attributes["mongo"]["attr"]["properties"]) and IsString(log.attributes["mongo"]["attr"]["properties"]["name"])'
          - 'set(log.attributes["mongodb.index.name"], log.attributes["mongo"]["attr"]["firstIndex"]["name"]) where log.attributes["mongodb.index.name"] == nil and (log.attributes["mongodb.event.kind"] == "index_build" or log.attributes["mongodb.event.kind"] == "ttl") and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsMap(log.attributes["mongo"]["attr"]["firstIndex"]) and IsString(log.attributes["mongo"]["attr"]["firstIndex"]["name"])'
          - 'set(log.attributes["mongodb.index.name"], log.attributes["mongo"]["attr"]["name"]) where log.attributes["mongodb.index.name"] == nil and log.attributes["mongodb.event.kind"] == "ttl" and log.attributes["mongo"] != nil and IsMap(log.attributes["mongo"]["attr"]) and IsString(log.attributes["mongo"]["attr"]["name"])'
          - 'set(log.body, "") where log.cache["redact"] == true'
          - 'set(log.body, log.cache["msg"]) where log.cache["redact"] == true and log.cache["msg"] != nil'
          - 'set(log.body, Concat([log.body, log.cache["ns"]], " ")) where log.cache["redact"] == true and log.cache["msg"] != nil and log.cache["ns"] != nil'
          - 'set(log.body, log.cache["ns"]) where log.cache["redact"] == true and log.cache["msg"] == nil and log.cache["ns"] != nil'
      - conditions:
          - 'log.attributes["mongo"] != nil and log.attributes["mongodb.log.id"] == 51803 and IsMap(log.attributes["mongo"]["attr"])'
        statements:
          - 'set(log.cache["a"], log.attributes["mongo"]["attr"])'
          - 'set(log.cache["cmd"], log.cache["a"]["command"]) where IsMap(log.cache["a"]["command"])'
          - 'set(log.attributes["db.namespace"], log.cache["a"]["ns"]) where IsString(log.cache["a"]["ns"])'
          - 'set(log.attributes["db.operation.name"], "update") where log.cache["a"]["type"] == "update"'
          - 'set(log.attributes["db.operation.name"], "delete") where log.cache["a"]["type"] == "remove"'
          - 'set(log.attributes["db.operation.name"], "insert") where log.cache["a"]["type"] == "insert"'
          - 'set(log.attributes["db.operation.name"], "findAndModify") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["findAndModify"] != nil'
          - 'set(log.attributes["db.operation.name"], "findAndModify") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["findandmodify"] != nil'
          - 'set(log.attributes["db.operation.name"], "find") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["find"] != nil'
          - 'set(log.attributes["db.operation.name"], "aggregate") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["aggregate"] != nil'
          - 'set(log.attributes["db.operation.name"], "getMore") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["getMore"] != nil'
          - 'set(log.attributes["db.operation.name"], "getMore") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["getmore"] != nil'
          - 'set(log.attributes["db.operation.name"], "insert") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["insert"] != nil'
          - 'set(log.attributes["db.operation.name"], "update") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["update"] != nil'
          - 'set(log.attributes["db.operation.name"], "delete") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["delete"] != nil'
          - 'set(log.attributes["db.operation.name"], "count") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["count"] != nil'
          - 'set(log.attributes["db.operation.name"], "distinct") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["distinct"] != nil'
          - 'set(log.attributes["db.operation.name"], "createIndexes") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["createIndexes"] != nil'
          - 'set(log.attributes["db.operation.name"], "createIndexes") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["createindexes"] != nil'
          - 'set(log.attributes["db.operation.name"], "dropIndexes") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["dropIndexes"] != nil'
          - 'set(log.attributes["db.operation.name"], "dropIndexes") where log.attributes["db.operation.name"] == nil and log.cache["cmd"] != nil and log.cache["cmd"]["dropindexes"] != nil'
          - 'set(log.attributes["mongodb.query_shape_hash"], log.cache["a"]["queryShapeHash"]) where IsString(log.cache["a"]["queryShapeHash"])'
          - 'set(log.attributes["mongodb.plan_cache_shape_hash"], log.cache["a"]["planCacheShapeHash"]) where IsString(log.cache["a"]["planCacheShapeHash"])'
          - 'set(log.attributes["mongodb.plan_cache_shape_hash"], log.cache["a"]["queryHash"]) where log.attributes["mongodb.plan_cache_shape_hash"] == nil and IsString(log.cache["a"]["queryHash"])'
          - 'set(log.attributes["mongodb.plan.summary"], log.cache["a"]["planSummary"]) where IsString(log.cache["a"]["planSummary"])'
          - 'set(log.attributes["mongodb.docs_examined"], Int(log.cache["a"]["docsExamined"])) where log.cache["a"]["docsExamined"] != nil'
          - 'set(log.attributes["mongodb.keys_examined"], Int(log.cache["a"]["keysExamined"])) where log.cache["a"]["keysExamined"] != nil'
          - 'set(log.attributes["mongodb.nreturned"], Int(log.cache["a"]["nreturned"])) where log.cache["a"]["nreturned"] != nil'
          - 'set(log.attributes["mongodb.duration_ms"], Int(log.cache["a"]["durationMillis"])) where log.cache["a"]["durationMillis"] != nil'
          - 'set(log.attributes["mongodb.nshards"], Int(log.cache["a"]["nShards"])) where log.cache["a"]["nShards"] != nil'
          - 'set(log.attributes["mongodb.client.app.name"], log.cache["a"]["appName"]) where IsString(log.cache["a"]["appName"])'
          - 'set(log.cache["c"], log.cache["cmd"]["comment"]) where log.cache["cmd"] != nil'
          - 'set(log.cache["cc"], {}) where IsMap(log.cache["c"])'
          - 'set(log.cache["cc"]["svc"], log.cache["c"]["svc"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["svc"])'
          - 'set(log.cache["cc"]["shape"], log.cache["c"]["shape"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["shape"])'
          - 'set(log.cache["cc"]["scenario"], log.cache["c"]["scenario"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["scenario"])'
          - 'set(log.attributes["mongodb.operation.comment"], String(log.cache["cc"])) where IsMap(log.cache["cc"]) and Len(log.cache["cc"]) > 0'
          - 'set(log.attributes["mongodb.comment.svc"], log.cache["c"]["svc"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["svc"])'
          - 'set(log.attributes["mongodb.comment.shape"], log.cache["c"]["shape"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["shape"])'
          - 'set(log.attributes["mongodb.comment.scenario"], log.cache["c"]["scenario"]) where IsMap(log.cache["c"]) and IsString(log.cache["c"]["scenario"])'
          - 'set(log.cache["src"], log.cache["cmd"]) where log.cache["cmd"] != nil'
          - 'set(log.cache["src"], log.cache["a"]["originatingCommand"]) where log.cache["cmd"] != nil and log.cache["cmd"]["getMore"] != nil and IsMap(log.cache["a"]["originatingCommand"])'
          - 'set(log.cache["q"], log.cache["src"]["filter"]) where log.cache["src"] != nil and IsMap(log.cache["src"]["filter"])'
          - 'set(log.cache["q"], log.cache["src"]["q"]) where log.cache["src"] != nil and IsMap(log.cache["src"]["q"])'
          - 'set(log.cache["q"], log.cache["src"]["query"]) where log.cache["src"] != nil and IsMap(log.cache["src"]["query"])'
          - 'set(log.cache["q"], log.cache["src"]["updates"][0]["q"]) where log.cache["src"] != nil and IsList(log.cache["src"]["updates"]) and Len(log.cache["src"]["updates"]) > 0 and IsMap(log.cache["src"]["updates"][0]) and IsMap(log.cache["src"]["updates"][0]["q"])'
          - 'set(log.cache["q"], log.cache["src"]["deletes"][0]["q"]) where log.cache["src"] != nil and IsList(log.cache["src"]["deletes"]) and Len(log.cache["src"]["deletes"]) > 0 and IsMap(log.cache["src"]["deletes"][0]) and IsMap(log.cache["src"]["deletes"][0]["q"])'
          - 'set(log.cache["s"], log.cache["src"]["sort"]) where log.cache["src"] != nil and IsMap(log.cache["src"]["sort"])'
          - 'set(log.cache["p"], log.cache["src"]["pipeline"]) where log.cache["src"] != nil and IsList(log.cache["src"]["pipeline"]) and Len(log.cache["src"]["pipeline"]) > 0 and IsMap(log.cache["src"]["pipeline"][0])'
          - 'set(log.cache["q"], log.cache["p"][0]["$match"]) where log.cache["p"] != nil and IsMap(log.cache["p"][0]["$match"])'
          - 'set(log.cache["q"], log.cache["p"][0]["$geoNear"]["query"]) where log.cache["p"] != nil and IsMap(log.cache["p"][0]["$geoNear"]) and IsMap(log.cache["p"][0]["$geoNear"]["query"])'
          - 'set(log.cache["s"], log.cache["p"][0]["$sort"]) where log.cache["p"] != nil and IsMap(log.cache["p"][0]["$sort"])'
          - 'set(log.cache["s"], log.cache["p"][1]["$sort"]) where log.cache["s"] == nil and log.cache["p"] != nil and Len(log.cache["p"]) > 1 and IsMap(log.cache["p"][1]) and IsMap(log.cache["p"][1]["$sort"])'
          - 'flatten(log.cache["q"]) where IsMap(log.cache["q"])'
          - 'replace_all_patterns(log.cache["q"], "key", "^(\\$(and|or|nor)\\.[0-9]+\\.)+", "") where IsMap(log.cache["q"])'
          - 'replace_all_patterns(log.cache["q"], "key", "\\.\\$(date|oid|numberLong|numberInt|numberDouble|numberDecimal|binary|regularExpression|timestamp|uuid|minKey|maxKey|symbol|code|undefined)(\\..*)?$", "") where IsMap(log.cache["q"])'
          - 'replace_all_patterns(log.cache["q"], "key", "\\.[0-9]+(\\..*)?$", "") where IsMap(log.cache["q"])'
          - 'replace_all_patterns(log.cache["q"], "key", "^([^$]*\\$[A-Za-z0-9_]+)\\..*$", "$1") where IsMap(log.cache["q"])'
          - 'set(log.attributes["mongodb.query.filter_keys"], Concat(Sort(Keys(log.cache["q"])), ",")) where IsMap(log.cache["q"]) and Len(log.cache["q"]) > 0'
          - 'set(log.cache["sx"], ExtractPatterns(log.body, "\"command\":\\{.*?\"sort\":\\{(?P<s>(?:[^{}]|\\{[^{}]*\\})*)\\}")) where log.cache["src"] != nil and IsMap(log.cache["src"]["sort"]) and Len(log.cache["src"]["sort"]) > 0'
          - 'set(log.cache["sx"], ExtractPatterns(log.body, "\"\\$sort\":\\{(?P<s>(?:[^{}]|\\{[^{}]*\\})*)\\}")) where log.cache["sx"] == nil and log.cache["p"] != nil and IsMap(log.cache["s"]) and Len(log.cache["s"]) > 0'
          - 'set(log.cache["ss"], log.cache["sx"]["s"]) where log.cache["sx"] != nil and IsString(log.cache["sx"]["s"])'
          - 'set(log.cache["ok"], true) where log.cache["ss"] != nil and IsMatch(log.cache["ss"], "^\"[^\"]+\":(-1|1|\\{\"\\$meta\":\"[^\"]*\"\\})(,\"[^\"]+\":(-1|1|\\{\"\\$meta\":\"[^\"]*\"\\}))*$")'
          - 'set(log.attributes["mongodb.query.sort_keys_unparsed"], true) where IsMap(log.cache["s"]) and Len(log.cache["s"]) > 0 and log.cache["ok"] == nil'
          - 'replace_pattern(log.cache["ss"], "\\{\"\\$meta\":\"[^\"]*\"\\}", "meta") where log.cache["ok"] == true'
          - 'replace_pattern(log.cache["ss"], "\"([^\"]+)\":", "$1:") where log.cache["ok"] == true'
          - 'set(log.attributes["mongodb.query.sort_keys"], log.cache["ss"]) where log.cache["ok"] == true'
          - 'set(log.body, "Slow query")'
          - 'set(log.body, log.attributes["mongo"]["msg"]) where IsString(log.attributes["mongo"]["msg"])'
          - 'set(log.body, Concat([log.body, log.attributes["db.namespace"]], " ")) where IsString(log.attributes["db.namespace"])'
      - conditions:
          - 'log.attributes["mongo"] != nil'
        statements:
          - 'delete_key(log.attributes, "mongo")'

exporters:
  otlp_http:
    endpoint: ${env:SCOUT_OTLP_ENDPOINT}
    auth:
      authenticator: oauth2client
    compression: gzip

service:
  extensions: [file_storage, oauth2client]
  pipelines:
    metrics:
      receivers: [mongodb, mongodbext]
      processors: [memory_limiter, resource/node, batch]
      exporters: [otlp_http]
    logs/events:
      receivers: [mongodb]
      processors: [memory_limiter, transform/contribevents, resource/node, batch]
      exporters: [otlp_http]
    logs/file:
      receivers: [file_log]
      processors: [memory_limiter, transform/mongolog, resource/node, batch]
      exporters: [otlp_http]
```

What changes per role:

| Setting | Shard mongod | Config server mongod | mongos |
| --- | --- | --- | --- |
| Port in `mongodb` and `mongodbext` | 27018 | 27019 | 27017 |
| `MONGODB_SHARD` | the replica set name (`shard0`) | `config` | `mongos` |
| `service.name` in `resource/node` | `mongod` | `mongod` | `mongos` |
| `filelog` path | `mongod.log` | `mongod.log` | `mongos.log` |
| Contrib metrics | as above | as above | remove the `wt.*`, `wtcache.*`, `oplog.*`, `replica_set.*`, `flushes.rate` and `operation.repl.count` metrics; disable `cache.operations`, `session.count`, `document.operation.count` and `operation.time` |
| `mongodbext.cluster_metrics` | `false` | `false` | `true` on exactly one mongos, `false` on the rest |
| `logs/events` receivers | `mongodb` | `mongodb` | `mongodb`, plus `mongodbext` on the cluster-metrics mongos |

Rules that matter:

- **Exactly one `cluster_metrics` instance per cluster.** It reads chunks,
  balancer state, index usage and definitions, plan cache, shard keys and
  the config changelog through mongos. A second one doubles every series;
  none leaves the Indexes and Sharding tabs empty. On Kubernetes, enable it
  on ordinal 0 of the mongos StatefulSet.
- **The same `MONGODB_CLUSTER` on every node.** It is the cluster dropdown
  in mongoX. Use a different value per cluster.
- **`mongodb.slow_op_sample_rate` must equal `slowOpSampleRate`** on every
  node, mongos included.
- **A plain replica set** uses the shard mongod config on each member,
  with the replica set name as `MONGODB_SHARD`, and `cluster_metrics: true`
  on one member, since there is no mongos.
- **TLS off** (development only): `tls: {insecure: true}` on both
  receivers.

## Verify

Data appears within two minutes: metrics on the first 15 s scrape, and the
`mongodbext` slow collectors and events after 60 s. Open mongoX, pick your
cluster, and walk the tabs:

| Tab | Looks right when |
| --- | --- |
| Overview | Topology shows every shard, config server and mongos; p99 by shard has one line per shard |
| Queries | The shapes table lists query shapes with p99 latency and counts |
| Indexes | The namespace dropdown is filled; the inventory shows indexes with sizes and accesses |
| Capacity | CPU, memory and disk cells are filled, not "not collected" |
| Housekeeping | Checkpoint lanes show bars per shard |
| Sharding | Chunk and data-size bars per shard; the tab is hidden with fewer than two shards |
| Replication | Every member with its state, lag and oplog window |

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Cluster or shard dropdown is empty | No `mongodb.health` points, or `mongodb.cluster` unset | Enable `mongodb.health` in the contrib receiver; set `MONGODB_CLUSTER` on every node |
| A shard is missing from the list | That node's collector is down or can't authenticate | Check the collector logs on that node for SCRAM or TLS errors |
| Indexes tab empty, namespace dropdown says "no data" | No `cluster_metrics` instance, or it isn't on a mongos | Set `cluster_metrics: true` on exactly one mongos and add `mongodbext` to its `logs/events` pipeline |
| Every index and chunk series doubled | `cluster_metrics` on more than one instance | Leave it on one only |
| Plan-cache data missing; `$planCacheStats` not authorized in the collector log | `scoutPlanCacheRead` not granted | Create the role and grant it to the monitoring user through mongos |
| Shapes table says "enable slow-op sampling (tier 2)"; latency titles end in "avg (tier 1)" | Slow ops are not logged | Set `slowOpThresholdMs: 0` and `slowOpSampleRate` on every node |
| Query counts look far too low or high | `mongodb.slow_op_sample_rate` differs from `slowOpSampleRate` | Make the attribute equal the server setting on every node |
| No event lanes on Housekeeping | `filelog` can't read the log, or MongoDB logs to stdout | Mount the log directory read-only into the collector and log to a file |
| Events stop or repeat after a restart | No writable `file_storage` directory | Give the collector a persistent writable volume for `/var/lib/otelcol` |
| `Unauthorized ... connecting to a sharded cluster improperly` for `dbStats` or `$indexStats` on shard nodes | The contrib receiver reads per-database stats directly from shards, which MongoDB 8.0 blocks | Expected. Those figures come from mongos; don't grant `directShardOperations` |

To check what the collector sends, add the `debug` exporter to one
pipeline for a few minutes and read its output.

## FAQ

### What is the difference between MongoDB and MongoDB Advanced monitoring?

The [MongoDB guide](./mongodb.md) runs the stock `mongodb` receiver for
server metrics. MongoDB Advanced adds the `mongodbext` receiver and slow-op
log collection, which give per-query-shape latency, index usage, sharding,
checkpoint and migration events, and the mongoX app to explore them.

### Do I need one collector per node?

Yes. Each collector connects to its own node with `direct_connection` and
tails that node's log file, so run one beside every mongod and mongos.

### Does the collector need write access to MongoDB?

No. The monitoring user holds only `clusterMonitor`, `read` on `config`
and `planCacheRead`, and the collector issues read commands only.

## Related Guides

- [MongoDB Monitoring](./mongodb.md) - Basic metrics with the stock
  receiver.
- [Kubelet Stats](./kubelet-stats.md) - Container metrics for the
  Capacity tab on Kubernetes.
- [OTel Collector Configuration](../collector-setup/otel-collector-config.md) -
  Advanced collector configuration.
- [PostgreSQL Advanced](./postgres-advanced.md) - The same depth for
  PostgreSQL.
