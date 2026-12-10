---
title: OpenTelemetry JavaScript Browser Instrumentation
sidebar_label: Browser JavaScript
sidebar_position: 0
description:
  OpenTelemetry JavaScript browser instrumentation for web applications.
  Manual tracing, metrics, and logs with the browser OTel SDK, exported to
  base14 Scout.
keywords:
  [
    opentelemetry javascript,
    opentelemetry browser instrumentation,
    opentelemetry browser,
    browser monitoring,
    javascript instrumentation,
    frontend monitoring,
    browser rum,
    web application monitoring,
  ]
---

# Browser JavaScript custom instrumentation with OpenTelemetry

This guide provides instructions for setting up **custom instrumentation** for
JavaScript browser applications using the OpenTelemetry JavaScript SDK.

:::tip Building with React or Next.js?

You do not need manual instrumentation. `@base-14/scout-react` ships
zero-config browser RUM that captures clicks, route changes, fetch and XHR
calls, errors, Core Web Vitals, and long tasks with a single
`Scout.initialize()` call. See the
[React guide](../auto-instrumentation/react.md) or the
[Next.js guide](../auto-instrumentation/nextjs.md).

Use this guide for vanilla JavaScript, or when you need control over exactly
which spans are produced.

:::

## Overview

This guide demonstrates how to:

- Set up OpenTelemetry custom instrumentation for JavaScript browser
  applications
- Export telemetry data to Scout

> **Note:** Auto instrumentation does not support metrics. To collect meaningful
> metrics, you need to implement them manually.

:::note Running this in production

Storing and querying these sessions at production volume is what base14 Scout
does. [Check out Scout RUM](https://base14.io/scout/rum).

:::

## Prerequisites

- Node.js 22.15 or later for the build (OpenTelemetry JS SDK 3 needs it)
- JavaScript browser application setup
- Scout Collector setup

## Required Packages

Install the following packages:

```bash
npm install @opentelemetry/api
npm install @opentelemetry/sdk-trace
npm install @opentelemetry/sdk-metrics
npm install @opentelemetry/sdk-logs
npm install @opentelemetry/context-zone
npm install @opentelemetry/core
npm install @opentelemetry/exporter-trace-otlp-http
npm install @opentelemetry/exporter-metrics-otlp-http
npm install @opentelemetry/exporter-logs-otlp-http
npm install @opentelemetry/resources
npm install @opentelemetry/semantic-conventions
```

These commands install OpenTelemetry JS SDK 3. It has no `WebTracerProvider`
and no `register()`. You create a `TracerProvider` and set the global tracer
provider, context manager and propagator yourself, as shown below.

## Custom Instrumentation Setup (`telemetry.js`)

```javascript
// src/telemetry.js
import { TracerProvider, BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from "@opentelemetry/semantic-conventions";
import { ZoneContextManager } from "@opentelemetry/context-zone";
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from "@opentelemetry/core";
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import {
  LoggerProvider,
  SimpleLogRecordProcessor,
} from "@opentelemetry/sdk-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import {
  context,
  logs,
  metrics,
  propagation,
  trace,
} from "@opentelemetry/api";

const collectorUrl = "http://<scout-collector-endpoint>:4318";

export const setupTelemetry = () => {
  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: "react-service",
    [ATTR_SERVICE_VERSION]: "1.0.0",
  });

  // Trace setup
  const tracerProvider = new TracerProvider({
    resource,
    spanProcessors: [
      new BatchSpanProcessor({
        exporter: new OTLPTraceExporter({ url: `${collectorUrl}/v1/traces` }),
      }),
    ],
  });
  trace.setGlobalTracerProvider(tracerProvider);

  // Keep the active span across setTimeout, promises and DOM events
  const contextManager = new ZoneContextManager();
  contextManager.enable();
  context.setGlobalContextManager(contextManager);

  // Send W3C traceparent and baggage headers on outgoing requests
  propagation.setGlobalPropagator(
    new CompositePropagator({
      propagators: [
        new W3CTraceContextPropagator(),
        new W3CBaggagePropagator(),
      ],
    }),
  );

  // Metric setup
  const meterProvider = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${collectorUrl}/v1/metrics` }),
        exportIntervalMillis: 10000,
      }),
    ],
  });
  metrics.setGlobalMeterProvider(meterProvider);

  // Log setup
  const loggerProvider = new LoggerProvider({
    resource,
    processors: [
      new SimpleLogRecordProcessor({
        exporter: new OTLPLogExporter({ url: `${collectorUrl}/v1/logs` }),
      }),
    ],
  });
  logs.setGlobalLoggerProvider(loggerProvider);

  return { tracerProvider, meterProvider, loggerProvider };
};
```

The `ZoneContextManager` keeps the active span across `setTimeout`, promises
and DOM events, so a span started in a callback gets the right parent. Replace
`<scout-collector-endpoint>` with your collector host.

### Initialize in index.js

```js
// src/index.js
import React from "react";
import ReactDOM from "react-dom";
import App from "./App";
import { setupTelemetry } from "./telemetry";

setupTelemetry();

ReactDOM.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
  document.getElementById("root"),
);
```

## Custom Tracing Example

```javascript
import { trace } from "@opentelemetry/api";

async function checkServiceHealth() {
  // Get the tracer from the global tracer provider set in the setupTelemetry function
  const tracer = trace.getTracer("health-service");
  const span = tracer.startSpan("checkServiceHealth");

  try {
    span.setAttribute("health.check", "ping");
    const res = await fetch("/ping");
    const data = await res.json();
    return data;
  } catch (error) {
    // handle error
    throw error;
  } finally {
    span.end();
  }
}
```

## Custom Metrics Example

```javascript
import { metrics } from "@opentelemetry/api";
// Gets the meter from the global meter provider set in the setupTelemetry function
const meter = metrics.getMeter("react-app");
const renderCount = meter.createCounter("component.render.count");

function TrackedComponent() {
  useEffect(() => {
    renderCount.add(1, { component: "TrackedComponent" });
  }, []);

  return <div>Tracked!</div>;
}
```

## Configuration

### CORS Headers for Otel Collector

Add the following CORS headers to the Otel Collector configuration:

```yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
        cors:
          allowed_origins:
            - "https://example.com"
```

> View these traces in Scout dashboards.

## References

[Sample react application with OTel instrumentation](https://github.com/base14/react-custom-instrumentation)

## Related Guides

- [Docker Compose Setup](../../collector-setup/docker-compose-example.md) - Set
  up collector for local development
- [React Auto-Instrumentation](../auto-instrumentation/react.md) -
  Zero-config browser RUM for React applications
- [Scout RUM](../../../operate/rum/getting-started.md) - Query sessions,
  errors, and screen performance once telemetry is flowing
- [Kubernetes Helm Setup](../../collector-setup/kubernetes-helm-setup.md) -
  Production deployment
