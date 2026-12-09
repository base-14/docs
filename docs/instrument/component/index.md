---
title:
  Component Monitoring Overview - OpenTelemetry Collector Setup
sidebar_label: Overview
sidebar_position: 0
description:
  Monitor databases, caches, message queues, proxies, and containers with
  OpenTelemetry. Collect metrics from PostgreSQL, Redis, Kafka, NGINX,
  Envoy, Docker, and more using the OTel Collector.
keywords:
  [
    opentelemetry component monitoring,
    database monitoring opentelemetry,
    otel collector receivers,
    infrastructure monitoring,
    redis opentelemetry,
    postgresql opentelemetry,
    nginx opentelemetry,
    base14 scout,
  ]
---

# Component Monitoring

Component monitoring collects **metrics, traces, and logs** from
databases, caches, message queues, proxies, and containers using the
OpenTelemetry Collector. Each guide configures a dedicated receiver or
Prometheus scrape target and ships telemetry to base14 Scout.

## Components by Category

### Databases

| Component           | Guide                                                          | Key Metrics                                        |
| ------------------- | -------------------------------------------------------------- | -------------------------------------------------- |
| PostgreSQL Basic    | [PostgreSQL Basic](./collecting-postgres-telemetry)            | Connections, query performance, locks, WAL          |
| PostgreSQL Advanced | [PostgreSQL Advanced](./collecting-postgres-advanced-telemetry) | Query stats, table/index sizes, replication        |
| MySQL               | [MySQL](./collecting-mysql-telemetry)                          | Connections, queries, InnoDB, replication           |
| MongoDB             | [MongoDB](./collecting-mongodb-telemetry)                      | Operations, connections, document metrics, cursors  |
| MongoDB Advanced    | [MongoDB Advanced](./collecting-mongodb-advanced-telemetry)    | Query shapes, index usage, sharding, checkpoints    |
| Cassandra           | [Cassandra](./collecting-cassandra-telemetry)                  | Client requests, compaction, storage, caches        |
| CouchDB             | [CouchDB](./collecting-couchdb-telemetry)                      | Request rates, document operations, view stats      |
| Elasticsearch       | [Elasticsearch](./collecting-elasticsearch-telemetry)          | Cluster health, node stats, JVM, index operations   |
| ClickHouse          | [ClickHouse](./collecting-clickhouse-telemetry)                | Queries, inserts, memory tracking, merge operations |
| Couchbase           | [Couchbase](./collecting-couchbase-telemetry)                  | Cluster management, KV connections, CPU, memory     |
| MariaDB             | [MariaDB](./collecting-mariadb-telemetry)                      | Connections, queries, InnoDB, replication            |
| Materialize         | [Materialize](./collecting-materialize-telemetry)              | Dataflow freshness, source lag, replica memory, peeks |
| Trino               | [Trino](./collecting-trino-telemetry)                          | Query lifecycle, cluster memory pools, execution slots, query traces |

### Time-Series Databases

| Component | Guide                                             | Key Metrics                                            |
| --------- | ------------------------------------------------- | ------------------------------------------------------ |
| InfluxDB  | [InfluxDB](./collecting-influxdb-telemetry)       | Write throughput, query duration, storage, cardinality  |

### Key-Value & Distributed Storage

| Component | Guide                                         | Key Metrics                                        |
| --------- | --------------------------------------------- | -------------------------------------------------- |
| Aerospike | [Aerospike](./collecting-aerospike-telemetry) | Connections, transactions, memory, namespace stats  |
| etcd      | [etcd](./collecting-etcd-telemetry)           | Raft proposals, disk latency, MVCC, gRPC           |

### Vector Databases

| Component | Guide                                     | Key Metrics                                            |
|-----------|-------------------------------------------|--------------------------------------------------------|
| Qdrant    | [Qdrant](./collecting-qdrant-telemetry)   | Request rate and latency, collection points, update queue, memory and mmap ceilings |
| Milvus    | [Milvus](./collecting-milvus-telemetry)   | Request rate and error rate, search and insert latency, ingestion lag, entity counts, segment growth |
| Weaviate  | [Weaviate](./collecting-weaviate-telemetry) | REST, GraphQL and gRPC request rate and errors, query and write latency, vector index size, async index queue depth |

