---
title: "Elixir APM: Phoenix OpenTelemetry instrumentation"
sidebar_label: Elixir Phoenix
sidebar_position: 32
description:
  Elixir APM with OpenTelemetry. Trace Phoenix requests, LiveView mounts and
  Ecto queries with opentelemetry_phoenix 2.0 and Bandit, tested end to end.
keywords:
  [
    elixir apm,
    elixir opentelemetry,
    elixir opentelemetry instrumentation,
    phoenix opentelemetry,
    opentelemetry_phoenix,
    opentelemetry_ecto,
    opentelemetry_bandit,
    phoenix observability,
    ecto monitoring,
    phoenix distributed tracing,
  ]
---

# Elixir APM: Phoenix OpenTelemetry instrumentation

To add APM to an Elixir Phoenix app with OpenTelemetry, add five Hex packages
(`opentelemetry`, `opentelemetry_exporter`, `opentelemetry_phoenix`,
`opentelemetry_bandit` and `opentelemetry_ecto`), call three `setup` functions
before your supervisor starts, and point the OTLP exporter at a Collector.
Every request then produces a server span named after its route, with LiveView
mounts and Ecto queries as child spans.

Tested with Elixir 1.20.5 on Erlang/OTP 29, Phoenix 1.8.17, Bandit 1.15.0,
`opentelemetry` 1.7.0, `opentelemetry_exporter` 1.11.0, `opentelemetry_phoenix`
2.0.1, `opentelemetry_bandit` 0.3.0 and `opentelemetry_ecto` 1.2.0, using the
[phoenix18-ecto3-postgres example](https://github.com/base-14/examples/tree/main/elixir/phoenix18-ecto3-postgres)
and Collector 0.166.0.

:::tip TL;DR

Add the five packages to `mix.exs`. In `Application.start/2`, call
`OpentelemetryBandit.setup()`, `OpentelemetryPhoenix.setup(adapter: :bandit)`
and `OpentelemetryEcto.setup([:my_app, :repo])`. Set the exporter endpoint in
`config/runtime.exs`.

:::

:::note Running this in production

Storing and querying this data at production volume is what base14 Scout does.
[See APM in base14 Scout](https://base14.io/scout/apm).

:::

## What OpenTelemetry covers in Elixir

The Erlang/Elixir SDK supports traces as stable. Metrics and logs are still in
development, according to the
[OpenTelemetry language status](https://opentelemetry.io/docs/languages/) on
December 10, 2026. This guide covers traces. Keep Phoenix's
`telemetry_metrics` setup for metrics in the meantime.

## Elixir APM options

| Package on Hex | Built on OpenTelemetry | Sends to |
| --- | --- | --- |
| [`opentelemetry`](https://hex.pm/packages/opentelemetry) + `opentelemetry_phoenix` (this guide) | Yes | Any OTLP backend, such as base14 Scout |
| [`appsignal`](https://hex.pm/packages/appsignal) | No | AppSignal |
| [`new_relic_agent`](https://hex.pm/packages/new_relic_agent) | No | New Relic |
| [`sentry`](https://hex.pm/packages/sentry) | No | Sentry |
| [`spandex`](https://hex.pm/packages/spandex) | No | Datadog (no release since October 2022) |

base14 Scout is not the same product as Scout APM, which publishes the
`scout_apm` package.

## Prerequisites

- Elixir 1.15 or later, which Phoenix 1.8 requires (tested on 1.20.5)
- A Phoenix application served by Bandit, the default web server for new apps
  since Phoenix 1.7.11
- An OpenTelemetry Collector that accepts OTLP over HTTP on port 4318. See
  [Docker Compose Setup](../../collector-setup/docker-compose-example.md).

## 1. Add the packages

```elixir title="mix.exs" showLineNumbers
defp deps do
  [
    # ...your existing deps
    {:opentelemetry, "~> 1.7"},
    {:opentelemetry_exporter, "~> 1.11"},
    {:opentelemetry_phoenix, "~> 2.0"},
    {:opentelemetry_bandit, "~> 0.3"},
    {:opentelemetry_ecto, "~> 1.2"}
  ]
end
```

```bash
mix deps.get
```

`opentelemetry_phoenix` 2.0 only sees the part of a request that reaches
Phoenix. `opentelemetry_bandit` creates the server span for the whole request,
so requests that never reach a route, such as a 404, still produce a span.

## 2. Call the setup functions

Call them in `start/2`, before the supervisor starts its children:

```elixir title="lib/my_app/application.ex" showLineNumbers
def start(_type, _args) do
  OpentelemetryBandit.setup()
  OpentelemetryPhoenix.setup(adapter: :bandit)
  OpentelemetryEcto.setup([:my_app, :repo])

  children = [
    MyAppWeb.Telemetry,
    MyApp.Repo,
    {Phoenix.PubSub, name: MyApp.PubSub},
    MyAppWeb.Endpoint
  ]

  Supervisor.start_link(children, strategy: :one_for_one, name: MyApp.Supervisor)
end
```

The list passed to `OpentelemetryEcto.setup/1` is your Repo's telemetry
prefix: your app name and `:repo` for a Repo named `MyApp.Repo`.

`OpentelemetryPhoenix` relies on the `Plug.Telemetry` plug that new Phoenix
apps already have in their endpoint. Check that this line is there:

```elixir title="lib/my_app_web/endpoint.ex"
plug Plug.Telemetry, event_prefix: [:phoenix, :endpoint]
```

## 3. Configure the exporter

```elixir title="config/runtime.exs" showLineNumbers
import Config

config :opentelemetry,
  resource: [
    service: [
      name: "my_app",
      version: "1.0.0"
    ]
  ]

config :opentelemetry_exporter,
  otlp_protocol: :http_protobuf,
  otlp_endpoint: System.get_env("OTEL_EXPORTER_OTLP_ENDPOINT") || "http://localhost:4318"
```

Set `OTEL_EXPORTER_OTLP_ENDPOINT` to your Collector, for example
`http://otel-collector:4318` in Docker Compose.

## What you'll see

One page load of the example's LiveView chat produced these spans:

| Span | Kind | From | Notable attributes |
| --- | --- | --- | --- |
| `GET /` | Server | `opentelemetry_bandit` | `http.route`, `url.path`, `http.response.status_code` |
| `ChatAppWeb.ChatLive.mount` | Server | `opentelemetry_phoenix` | Named after the LiveView module and callback |
| `chat_app.repo.query:messages` | Client | `opentelemetry_ecto` | `db.system` = `postgresql`, query, queue and decode times in microseconds |

A request to a path with no route produced a bare `GET` server span from Bandit
and nothing from Phoenix, which is the gap `opentelemetry_bandit` closes.

## Troubleshooting

### `the dependency is not locked` when building a Docker image

```text
Unchecked dependencies for environment dev:
* opentelemetry_bandit (Hex package)
  the dependency is not locked. To generate the "mix.lock" file run "mix deps.get"
```

You added a package, but the image still has the old `mix.lock`. Run
`mix deps.get` locally and commit the updated `mix.lock`, or run
`mix deps.get` again after the `COPY . .` step in the Dockerfile.

### Phoenix spans appear but there's no server span

`OpentelemetryBandit.setup()` isn't being called, or `opentelemetry_bandit`
isn't in `mix.exs`. If your app runs on Cowboy instead of Bandit, use
[`opentelemetry_cowboy`](https://hex.pm/packages/opentelemetry_cowboy) and
follow its README.

### No Ecto spans

The prefix passed to `OpentelemetryEcto.setup/1` must match your Repo. For
`MyApp.Repo` it is `[:my_app, :repo]`.

## FAQ

### How do I instrument an Elixir application with OpenTelemetry?

Add `opentelemetry`, `opentelemetry_exporter` and the instrumentation packages
for your libraries (`opentelemetry_phoenix`, `opentelemetry_bandit`,
`opentelemetry_ecto`) to `mix.exs`, call each package's `setup` function in
`Application.start/2`, and configure the OTLP endpoint in
`config/runtime.exs`, as shown above.

### What changed in opentelemetry_phoenix 2.0?

`OpentelemetryPhoenix.setup/1` now takes the web server adapter, for example
`setup(adapter: :bandit)`, and the README asks you to install
`opentelemetry_bandit` or `opentelemetry_cowboy` for the full request span.
Guides written for 1.x call `setup()` with no arguments.

### Can I send Elixir traces to any APM backend?

Yes. The exporter speaks OTLP, so the same setup works with any backend that
accepts OTLP, including base14 Scout, either directly or through an
OpenTelemetry Collector.

## References

- [OpenTelemetry Erlang/Elixir documentation](https://opentelemetry.io/docs/languages/erlang/)
- [opentelemetry_phoenix on Hex](https://hex.pm/packages/opentelemetry_phoenix)
- [Sample Phoenix application with OpenTelemetry](https://github.com/base-14/examples/tree/main/elixir/phoenix18-ecto3-postgres)

## Related Guides

- [All framework guides](/instrument/apps/auto-instrumentation/) -
  Auto-instrumentation overview for every language
- [Docker Compose Setup](../../collector-setup/docker-compose-example.md) - Set
  up a Collector for local development
- [Kubernetes Helm Setup](../../collector-setup/kubernetes-helm-setup.md) -
  Deploy the Collector on Kubernetes
