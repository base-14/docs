---
title: Distributed tracing across services
sidebar_label: Distributed Tracing
sidebar_position: 5
description:
  How OpenTelemetry carries a trace across HTTP, Kafka and proxies, where
  traces break, header capture, error status, and sampling whole traces.
keywords:
  [
    distributed tracing,
    opentelemetry context propagation,
    traceparent,
    w3c trace context,
    kafka trace propagation,
    capture http headers opentelemetry,
    tail sampling,
    broken traces,
  ]
tags: [opentelemetry, distributed tracing, base14 scout]
---

# Distributed tracing across services

A distributed trace follows one request through every service it touches. It
holds together only if each service passes the trace context on to the next
one, and if the whole trace survives sampling. This guide covers how context
travels between services, the places where it usually gets lost, and how to
sample so that the traces you keep arrive complete in Scout.

The language guides under
[Auto Instrumentation](./auto-instrumentation/index.md) and
[Custom Instrumentation](./custom-instrumentation/index.md) show how to set
up each SDK. This page covers what happens between services.

## How a trace crosses a service boundary

Every span carries a trace ID, shared by the whole trace, and its own span ID.
When a service calls another, its instrumentation writes the current trace ID
and span ID into the outgoing request. The receiving service reads them and
makes its first span a child of the caller's span.