### Search

| Component  | Guide                                             | Key Metrics                                         |
| ---------- | ------------------------------------------------- | --------------------------------------------------- |
| Solr       | [Solr](./collecting-solr-telemetry)               | JVM heap, GC, request rates, cores, threads         |
| OpenSearch | [OpenSearch](./collecting-opensearch-telemetry)   | Cluster health, search latency, JVM, storage I/O    |

### Caching

| Component | Guide                                           | Key Metrics                                          |
| --------- | ----------------------------------------------- | ---------------------------------------------------- |
| Redis     | [Redis](./collecting-redis-telemetry)           | Memory, keyspace, commands, clients, replication     |
| Memcached | [Memcached](./collecting-memcached-telemetry)   | Hit ratio, memory, connections, evictions            |
| Varnish   | [Varnish](./collecting-varnish-telemetry)       | Cache hit/miss, backend health, connections          |

### Message Queues

| Component | Guide                                           | Key Metrics                                          |
| --------- | ----------------------------------------------- | ---------------------------------------------------- |
| RabbitMQ  | [RabbitMQ](./collecting-rabbitmq-telemetry)     | Queue depth, message rates, node memory, I/O         |
| Kafka     | [Kafka](./collecting-kafka-telemetry)           | Consumer lag, partition offsets, broker count         |
| NATS      | [NATS](./collecting-nats-telemetry)             | Connections, subscriptions, message rates, JetStream |
| Pulsar    | [Pulsar](./collecting-pulsar-telemetry)         | Broker throughput, backlog, managed ledger, storage  |
| ActiveMQ  | [ActiveMQ](./collecting-activemq-telemetry)     | Queue depth, enqueue/dequeue, producers, consumers   |
| Redpanda  | [Redpanda](./collecting-redpanda-telemetry)     | Produce/fetch throughput, partition health, Raft leadership |

### Service Discovery & Coordination

| Component | Guide                                           | Key Metrics                                      |
| --------- | ----------------------------------------------- | ------------------------------------------------ |
| Consul    | [Consul](./collecting-consul-telemetry)         | Raft consensus, service catalog, RPC, gossip     |
| ZooKeeper | [ZooKeeper](./collecting-zookeeper-telemetry)   | Connections, latency, znodes, watches, packets   |

### Secrets Management

| Component | Guide                                     | Key Metrics                                       |
| --------- | ----------------------------------------- | ------------------------------------------------- |
| Vault     | [Vault](./collecting-vault-telemetry)     | Seal operations, token lifecycle, barrier, leases |

### AI Model Serving

| Component | Guide                                   | Key Metrics                                            |
|-----------|-----------------------------------------|--------------------------------------------------------|
| vLLM      | [vLLM](./collecting-vllm-telemetry)     | KV-cache usage, request queueing, token throughput, latency phases |
| llama.cpp | [llama.cpp](./collecting-llama-cpp-telemetry) | Slot occupancy and queueing, token throughput, prompt-cache reuse, batching efficiency |

### AI Gateways

