---
title: Docker Compose OpenTelemetry Collector setup
sidebar_label: Docker Compose Setup
description:
  Run the OpenTelemetry Collector with Docker Compose. A tested compose.yaml
  and config.yaml for OTLP traces, container metrics and container logs.
keywords:
  [
    opentelemetry collector docker compose,
    otel collector docker compose,
    docker compose opentelemetry,
    docker container monitoring,
    docker observability,
  ]
tags: [docker, opentelemetry, base14 scout]
sidebar_position: 1
---

# OpenTelemetry Collector with Docker Compose

To run the OpenTelemetry Collector with Docker Compose, you need two files: a
`compose.yaml` that starts the `otel/opentelemetry-collector-contrib` image,
and a `config.yaml` that tells it what to receive and where to send it. The
setup below accepts OTLP from your apps on ports 4317 and 4318, collects
metrics and logs from every container on the host, and sends everything to
base14 Scout. It was run end to end with Collector 0.166.0.

## Prerequisites

- Docker Engine 24 or later with the Compose plugin (`docker compose`), or
  Docker Desktop
- A base14 Scout tenant, with a client ID and secret for the Collector. See
  [Scout Exporter](./scout-exporter.md) for where to find them.

## 1. Create compose.yaml

```yaml showLineNumbers title="compose.yaml"
services:
  otel-collector:
    image: otel/opentelemetry-collector-contrib:0.166.0
    command: ["--config=/etc/otelcol-contrib/config.yaml"]
    user: "0:0" # needed to read the Docker socket and container log files
    volumes:
      - ./config.yaml:/etc/otelcol-contrib/config.yaml:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
    environment:
      SCOUT_ENDPOINT: ${SCOUT_ENDPOINT}
      SCOUT_CLIENT_ID: ${SCOUT_CLIENT_ID}
      SCOUT_CLIENT_SECRET: ${SCOUT_CLIENT_SECRET}
      SCOUT_TOKEN_URL: ${SCOUT_TOKEN_URL}
    ports:
      - "4317:4317" # OTLP gRPC
      - "4318:4318" # OTLP HTTP
      - "13133:13133" # health check
    restart: unless-stopped
```

The two read-only mounts give the Collector the Docker API (for container
metrics) and the JSON log files Docker writes for each container (for logs).
If you only need OTLP from your apps, remove both mounts, the `user` line, and
the `docker_stats` and `file_log` receivers below.

## 2. Create config.yaml

```yaml showLineNumbers title="config.yaml"
extensions:
  health_check:
    endpoint: 0.0.0.0:13133
  oauth2client:
    client_id: ${env:SCOUT_CLIENT_ID}
    client_secret: ${env:SCOUT_CLIENT_SECRET}
    token_url: ${env:SCOUT_TOKEN_URL}
    expiry_buffer: 10s
    endpoint_params:
      audience: b14collector

receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318
  docker_stats:
    endpoint: unix:///var/run/docker.sock
    collection_interval: 30s
  file_log:
    include: [/var/lib/docker/containers/*/*-json.log]
    include_file_path: true
    start_at: end
    operators:
      - type: container
        format: docker
        add_metadata_from_filepath: false

processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 25
  batch: {}

exporters:
  debug:
    verbosity: basic
  otlp_http/scout:
    endpoint: ${env:SCOUT_ENDPOINT}
    auth:
      authenticator: oauth2client

service:
  extensions: [health_check, oauth2client]
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlp_http/scout, debug]
    metrics:
      receivers: [otlp, docker_stats]
      processors: [memory_limiter, batch]
      exporters: [otlp_http/scout, debug]
    logs:
      receivers: [otlp, file_log]
      processors: [memory_limiter, batch]
      exporters: [otlp_http/scout]
```

A few choices worth knowing about:

- `otlp_http` and `file_log` are the current component names. Collector
  releases before 0.149.0 call them `otlphttp` and `filelog`; 0.166.0 still
  accepts the old names but logs a deprecation warning.
- The `debug` exporter prints one line per batch, which is handy while you set
  things up. It is left out of the logs pipeline on purpose: the Collector's
  own output is a container log too, so printing logs would feed them back in.
- `start_at: end` reads only new log lines, so starting the Collector doesn't
  replay every container's history.

## 3. Add your Scout credentials