OpenTelemetry uses the [W3C Trace Context](https://www.w3.org/TR/trace-context/)
format by default:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             │  │                                │                └ flags (01 = sampled)
             │  └ trace ID                       └ parent span ID
             └ version
tracestate:  vendor-specific key/value pairs, passed through unchanged
```

`OTEL_PROPAGATORS` selects the formats an SDK reads and writes. The default,
`tracecontext,baggage`, adds the W3C `baggage` header for key/value pairs that
you want every downstream service to see. Keep the default unless a service in
the path only understands another format, such as B3; then list both, for
example `tracecontext,baggage,b3multi`.

If one hop does not pass the context on, the next service starts a new trace.
Scout then shows two unrelated traces where there was one request, and
nothing at query time can join them again.

## What auto-instrumentation propagates

| Runtime | Propagates without code | Guide |
|---|---|---|
| Java agent | Incoming and outgoing HTTP and gRPC, the Kafka producer and consumer, JMS, executors and Spring `@Async` | [Spring Boot](./auto-instrumentation/spring-boot.md) |
| Python | Incoming HTTP through the framework instrumentation; outgoing calls through the `requests`, `httpx`, `aiohttp-client` and `grpc` instrumentations, each installed separately; Celery tasks | [FastAPI](./auto-instrumentation/fast-api.md), [Celery](./auto-instrumentation/celery.md) |
| Node.js | Incoming and outgoing HTTP, gRPC and the common queue clients | [Node.js](./auto-instrumentation/nodejs.md) |
| Mobile and browser SDKs | `traceparent` on requests to the hosts you list in `firstPartyHosts` | [Flutter](../mobile/flutter.md), [Android](../mobile/android.md), [iOS](../mobile/ios.md) |

The host list keeps your trace IDs away from third-party APIs. Add your API
hosts to `firstPartyHosts` to see the app's request and the backend's spans in
one trace.

## Where traces break

| Where | What you see in Scout | Fix |
|---|---|---|
| An HTTP client with no instrumentation: a custom wrapper, a vendor SDK, a library whose instrumentation package is not installed | The callee's spans start their own trace | Install the instrumentation for that client, or inject context by hand |
| A message queue client with no instrumentation | Consumer spans have no parent | See [Message queues](#message-queues) |
| Python thread pools (`ThreadPoolExecutor`, `loop.run_in_executor`) | Spans from the pool have no parent | Copy the context in the caller and submit its `run`: `pool.submit(contextvars.copy_context().run, fn, *args)`. `asyncio.to_thread` does this for you, and `opentelemetry-instrumentation-threading` does it for every `ThreadPoolExecutor` and `threading.Thread`. `asyncio` tasks copy context on their own |
| Java threads started by hand | Spans from the thread have no parent | `Context.current().wrap(runnable)`, or use an executor the agent covers |
| A proxy or API gateway that drops headers | The backend trace starts at the backend, with no caller | See [Proxies and API gateways](#proxies-and-api-gateways) |
| A service sampling on its own with a non-parent-based sampler | Gaps in the middle of a trace | Use a `parentbased_*` sampler, which follows the caller's decision |

To inject or extract context by hand, use the propagation API. It writes to
and reads from any dictionary-like carrier:

```python
from opentelemetry.propagate import extract, inject

# Caller: add traceparent (and tracestate, baggage) to outgoing headers.
headers = {}
inject(headers)

# Callee: continue the caller's trace.
ctx = extract(incoming_headers)
with tracer.start_as_current_span("handle", context=ctx):
    ...
```

For Java, see
[Context Propagation](./custom-instrumentation/java.md#context-propagation).

## Message queues

A producer writes the trace context into the message headers, and the
consumer reads it back. This works even when the consumer runs minutes later.

- **Java:** the agent does this for the Kafka producer and consumer API, Kafka
  Streams, JMS and RabbitMQ without code.
- **Python Kafka:** install
  [`opentelemetry-instrumentation-confluent-kafka`](https://opentelemetry-python-contrib.readthedocs.io/en/latest/instrumentation/confluent_kafka/confluent_kafka.html),
  `opentelemetry-instrumentation-kafka-python`, or
  [`opentelemetry-instrumentation-aiokafka`](https://opentelemetry-python-contrib.readthedocs.io/en/latest/instrumentation/aiokafka/aiokafka.html).
  Without them, inject and extract by hand:

```python
from opentelemetry import trace
from opentelemetry.propagate import extract, inject
from opentelemetry.trace import SpanKind

tracer = trace.get_tracer(__name__)

# Producer
carrier = {}
inject(carrier)
producer.produce(topic, value=payload, headers=list(carrier.items()))

# Consumer (confluent-kafka returns header values as bytes)
headers = {k: v.decode() for k, v in (msg.headers() or []) if v is not None}
with tracer.start_as_current_span(
    f"process {msg.topic()}", context=extract(headers), kind=SpanKind.CONSUMER
):
    handle(msg)
```

- **Celery:** see
  [Distributed Tracing Across Async Boundaries](./auto-instrumentation/celery.md#distributed-tracing-across-async-boundaries).
- **MQTT:** see [MQTT Trace Context Propagation](../iot/mqtt-trace-propagation.md).

Set `SpanKind.CONSUMER` so Scout shows the hop as a queue rather than a direct
call. The current
[messaging conventions](https://opentelemetry.io/docs/specs/semconv/messaging/kafka/)
name the span `process <destination>`. Older instrumentation, including the
Java agent by default, emits `<destination> process`, so match what your other
services already emit.

## Proxies and API gateways

A proxy between two services must do one of two things:

- **Pass the headers through.** Forward `traceparent`, `tracestate` and
  `baggage` unchanged. Most proxies do this by default; check rules that strip
  or rewrite unknown headers.
- **Join the trace.** If the proxy has its own OpenTelemetry support, let it
  read the incoming `traceparent`, create its own span as a child, and send a
  new `traceparent` that points at that span. The trace then shows time spent
  in the proxy.

A proxy that generates a fresh `traceparent` without reading the incoming one
cuts the trace in two at that point.

## Recording request headers as span attributes

Instrumentation can copy chosen request headers onto the server span. Use it
for request IDs, tenant headers, or a header that a caller sets to flag a
request for attention. List only the headers you need: headers can carry
credentials and personal data.

| Runtime | Setting |
|---|---|
| Java agent | `OTEL_INSTRUMENTATION_HTTP_SERVER_CAPTURE_REQUEST_HEADERS=x-request-id,x-tenant` |
| Python contrib instrumentation | `OTEL_INSTRUMENTATION_HTTP_CAPTURE_HEADERS_SERVER_REQUEST=x-request-id,x-tenant` |

The Java agent also has `..._CLIENT_CAPTURE_REQUEST_HEADERS` and response
header settings; see the
[Java agent HTTP configuration](https://opentelemetry.io/docs/zero-code/java/agent/instrumentation/http/).
Python has matching `..._SERVER_RESPONSE` and `..._SANITIZE_FIELDS` variables.

:::warning The attribute name differs between Java and Python

Both record the value as a string array, but they name the attribute
differently for a header with a dash in it:

| Runtime | Header `X-Request-Id` becomes |
|---|---|
| Java agent 2.x (follows the current [HTTP conventions](https://opentelemetry.io/docs/specs/semconv/registry/attributes/http/)) | `http.request.header.x-request-id` |
| Java agent 1.x | `http.request.header.x_request_id` |
| Python contrib instrumentation | `http.request.header.x_request_id` |

A query, dashboard, alert or collector rule that reads a captured header must
match both names when both runtimes serve traffic.

:::

FastAPI 0.142 and later can trace requests with no extra package, but that
built-in telemetry cannot capture headers. To capture headers on FastAPI, use
`FastAPIInstrumentor` or zero-code `opentelemetry-instrument`; the
[FastAPI guide](./auto-instrumentation/fast-api.md#http-header-capture) covers
both.

## Marking spans as errors

Sampling rules and error panels both rely on span status. The
[HTTP conventions](https://opentelemetry.io/docs/specs/semconv/http/http-spans/)
set it as follows, and auto-instrumentation applies them:

| Span | Status ERROR when |
|---|---|
| HTTP server span | The response is 5xx. A 4xx is the caller's mistake and stays unset |
| HTTP client span | The response is 4xx or 5xx, or the request failed |
| Any span | An exception escapes the instrumented code |

Code that catches an exception and returns a fallback, retries later, or
answers 200 with an error body hides the failure from instrumentation. Set
the status yourself in those cases:

```python
from opentelemetry import trace
from opentelemetry.trace import Status, StatusCode

span = trace.get_current_span()
span.record_exception(exc)
span.set_status(Status(StatusCode.ERROR, "payment failed"))
```

Leave expected outcomes, such as a lookup that finds nothing, unset. See
[Python span status](./custom-instrumentation/python.md#span-status) and
[Java exception recording](./custom-instrumentation/java.md#exception-recording).

## Sampling whole traces

Sampling decides which traces to store. A trace is useful only if every
service's spans are kept or dropped together.

**Head sampling** decides when the trace starts. Set
`OTEL_TRACES_SAMPLER=parentbased_traceidratio` and
`OTEL_TRACES_SAMPLER_ARG=0.1` to keep 10%: the first service decides from the
trace ID, writes the decision into the `traceparent` flags, and every later
service follows it. Traces stay complete, but the decision comes before
anything has happened, so it cannot favour traces that later fail.

**Tail sampling** decides after the trace ends, in the collector's
`tail_sampling` processor, so it can keep every trace with an error or a slow
span. It only sees the spans that reach that collector. With a Daemon
Collector on each node, the node that holds the failing span keeps its part
and the other nodes drop theirs, so error traces arrive with their callers
missing. A rule based
only on the trace ID, such as `probabilistic`, still agrees across nodes
because every node hashes the same ID the same way.

To tail sample whole traces, send all spans of a trace to the same collector.
Daemon Collectors export traces through the
[load-balancing exporter](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/exporter/loadbalancingexporter),
which routes by trace ID to the Gateway Collector replicas, and the Gateway
Collector runs `tail_sampling`:

```yaml title="Daemon Collector"
exporters:
  loadbalancing:
    routing_key: traceID
    protocol:
      otlp:
        tls:
          insecure: true
    resolver:
      dns:
        # Headless Service, so DNS returns every Gateway Collector pod
        hostname: otel-gateway-headless.observability.svc.cluster.local
        port: 4317
```

```yaml title="Gateway Collector"
processors:
  tail_sampling:
    decision_wait: 30s
    decision_cache:
      sampled_cache_size: 100000
      non_sampled_cache_size: 100000
    policies:
      - name: keep-errors
        type: status_code
        status_code:
          status_codes: [ERROR]
      - name: sample-10pct
        type: probabilistic
        probabilistic:
          sampling_percentage: 10
```

`decision_wait` is how long the Gateway Collector holds a trace's spans before
deciding, and it sets most of its memory use. The decision caches let spans
that arrive later, such as a queue consumer, follow the decision already made
for their trace. Keep span metrics on the Daemon Collectors, before sampling,
so rates and latencies still count every request.

Tail sampling makes the Gateway Collector stateful. Traces reach it through
the load-balancing exporter rather than an L7 load balancer, and its replica
count is no longer a free scaling knob: changing it moves some trace IDs to
another pod, so traces in flight at that moment can split. A fixed replica
count keeps that to planned changes. The exporter's `k8s` resolver notices pod
changes faster than `dns`.
[Deployment topology](../collector-setup/collector-deployment-topology.md#scaling-the-collector)
covers the stateless default this changes.

## Checking that traces are complete

Open a trace in [traceX](../../operate/tracex/index.md) and look for spans
whose parent is missing. A missing parent at the top means a caller did not
send context, or its spans were sampled away. A trace that starts at a
backend service when you expected a client or proxy span above it points to
the same causes. Compare an error trace with a successful one for the same
endpoint: if only error traces lose their callers, sampling is splitting them.

## FAQ

### Why does my trace start at the backend instead of at the client?

A trace starts at the backend when the backend received no `traceparent`. The
client may not be instrumented, its SDK may not list the backend host in
`firstPartyHosts`, or a proxy in between may drop or regenerate the header.

### Why are error traces missing their callers when sampled traces are complete?

Error traces lose their callers when tail sampling runs separately on each
node. Only the node that saw the error keeps its spans, while a trace-ID-based
rule agrees on every node. Route all spans of a trace to one Gateway
Collector replica with the load-balancing exporter and tail sample there.

### Do downstream services need to capture the same header?

Downstream services do not need it. Once the entry service records the header
on its server span, the attribute is part of the trace, and a tail sampling
rule that sees the whole trace can act on it.

### Does head sampling keep error traces?

Head sampling does not favour error traces. It decides when the trace starts,
before any error has happened, so errors are kept at the same rate as
everything else. Use tail sampling to keep every error trace.

## Related guides

- [Auto Instrumentation](./auto-instrumentation/index.md)
- [Custom Instrumentation](./custom-instrumentation/index.md)
- [Collector deployment topology](../collector-setup/collector-deployment-topology.md)
- [Debugging OTel pipelines](../../operate/debugging-otel-pipelines.md)
- [traceX](../../operate/tracex/index.md)