| Component       | Guide                                                  | Key Metrics                                                            |
|-----------------|--------------------------------------------------------|------------------------------------------------------------------------|
| LiteLLM Gateway | [LiteLLM Gateway](./collecting-litellm-telemetry)      | Deployment health and cooldowns, request failures, latency split, token spend |
| Bifrost         | [Bifrost](./collecting-bifrost-telemetry)              | LLM request outcomes, provider latency, token usage, streaming performance |
| Apache APISIX   | [Apache APISIX](./collecting-apisix-telemetry#collecting-ai-metrics) | Model latency, prompt and completion tokens, in-flight model calls |

### AI Agent Runtimes

| Component   | Guide                                             | Key Metrics                                        |
|-------------|---------------------------------------------------|----------------------------------------------------|
| OpenClaw    | [OpenClaw](./collecting-openclaw-telemetry)       | Run and model call latency, token usage, lane queueing, context size; traces and logs |
| Claude Code | [Claude Code](./collecting-claude-code-telemetry) | Cost and token usage per model, sessions, edit decisions, lines of code; traces and logs |
| Codex CLI   | [Codex CLI](./collecting-codex-telemetry)         | Turn duration, tokens per turn, model requests, tool calls; traces and logs |

### Distributed Compute

| Component | Guide                                   | Key Metrics                                            |
|-----------|-----------------------------------------|--------------------------------------------------------|
| Ray       | [Ray](./collecting-ray-telemetry)       | Task and actor state, cluster resources, object store and spilling, scheduler placement |

### Orchestration

| Component | Guide                                         | Key Metrics                                        |
| --------- | --------------------------------------------- | -------------------------------------------------- |
| Airflow   | [Apache Airflow](./collecting-airflow-telemetry) | Scheduler health, task outcomes, pool and executor saturation, DAG run traces |
| dbt       | [dbt](./collecting-dbt-telemetry)             | Run count, failed models and tests, model build time, run traces |
| Temporal  | [Temporal](./collecting-temporal-telemetry)   | Workflow latency, task queues, persistence, shards |
| Hatchet   | [Hatchet](./collecting-hatchet-telemetry)     | Task inflow and outcome, queue backlog, worker slot capacity, per-workflow duration |
| Restate   | [Restate](./collecting-restate-telemetry)     | Invocation rate and outcome, partition health, invoker backlog, workflow traces |
| Nomad     | [Nomad](./collecting-nomad-telemetry)         | Raft consensus, broker, RPC, job status, autopilot |

### Continuous Delivery

| Component | Guide                                       | Key Metrics                                           |
| --------- | ------------------------------------------- | ----------------------------------------------------- |
| ArgoCD    | [ArgoCD](/guides/cicd-observability/collecting-argocd-telemetry)     | App sync status, health, reconciliation, Git ops      |
| Jenkins   | [Jenkins](./collecting-jenkins-telemetry)   | Build results, executor usage, queue depth            |

### Web Servers & Proxies

| Component          | Guide                                                         | Key Metrics                                          |
| ------------------ | ------------------------------------------------------------- | ---------------------------------------------------- |
| NGINX              | [NGINX](./collecting-nginx-telemetry)                         | Connections, request rate, worker states              |
| Apache HTTP Server | [Apache HTTP Server](./collecting-apache-httpd-telemetry)     | Workers, scoreboard, request rate, bytes transferred |
| HAProxy            | [HAProxy](./collecting-haproxy-telemetry)                     | Sessions, request rate, backend health, queue depth  |
| Traefik            | [Traefik](./collecting-traefik-telemetry)                     | Entrypoint requests, TLS, router stats, open conns   |
| Envoy              | [Envoy](./collecting-envoy-telemetry)                         | Downstream connections, listeners, cluster manager   |
| Caddy              | [Caddy](./collecting-caddy-telemetry)                         | Request rates, response codes, TLS handshakes        |

### API Gateways

| Component     | Guide                                          | Key Metrics                                                     |
| ------------- | ---------------------------------------------- | --------------------------------------------------------------- |
| Apache APISIX | [Apache APISIX](./collecting-apisix-telemetry) | Per-route status and latency, rate-limit rejections, upstream health |
| Tyk Gateway   | [Tyk Gateway](./collecting-tyk-telemetry)      | Requests by API and response flag, latency split, quota and auth rejections |

### Object Storage

| Component | Guide                                     | Key Metrics                                       |
| --------- | ----------------------------------------- | ------------------------------------------------- |
| MinIO     | [MinIO](./collecting-minio-telemetry)     | Cluster capacity, drive health, S3 requests, ILM  |

### Database Proxies

| Component | Guide                                             | Key Metrics                                        |
| --------- | ------------------------------------------------- | -------------------------------------------------- |
| PgBouncer | [PgBouncer](./collecting-pgbouncer-telemetry)     | Connection pools, query throughput, client wait time |

### Containers

| Component     | Guide                                           | Key Metrics                                    |
| ------------- | ----------------------------------------------- | ---------------------------------------------- |
| Docker Engine | [Docker Engine](./collecting-docker-telemetry)  | CPU, memory, block I/O, network per container  |
| containerd    | [containerd](./collecting-containerd-telemetry) | CRI errors, image pull failures, container lifecycle latency, CPU and memory per container |
| K3s           | [K3s](./collecting-k3s-telemetry)               | API server errors, container start failures, certificate expiry, node headroom |
| RKE2          | [RKE2](./collecting-rke2-telemetry)             | API server errors, container start failures, certificate expiry, etcd leader and size, node headroom |
| CRI-O         | [CRI-O](./collecting-crio-telemetry)            | CRI call errors, image pull failures, OOM kills, pod start latency; traces |

### Java Application Servers

| Component | Guide                                           | Key Metrics                                          |
| --------- | ----------------------------------------------- | ---------------------------------------------------- |
| Tomcat    | [Tomcat](./collecting-tomcat-telemetry)         | Request rates, thread pools, sessions, network I/O   |
| Jetty     | [Jetty](./collecting-jetty-telemetry)           | Threads, I/O selects, sessions, request queue        |
| WildFly   | [WildFly](./collecting-wildfly-telemetry)       | Undertow requests, datasource pools, transactions    |

### DNS

| Component | Guide                                     | Key Metrics                                                  |
| --------- | ----------------------------------------- | ------------------------------------------------------------ |
| CoreDNS   | [CoreDNS](./collecting-coredns-telemetry) | Query rates, SERVFAIL by zone, upstream health, cache hit ratio |

### Network & IoT Devices

| Component | Guide                                       | Key Metrics                                                |
| --------- | ------------------------------------------- | --------------------------------------------------------- |
| SNMP      | [SNMP](./collecting-snmp-telemetry)         | Interface I/O, CPU/memory, UPS battery, device status      |

For MQTT, Sparkplug B, OPC-UA, and edge Collector store-and-forward
patterns, see [IoT & Edge Instrumentation](../iot/index.md).

## How Component Monitoring Works

Each component exposes metrics through one of four methods:

1. **Dedicated OTel receiver** - the Collector connects directly to the
   component's stats API (PostgreSQL, MySQL, MariaDB, MongoDB, Redis,
   RabbitMQ, Elasticsearch, CouchDB, Memcached, Apache HTTP Server,
   HAProxy, ZooKeeper, Kafka, Aerospike, Docker Engine)