Put the values in a `.env` file next to `compose.yaml`. Compose reads it
automatically, and it keeps secrets out of the config.

```bash title=".env"
SCOUT_ENDPOINT=https://otel.play.b14.dev/__YOUR_TENANT__/otlp
SCOUT_TOKEN_URL=https://id.b14.dev/realms/__YOUR_TENANT__/protocol/openid-connect/token
SCOUT_CLIENT_ID=__YOUR_CLIENT_ID__
SCOUT_CLIENT_SECRET=__YOUR_CLIENT_SECRET__
```

Add `.env` to `.gitignore`.

## 4. Start it and check it works

```bash
docker compose up -d
curl -s localhost:13133/
```

The health check answers `{"status":"Server available",...}` once the
Collector is ready. Then send a few test spans with `telemetrygen`:

```bash
docker run --rm --network host \
  ghcr.io/open-telemetry/opentelemetry-collector-contrib/telemetrygen:v0.166.0 \
  traces --otlp-insecure --otlp-endpoint localhost:4317 --traces 3
docker compose logs otel-collector | grep '"otelcol.signal": "traces"'
```

You should see `Traces` lines from the `debug` exporter, and within 30
seconds a `Metrics` line with one resource per running container. The spans
appear in Scout under the service name `telemetrygen`.

On Docker Desktop for Mac or Windows, `--network host` may not reach the
Collector. Use `--otlp-endpoint host.docker.internal:4317` instead.

## Send telemetry from your app

Add your app to the same `compose.yaml` and point its OpenTelemetry SDK at the
Collector by service name:

```yaml
  my-app:
    image: my-app:latest
    environment:
      OTEL_SERVICE_NAME: my-app
      OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-collector:4318
      OTEL_EXPORTER_OTLP_PROTOCOL: http/protobuf
    depends_on:
      - otel-collector
```

Apps running outside Compose use `http://localhost:4318` instead. The
[framework guides](../apps/auto-instrumentation/index.md) cover the SDK setup
for each language.

## Troubleshooting

### `failed to make an HTTP request` in the Collector logs

The Collector received data but could not reach Scout. Check `SCOUT_ENDPOINT`
in `.env`, and that the container can reach the internet. Run
`docker compose config` to see the values Compose actually passes in.

### Token errors from `oauth2client`

The client ID, secret or token URL is wrong, or the client isn't allowed the
`b14collector` audience. Copy the values again from Scout and restart with
`docker compose up -d --force-recreate`.

### `permission denied` on `docker.sock` or the log files

The Collector needs `user: "0:0"` to read them, as in the compose file above.
On hosts that use rootless Docker, the socket and log paths differ: point the
mounts at your Docker data root instead.

### Container metrics but no container logs

Docker must use the default `json-file` logging driver for the `file_log`
receiver to find the logs. Check with
`docker info --format '{{.LoggingDriver}}'`.

## FAQ

### Which Collector image should I use with Docker Compose?

Use `otel/opentelemetry-collector-contrib` and pin a version, as above. The
core `otel/opentelemetry-collector` image doesn't include `docker_stats`,
`file_log` or the `oauth2client` extension.

### Which ports does the OpenTelemetry Collector use?

4317 for OTLP over gRPC and 4318 for OTLP over HTTP. This setup also exposes
13133 for the health check. You only need to publish the ports that something
outside Compose connects to.

### Do I need a Collector, or can my app send straight to Scout?

You can send straight to Scout, as described in
[sending telemetry directly to Scout](./sending-telemetry-directly-to-scout-backend.md).
A Collector is worth it when you want container metrics and logs, batching
and retries in one place, or to keep Scout credentials out of your apps.

### How do I collect Docker container logs with OpenTelemetry?

Mount `/var/lib/docker/containers` read-only and use the `file_log` receiver
with the `container` operator, as in the config above. It parses Docker's JSON
log format and keeps the original timestamp and stream (stdout or stderr).

## Related guides

- [Scout Exporter](./scout-exporter.md): authentication options for sending
  data to Scout
- [Docker Engine monitoring](../component/docker.md): every `docker_stats`
  metric and what it means
- [OpenTelemetry Collector configuration](./otel-collector-config.md):
  receivers, processors and exporters in depth
- [Linux setup](./linux-setup.md): run the Collector as a systemd service
  instead of a container