2. **Prometheus scrape** - the component or a sidecar exporter exposes
   a `/metrics` endpoint that the Collector scrapes (Cassandra via
   JMX exporter, Consul, Vault, etcd, Solr, Temporal, NGINX,
   ClickHouse, NATS via prometheus-nats-exporter, Traefik, Envoy,
   MinIO, OpenSearch via prometheus-exporter plugin, PgBouncer via
   pgbouncer-exporter, Nomad, Couchbase, Pulsar, ArgoCD, Jenkins via
   Prometheus Metrics plugin, InfluxDB, Caddy, Varnish via
   prometheus_varnish_exporter, Redpanda via its native
   `/public_metrics` endpoint, Materialize via its native
   `/metrics/public` endpoint, Trino via its native `/metrics`
   endpoint, containerd via its native `/v1/metrics` endpoint, K3s via
   the kubelet's `/metrics` endpoint)
3. **JMX Scraper** - a standalone process connects to the application's
   JMX port via RMI, converts MBeans to OpenTelemetry metrics, and
   exports OTLP to the Collector (Tomcat, ActiveMQ, Jetty, WildFly).
   See [JMX Metrics Collection Guide](../collector-setup/jmx-metrics-collection-guide.md).
4. **Native OTLP push** - the component builds an OpenTelemetry SDK into
   its own processes and pushes to the Collector, so there is no endpoint
   to scrape (Apache Airflow, dbt).

Java applications using JMX have two collection approaches: the OTel
JMX Scraper (remote, OTLP-native) and the Prometheus JMX Exporter
(in-process agent). See
[JMX Metrics Collection Guide](../collector-setup/jmx-metrics-collection-guide.md)
for a detailed comparison.

NGINX also supports **distributed traces** via `nginx-module-otel` and
**log collection** via the filelog receiver.

## Next Steps

1. **Choose your component** from the tables above
2. **Follow the guide** to configure the OTel Collector receiver
3. **Create dashboards** in Scout - see
   [Create Your First Dashboard](../../guides/create-your-first-dashboard.md)
