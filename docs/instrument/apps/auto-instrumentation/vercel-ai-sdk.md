---
title: Vercel AI SDK OpenTelemetry Instrumentation
sidebar_label: Vercel AI SDK
sidebar_position: 8
description:
  Trace Vercel AI SDK 7 agents with @ai-sdk/otel, add conversation IDs, logs,
  per-run cost and GenAI metrics, or instrument model calls with middleware.
keywords:
  [
    vercel ai sdk opentelemetry,
    ai sdk 7 telemetry,
    ai-sdk otel,
    registerTelemetry ai sdk,
    ToolLoopAgent tracing,
    vercel ai sdk agent observability,
    subagent fan-out tracing,
    llm cost per run,
    ai sdk enrichSpan,
    genai semantic conventions typescript,
    vercel ai sdk metrics,
    llm token tracking typescript,
    ai sdk middleware opentelemetry,
    LanguageModelV4Middleware,
    opentelemetry nodejs ai,
    ollama opentelemetry,
    gen_ai.conversation.id ai sdk,
    signal_to_metrics genai metrics,
  ]
---

# Vercel AI SDK OpenTelemetry instrumentation

AI SDK 7 emits OpenTelemetry spans through `@ai-sdk/otel`. You register it,
then add what it cannot know: the run a span belongs to, the run's cost and the
agent's fan-out. To instrument model calls yourself instead, see
[Semconv Middleware](#semconv-middleware).

The example is a Node.js service. A lead agent splits a topic into subtopics
and runs one researcher subagent per subtopic, on local Ollama models.

:::tip TL;DR

Install `@ai-sdk/otel`, start the OpenTelemetry `NodeSDK` from a module loaded
with `node --import`, and call `registerTelemetry(new OpenTelemetry())`. Each
agent run then produces `invoke_agent`, `step`, `chat` and `execute_tool`
spans and the `gen_ai.client.inference.duration` metric. `@ai-sdk/otel`
records no token metrics or logs, and it captures prompts and completions by
default. Use `enrichSpan` to add a conversation ID, a span processor to add
cost, and the collector to derive the token histograms.

:::

> **Note:** For framework-agnostic agent patterns, see
> [AI Agent Observability](../../../guides/ai-observability/agent-observability.md).
> For Python agent frameworks, see [Strands Agents](./strands-agents.md),
> [Google ADK](./google-adk.md),
> [Microsoft Agent Framework](./microsoft-agent-framework.md),
> [OpenAI Agents SDK](./openai-agents-sdk.md), [LangGraph](./langgraph.md) and
> [LlamaIndex](./llamaindex.md).

## Who This Guide Is For

- Node.js developers running agents on the Vercel AI SDK.
- Teams with a lead agent and subagents who want the fan-out in one trace.
- Teams who instrument model calls with their own middleware.

:::note Running this in production

Storing and querying these traces at production volume is what base14 Scout
does.
[Check out Scout LLM Observability](https://base14.io/scout/llm-observability).

:::

## Overview

- Register `@ai-sdk/otel` with the OpenTelemetry Node SDK.
- Read the span tree of an agent run.
- Add a conversation ID, agent role and subtopic to every AI SDK span.
- Nest subagent spans under the tool call that started them.
- Compute cost per span and per run, including simulated cost.
- Record run-level metrics with suitable bucket boundaries.
- Derive the GenAI token histograms from spans in the collector.
- Export trace-correlated logs through the pino instrumentation.
- Measure the token cost of tool definitions.
- Instrument model calls with a `LanguageModelV4Middleware`.

### Signals

| Signal | What `@ai-sdk/otel` emits | What the [example](#complete-example) adds |
| --- | --- | --- |
| Traces | `invoke_agent`, `step`, `chat` and `execute_tool` spans with GenAI attributes. | `gen_ai.conversation.id` and `base14.*` attributes through `enrichSpan`. Cost in a span processor. HTTP spans from the Node auto-instrumentations. |
| Metrics | `gen_ai.client.inference.duration`, one point per model call. Token counts are span attributes. | Six run-level instruments under `base14.*`. The `gen_ai.client.inference.operation.*` token histograms and the `gen_ai.client.inference.usage.input_tokens` and `.output_tokens` counters, derived from `chat` spans in the collector. |
| Logs | None. | `pino` records through the pino instrumentation, each with the trace and span ID. |

## Prerequisites

- Node.js 26 for the `@ai-sdk/otel` example. Bun 1.3 for the middleware
  example.
- Ollama with the example's models pulled. No provider API key is needed.
- An OpenTelemetry Collector. See
  [Docker Compose Setup](../../collector-setup/docker-compose-example.md).
- For the middleware example, Postgres with pgvector. Its Compose file starts
  one.
- A base14 Scout account, optional. Both examples run without one.

### Compatibility Matrix

| Component | `@ai-sdk/otel` example | Middleware example |
| --- | --- | --- |
| `ai` | 7.1.15 | 7.1.15 |
| Telemetry | `@ai-sdk/otel` 1.0.206 | Hand-written `LanguageModelV4Middleware` |
| Runtime | Node.js 26 | Bun 1.3.9 |
| Hono | 4.13.27 | 4.13.27 |
| `@opentelemetry/sdk-node` | 0.303.0 | 0.303.0 |
| `@opentelemetry/auto-instrumentations-node` | 0.85.0 | Not used |
| Logs | `pino` 10.4.0, `@opentelemetry/exporter-logs-otlp-http` 0.303.0 | `@opentelemetry/sdk-logs` |
| Provider | Ollama, `ollama-ai-provider-v2` 4.1.0 | Ollama by default, Anthropic, Google or OpenAI optional |
| OTel Collector contrib | 0.167.0 | 0.167.0 |
| Example | [`ai-learning-path-planner`](https://github.com/base-14/examples/tree/main/nodejs/ai-learning-path-planner) | [`ai-contract-analyzer`](https://github.com/base-14/examples/tree/main/nodejs/ai-contract-analyzer) |

Last verified 2026-12-25, with `ai` 7.1.15 and `@ai-sdk/otel` 1.0.206,
against semconv-genai v0.1.0 (2026-11-21), development stability, so
attribute names can change between releases. Pin `ai` and `@ai-sdk/otel` to
exact versions and re-check the spans and metrics after each upgrade.

## Installation

```bash showLineNumbers title="Terminal"
npm install \
  ai @ai-sdk/otel ollama-ai-provider-v2 \
  @opentelemetry/api \
  @opentelemetry/sdk-node \
  @opentelemetry/sdk-trace \
  @opentelemetry/sdk-metrics \
  @opentelemetry/sdk-logs \
  @opentelemetry/resources \
  @opentelemetry/semantic-conventions \
  @opentelemetry/auto-instrumentations-node \
  @opentelemetry/exporter-trace-otlp-http \
  @opentelemetry/exporter-metrics-otlp-http \
  @opentelemetry/exporter-logs-otlp-http \
  pino
```

Replace `ollama-ai-provider-v2` with your provider package. Pin exact versions.

## Quick Start

One agent call with one tool, traced to a collector on `localhost:4318`. It
needs these packages and the model:

```bash showLineNumbers title="Terminal"
npm install ai @ai-sdk/otel ollama-ai-provider-v2 zod \
  @opentelemetry/sdk-node @opentelemetry/exporter-trace-otlp-http
ollama pull qwen3.5:9B
```

```javascript showLineNumbers title="order-agent.mjs"
import { OpenTelemetry } from "@ai-sdk/otel";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { generateText, isStepCount, registerTelemetry, tool } from "ai";
import { createOllama } from "ollama-ai-provider-v2";
import { z } from "zod";

const sdk = new NodeSDK({ serviceName: "order-agent", traceExporter: new OTLPTraceExporter() });
sdk.start();
registerTelemetry(new OpenTelemetry());

const orderStatus = tool({
  description: "Return the shipping status of an order.",
  inputSchema: z.object({ orderId: z.string() }),
  execute: async ({ orderId }) => (orderId === "A-100" ? "shipped" : "not found"),
});

const ollama = createOllama({ baseURL: "http://localhost:11434/api" });
const { text } = await generateText({
  model: ollama("qwen3.5:9B"),
  system: "Look up the order with the orderStatus tool, then answer in one sentence.",
  prompt: "Where is order A-100?",
  tools: { orderStatus },
  stopWhen: isStepCount(3),
  telemetry: { functionId: "order-agent" },
});

console.log(text);
await sdk.shutdown();
```

Run it with `node order-agent.mjs`. The trace has `invoke_agent qwen3.5:9B` at
the root. Under it, `step 1` holds `chat qwen3.5:9B` and
`execute_tool orderStatus`, and `step 2` holds the final `chat`. The spans
carry the prompt, the tool arguments and the tool result, because
`recordInputs` and `recordOutputs` default to `true`. Set both to `false` in
`telemetry` to keep content out.

For a hosted provider, swap the model for the provider package and set its key
in the environment, for example `OPENAI_API_KEY` for `@ai-sdk/openai`. The
span tree is the same, and `gen_ai.provider.name` names the provider.

## Configuration

```mdx-code-block
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

<Tabs>
<TabItem value="module" label="Telemetry Module" default>
```

Load this module with `node --import` so it runs before the application code:

```typescript showLineNumbers title="src/telemetry.ts"
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { OpenTelemetry } from "@ai-sdk/otel";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from "@opentelemetry/semantic-conventions";
import { registerTelemetry } from "ai";
import { loadConfig } from "./config.js";
import { assertPriceModelIsKnown } from "./llm/cost.js";
import { enrichSpan, PlanCostSpanProcessor } from "./telemetry/enrich.js";

register("@opentelemetry/instrumentation/hook.mjs", import.meta.url);

const config = loadConfig();

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

assertPriceModelIsKnown(config);

const sdk = new NodeSDK({
  resource: resourceFromAttributes({
    [ATTR_SERVICE_NAME]: "ai-learning-path-planner",
    [ATTR_SERVICE_VERSION]: version,
  }),
  spanProcessors: [
    new PlanCostSpanProcessor(config),
    new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
  ],
  metricReaders: [
    new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter(),
    }),
  ],
  logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();

registerTelemetry(
  new OpenTelemetry({
    enrichSpan,
    usage: true,
  }),
);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    void sdk.shutdown().finally(() => process.exit(0));
  });
}
```

- **Loader hook.** Under ESM, register the `@opentelemetry/instrumentation`
  hook before anything imports `node:http`. Without it the HTTP server span is
  missing, while the agent spans still appear.
- **`registerTelemetry`.** Sets `@ai-sdk/otel` as the AI SDK's telemetry
  integration. It uses the global tracer the `NodeSDK` registers.
- **`usage: true`.** Adds AI SDK usage details that the `gen_ai.usage.*`
  attributes do not cover.
- **Processor order.** `PlanCostSpanProcessor` goes before the exporting
  processor, so what it writes in `onEnd` is exported.
- **`metricReaders`.** Exports the inference duration metric `@ai-sdk/otel`
  records through the global meter provider, and the run-level instruments.
- **`logRecordProcessors`.** Receives the records the pino instrumentation
  sends. `@ai-sdk/otel` emits no logs.
- **Both signals.** Handling `SIGINT` flushes the last batch when you stop the
  process with Ctrl-C.

```mdx-code-block
</TabItem>
<TabItem value="agent" label="Agent Telemetry Options">
```

Each agent has its own telemetry settings:

```typescript showLineNumbers title="src/agents/researcher.ts"
const telemetry = {
  includeRuntimeContext: PLAN_RUNTIME_CONTEXT_KEYS,
  recordInputs: deps.config.captureMessageContent,
  recordOutputs: deps.config.captureMessageContent,
};

const loop = new ToolLoopAgent({
  id: `researcher-${deps.subtopic}`,
  model,
  instructions: RESEARCHER_INSTRUCTIONS,
  tools,
  activeTools: activeToolsFor("researcher", deps.config) as ActiveTools<typeof tools>,
  stopWhen: isStepCount(6),
  providerOptions,
  runtimeContext,
  telemetry: { functionId: "researcher", ...telemetry },
});
```

- **`functionId`** becomes `gen_ai.agent.name`. The example uses `lead`,
  `lead-plan`, `researcher` and `researcher-findings`.
- **`includeRuntimeContext`** lists the runtime context keys telemetry can
  read. Unlisted keys never reach `enrichSpan`.
- **`recordInputs` and `recordOutputs`** control prompt and completion capture.
  Both default to `true`, and `@ai-sdk/otel` reads no `OTEL_*` variable. The
  example sets both from `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT`,
  which it defaults to `false`. When it is on, a span processor scrubs
  captured content of email addresses, phone numbers and IPv4 addresses
  before export.

```mdx-code-block
</TabItem>
<TabItem value="env" label="Environment Variables">
```

```bash showLineNumbers title=".env.example (excerpt)"
OLLAMA_NUM_CTX=16384
MODEL_SMALL=gemma4:e2b
MODEL_LARGE=qwen3.5:9B
PRICE_MODEL=
TOOL_CATALOGUE=deferred
MAX_SUBTOPICS=8
MAX_ESCALATIONS=2
OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=false
SCOUT_ENDPOINT=
SCOUT_CLIENT_ID=
SCOUT_CLIENT_SECRET=
SCOUT_TOKEN_URL=
SCOUT_ENVIRONMENT=development
```

The `SCOUT_*` variables are read by the collector. A host run needs no OTLP
settings, because the SDK defaults to `http://localhost:4318`. Compose sets
`OTEL_EXPORTER_OTLP_ENDPOINT` to the collector's service name.

```mdx-code-block
</TabItem>
</Tabs>
```

## What AI SDK 7 Emits

One planned run, as the collector receives it:

```text showLineNumbers title="One POST /plans request, one trace"
POST                                              server span, url.path=/plans
|-- invoke_agent qwen3.5:9B                       the lead's tool loop
|   |-- step 1
|   |   |-- chat qwen3.5:9B
|   |   `-- execute_tool corpus_map
|   |-- step 2
|   |   |-- chat qwen3.5:9B
|   |   `-- execute_tool research_subtopic
|   |       |-- invoke_agent gemma4:e2b           one researcher, one subtopic
|   |       |   `-- step 1
|   |       |       |-- chat gemma4:e2b
|   |       |       `-- execute_tool search_docs
|   |       `-- invoke_agent gemma4:e2b           the researcher's shaping call
|   |           `-- step 1
|   |               `-- chat gemma4:e2b
|   `-- step 3
|       `-- chat qwen3.5:9B
`-- invoke_agent qwen3.5:9B                       the lead's shaping call
    `-- step 1
        `-- chat qwen3.5:9B
```

| Span | One per |
| --- | --- |
| `invoke_agent <model id>` | Agent call. |
| `step <n>` | Step of the tool loop. |
| `chat <model id>` | Model call. |
| `execute_tool <tool name>` | Tool call. |

Each `chat` span also has a child HTTP client span, `POST`, for the provider
call. The HTTP server span is named for the method only, because there is no route
to name it from. Use `url.path` for the path.

Attributes on the AI SDK spans:

| Attribute | Value |
| --- | --- |
| `gen_ai.operation.name` | `invoke_agent`, `agent_step`, `chat` or `execute_tool`. |
| `gen_ai.agent.name` | The agent's `functionId`. |
| `gen_ai.provider.name` | The AI SDK provider ID, mapped for well-known providers. See [Provider Name](#provider-name). |
| `gen_ai.request.model` | The requested model ID. |
| `gen_ai.response.model` | The model ID the provider returned. |
| `gen_ai.usage.input_tokens` | Input tokens. |
| `gen_ai.usage.output_tokens` | Output tokens. |

`@ai-sdk/otel` also records `gen_ai.client.inference.duration`, one point per
model call, on a meter named `gen_ai` from the global meter provider. Its
attributes are `gen_ai.operation.name`, `gen_ai.provider.name`,
`gen_ai.request.model`, `gen_ai.response.model`, and `error.type` on a failed
call. It records no token metrics. The other metrics in this guide come from
the application and the collector.

Each agent has two `invoke_agent` spans: the tool loop and a separate
structured-output call. They are separate because the local model stops
calling tools when a response format is sent with the tool definitions.

## Enriching Spans with Runtime Context

`enrichSpan` runs when an AI SDK span starts and returns attributes to add. It
only receives the agent's runtime context, so put what you need there:

```typescript showLineNumbers title="src/telemetry/enrich.ts"
export interface PlanRuntimeContext extends Record<string, unknown> {
  planId: string;
  agentRole: "lead" | "researcher";
  toolCatalogue: "deferred" | "full";
  subtopic?: string;
}

export const PLAN_RUNTIME_CONTEXT_KEYS = {
  planId: true,
  agentRole: true,
  toolCatalogue: true,
  subtopic: true,
} as const;

export const enrichSpan: EnrichSpan = ({ runtimeContext }) => {
  if (runtimeContext === undefined) {
    return undefined;
  }

  const attributes: Attributes = {};
  const { planId, agentRole, toolCatalogue, subtopic } = runtimeContext;

  if (typeof planId === "string") {
    attributes["base14.plan.id"] = planId;
    attributes["gen_ai.conversation.id"] = planId;
  }
  if (typeof agentRole === "string") attributes["base14.agent.role"] = agentRole;
  if (typeof toolCatalogue === "string") attributes["base14.tool.catalogue"] = toolCatalogue;
  if (typeof subtopic === "string") attributes["base14.subtopic"] = subtopic;

  return attributes;
};
```

The route handler creates the plan ID and passes it into each agent's runtime
context. Researchers are built per subtopic, so theirs also carries the
subtopic.

| Attribute | On |
| --- | --- |
| `gen_ai.conversation.id` | Every AI SDK span in the run. The plan ID. |
| `base14.plan.id` | Every AI SDK span in the run. |
| `base14.agent.role` | `lead` or `researcher`. |
| `base14.subtopic` | Researcher spans. |
| `base14.tool.catalogue` | `deferred` or `full`. |

`@ai-sdk/otel` never sets `gen_ai.conversation.id`. One plan is one
conversation here, so the example uses the plan ID. In a chat app, pass the
chat or session ID in the runtime context instead.

HTTP spans come from the Node auto-instrumentations, not the AI SDK, so they
have no conversation ID or `base14.*` attributes. Filtering on
`gen_ai.conversation.id` misses the root span. Filter on the trace ID to get
the whole trace.

Use your own prefix for application attributes. `gen_ai.` belongs to the
semantic conventions.

### Provider Name

`@ai-sdk/otel` maps well-known provider IDs, such as `openai` and `anthropic`,
onto the GenAI provider names and passes the rest through.
`ollama-ai-provider-v2` reports `ollama.responses`. Wrap the model with a
`providerId` to set the name:

```typescript showLineNumbers title="src/llm/models.ts"
import { wrapLanguageModel } from "ai";
import { createOllama } from "ollama-ai-provider-v2";

const ollama = createOllama({ baseURL: config.ollamaBaseUrl });
return wrapLanguageModel({ model: ollama(modelId), middleware: {}, providerId: "ollama" });
```

The provider ID is set before any span or metric is recorded, so the spans,
the inference duration metric and the token histograms the collector derives
all carry `ollama`.

## Tracing Subagents

The lead calls the `research_subtopic` tool, and the tool's `execute` builds
and runs a researcher. The researcher's `invoke_agent` span is therefore a
child of `execute_tool research_subtopic`. No extra code is needed.

The tool also applies the caps:

- **`MAX_SUBTOPICS`.** A subtopic past the cap returns a gap and starts no
  researcher.
- **`MAX_ESCALATIONS`.** A low-confidence subtopic past the cap returns a gap
  with the small model's findings, instead of retrying on the large model.

The run-level metrics report the same counters the caps use.

Researchers started in parallel have overlapping spans. On one Ollama instance
their model calls run one at a time, so the trace shows the fan-out cost, not a
speedup.

## Per-Run Cost

Token counts do not exist when a span starts, so cost cannot come from
`enrichSpan`. A span processor adds it when the span ends:

```typescript showLineNumbers title="src/telemetry/enrich.ts"
export class PlanCostSpanProcessor implements SpanProcessor {
  constructor(private readonly config: Config) {}

  onStart(): void {}

  onEnd(span: ReadableSpan): void {
    const attributes = span.attributes;
    const inputTokens = numberAttribute(attributes, "gen_ai.usage.input_tokens");
    const outputTokens = numberAttribute(attributes, "gen_ai.usage.output_tokens");
    if (inputTokens === undefined && outputTokens === undefined) {
      return;
    }

    const modelId =
      stringAttribute(attributes, "gen_ai.response.model") ??
      stringAttribute(attributes, "gen_ai.request.model");
    if (modelId === undefined) {
      return;
    }

    const usage = usageFrom(
      inputTokens ?? 0,
      outputTokens ?? 0,
      numberAttribute(attributes, "gen_ai.usage.cache_read.input_tokens") ?? 0,
    );

    let cost: { usd: number; simulated: boolean };
    try {
      cost = costOf(usage, modelId, this.config);
    } catch {
      return;
    }

    attributes["base14.gen_ai.cost"] = cost.usd;
    attributes["base14.gen_ai.cost.simulated"] = cost.simulated;

    const planId = stringAttribute(attributes, "base14.plan.id");
    if (planId !== undefined && attributes["gen_ai.operation.name"] === "invoke_agent") {
      addRunCost(planId, cost.usd);
    }
  }

  forceFlush(): Promise<void> {
    return Promise.resolve();
  }

  shutdown(): Promise<void> {
    return Promise.resolve();
  }
}
```

- **Cost on spans.** `base14.gen_ai.cost` and `base14.gen_ai.cost.simulated`
  are set on every `chat` and `invoke_agent` span.
- **Run total from `invoke_agent` only.** `chat` spans have token counts too.
  Adding both counts every model call twice.
- **Bounded totals.** Totals are kept per plan ID, up to 1024 runs, and the
  least recently updated run is evicted first. Evicting by insertion order can
  drop a run that is still in progress.
- **No exceptions in `onEnd`.** An error there is hard to trace back to a
  request. The example checks the price configuration at startup and catches
  anything else.

When the run ends, the route handler reads its total and records it on
`base14.plan.cost`.

### Simulated Cost for Local Models

Local models have no price. The example looks up `_shared/pricing.json`:

- The model has a price row. That rate is used, `simulated: false`.
- No row and no `PRICE_MODEL`. Cost is zero, `simulated: true`.
- No row and `PRICE_MODEL` names a row. That rate is used, `simulated: true`.

With Ollama, an unset `PRICE_MODEL` defaults to `gpt-5-nano`. A `PRICE_MODEL`
that names no row stops the service at startup. Check
`base14.gen_ai.cost.simulated` before reading a cost as a real bill.

## Run-Level Metrics

Six instruments are recorded once per run, whether it is planned, declined or
failed. Recording only successful runs would hide declines and outages.

| Instrument | Type | Attributes |
| --- | --- | --- |
| `base14.plan.cost` | Histogram, USD | `catalogue`, `fanout_bucket`, `outcome` |
| `base14.plan.fanout` | Histogram, subtopics | `outcome` |
| `base14.plan.duration` | Histogram, seconds | `outcome` |
| `base14.plan.gap.count` | Counter | `reason` |
| `base14.plan.escalation.count` | Counter | `trigger` |
| `base14.gen_ai.tool_definition.tokens` | Histogram, tokens | `role`, `catalogue` |

The SDK's default histogram boundaries go from 0 to 5 in one step, so most
costs and durations land in one bucket. Set your own with `advice`:

```typescript showLineNumbers title="src/telemetry/metrics.ts"
export const COST_BOUNDARIES_USD = [0.0001, 0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1];
export const DURATION_BOUNDARIES_SECONDS = [0.1, 1, 10, 30, 60, 90, 120, 150, 180, 240, 300];
export const FANOUT_BOUNDARIES = [0, 1, 2, 3, 4, 5, 6, 8];

planCost: meter.createHistogram("base14.plan.cost", {
  unit: "USD",
  description: "Cost of one plan run, summed over the lead and every researcher.",
  advice: { explicitBucketBoundaries: COST_BOUNDARIES_USD },
}),
```

- **Create instruments lazily.** Instruments created at import time can bind to
  the no-op meter provider. The example gets the meter on first use and
  rebuilds the instruments if it changes.
- **Use fixed tag values.** Gap reasons are free text, some with numbers or
  paths. The example maps each to a fixed tag, such as `no_research` or
  `model_reported`.

## Tool Definition Cost

Tool definitions are sent with every model call, so every tool an agent can
see costs input tokens on every step.

`base14.gen_ai.tool_definition.tokens` records an estimate per role and
catalogue. No tokenizer is available for the local model, so the estimate is
the character count of the tool definitions divided by four, without the
`$schema` URL. State the divisor when you quote the number.

`TOOL_CATALOGUE=deferred` gives each agent only its own tools.
`TOOL_CATALOGUE=full` gives both agents all nine. `make measure` runs the same
request both ways:

| | Deferred | Full | Difference |
| --- | --- | --- | --- |
| First model call, input tokens | 705 | 1080 | +375 |
| Tool definition estimate, lead | 290 | 650 | +360 |
| Tool definition estimate, researcher | 361 | 650 | +289 |

Compare first calls. Whole-run totals depend on how many steps the model
takes.

## GenAI Token Metrics from the Collector

`@ai-sdk/otel` records `gen_ai.client.inference.duration` but no token
metrics, so a dashboard built on the semconv-genai v0.1.0 token histograms or
usage counters stays empty. The collector's `signal_to_metrics` connector
derives the two `gen_ai.client.inference.operation.*` histograms and the two
`gen_ai.client.inference.usage.*` counters from `chat` spans:

```yaml showLineNumbers title="config/otel-collector.yaml (excerpt)"
connectors:
  signal_to_metrics:
    spans:
      - name: gen_ai.client.inference.operation.input_tokens
        description: Input tokens per GenAI model call, from chat spans.
        unit: "{token}"
        conditions:
          - span.attributes["gen_ai.operation.name"] == "chat" and span.attributes["gen_ai.usage.input_tokens"] != nil
        attributes:
          - key: gen_ai.operation.name
          - key: gen_ai.provider.name
          - key: gen_ai.request.model
          - key: gen_ai.response.model
        histogram:
          buckets: [1, 4, 16, 64, 256, 1024, 4096, 16384, 65536, 262144, 1048576, 4194304, 16777216, 67108864]
          value: Int(span.attributes["gen_ai.usage.input_tokens"])
      # gen_ai.client.inference.operation.output_tokens reads
      # gen_ai.usage.output_tokens the same way.
      - name: gen_ai.client.inference.usage.input_tokens
        description: Input tokens used, including cached tokens, from chat spans.
        unit: "{token}"
        conditions:
          - span.attributes["gen_ai.operation.name"] == "chat" and span.attributes["gen_ai.usage.input_tokens"] != nil and span.attributes["gen_ai.usage.input_tokens"] > 0
        attributes:
          - key: gen_ai.operation.name
          - key: gen_ai.provider.name
          - key: gen_ai.request.model
          - key: gen_ai.response.model
          - key: gen_ai.token.modality
            default_value: unknown
        sum:
          value: Int(span.attributes["gen_ai.usage.input_tokens"])
          monotonic: true
      # gen_ai.client.inference.usage.output_tokens reads
      # gen_ai.usage.output_tokens the same way.

service:
  pipelines:
    traces:
      exporters: [debug, signal_to_metrics]
    metrics:
      receivers: [otlp, signal_to_metrics]
```

- **`chat` spans only.** `invoke_agent` spans carry the run's tokens summed.
  Counting both doubles every token.
- **One metric per direction.** semconv-genai v0.1.0 (2026-11-21),
  development stability, splits input and output tokens into separate
  histograms and counters.
- **Counters for totals, histograms for percentiles.** The usage counters add
  only a positive count: a `chat` span with a zero or missing count adds no
  point, while the histograms still record a zero. The spans report totals,
  so the counters carry `gen_ai.token.modality=unknown`.
- **Buckets** are the token boundaries the GenAI conventions advise.
- **Delta temporality.** The connector emits delta histograms.
- **Keep it in the traces exporters.** A second config file that replaces the
  traces `exporters` list has to include `signal_to_metrics`, or the metrics
  stop.

The example runs collector contrib 0.167.0. It also accepts the name
`signaltometrics`, with a deprecation warning.

## Logs and Trace Correlation

`@ai-sdk/otel` emits no logs. The example logs through `pino`, and the pino
instrumentation in the Node auto-instrumentations sends each record to the
logs pipeline with the active trace and span ID:

```typescript showLineNumbers title="src/log.ts"
import { pino } from "pino";

export const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });
```

```typescript showLineNumbers title="src/routes/plans.ts (excerpt)"
logger.info({ planId: id, declined }, "plan accepted");
```

- **Import order.** `src/log.ts` is imported after the telemetry module has
  started the SDK, so pino is already patched.
- **Two records per run.** `plan accepted`, then `plan finished` or
  `plan failed`, each with `planId`.
- **Keep prompts out of logs.** The example logs ids and outcomes, not the
  topic the user sent.

## Production Configuration

### OpenTelemetry Collector

The collector configuration is split into two files. The local file always
loads and exports to `debug`. The Scout file adds the Scout exporter and loads
only when credentials are set:

```yaml showLineNumbers title="compose.yaml (collector service)"
otel-collector:
  image: otel/opentelemetry-collector-contrib:0.167.0
  command: --config=/etc/otel-collector.yaml ${SCOUT_CLIENT_ID:+--config=/etc/otel-collector-scout.yaml}
  volumes:
    - ./config/otel-collector.yaml:/etc/otel-collector.yaml:ro
    - ./config/otel-collector-scout.yaml:/etc/otel-collector-scout.yaml:ro
```

`${SCOUT_CLIENT_ID:+...}` is empty when the variable is empty. With both files,
the collector merges maps and replaces lists, so each pipeline keeps its
receivers and processors and gets the Scout exporter.

```yaml showLineNumbers title="config/otel-collector-scout.yaml"
extensions:
  oauth2client:
    client_id: ${env:SCOUT_CLIENT_ID}
    client_secret: ${env:SCOUT_CLIENT_SECRET}
    token_url: ${env:SCOUT_TOKEN_URL}
    expiry_buffer: 10s
    endpoint_params:
      audience: b14collector
    timeout: 10s

exporters:
  otlp_http/b14:
    endpoint: ${env:SCOUT_ENDPOINT}
    auth:
      authenticator: oauth2client
    compression: gzip
    timeout: 30s
    retry_on_failure:
      enabled: true

service:
  extensions: [oauth2client, health_check]
  pipelines:
    traces:
      exporters: [otlp_http/b14, debug, signal_to_metrics]
    metrics:
      exporters: [otlp_http/b14, debug]
    logs:
      exporters: [otlp_http/b14, debug]
```

Leave unused `SCOUT_*` values empty. Placeholder values pass validation, so the
collector starts and then fails every export.

The local file drops health checks by `url.path`, because the server span name
has no route:

```yaml showLineNumbers title="config/otel-collector.yaml"
filter/noisy:
  error_mode: ignore
  trace_conditions:
    - 'span.attributes["url.path"] == "/health"'
    - 'span.attributes["url.path"] == "/alive"'
```

### Docker Compose

```yaml showLineNumbers title="compose.yaml (app service, excerpt)"
app:
  environment:
    OLLAMA_BASE_URL: ${OLLAMA_BASE_URL:-http://host.docker.internal:11434/api}
    OLLAMA_NUM_CTX: ${OLLAMA_NUM_CTX:-16384}
    MODEL_SMALL: ${MODEL_SMALL:-gemma4:e2b}
    MODEL_LARGE: ${MODEL_LARGE:-qwen3.5:9B}
    PRICE_MODEL: ${PRICE_MODEL:-}
    TOOL_CATALOGUE: ${TOOL_CATALOGUE:-deferred}
    OTEL_SERVICE_NAME: ai-learning-path-planner
    OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-collector:4318
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT: ${OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT:-false}
    OTEL_RESOURCE_ATTRIBUTES: service.namespace=examples,deployment.environment.name=${SCOUT_ENVIRONMENT:-development},environment=${SCOUT_ENVIRONMENT:-development}
  extra_hosts:
    - "host.docker.internal:host-gateway"
```

`OTEL_EXPORTER_OTLP_ENDPOINT` is fixed, because inside Compose the collector is
reachable only by its service name. Keep the `/api` suffix on
`OLLAMA_BASE_URL`.

### Dockerfile

```dockerfile showLineNumbers title="Dockerfile"
CMD ["node", "--import", "./dist/telemetry.js", "dist/index.js"]
```

Without `--import`, the service runs but exports nothing.

## Known Gaps

As of AI SDK 7.1.15 and `@ai-sdk/otel` 1.0.206, verified 2026-12-25:

- **No token metrics.** Token counts are span attributes only. Derive the
  token histograms in the collector, as above.
- **No logs.** Use a logging library with an OpenTelemetry instrumentation,
  such as pino.
- **No `error.type` on spans.** A failed call gets error status and a recorded
  exception, plus `http.response.status_code` when the provider returned one.
  Group failures by the exception type. The inference duration metric carries
  `error.type`.
- **No `server.address` or `server.port`** on `chat` spans. The child HTTP
  client span has them.
- **Provider names are mapped only for well-known providers.** Ollama arrives
  as `ollama.responses`. Wrap the model with a `providerId`.
- **No `gen_ai.conversation.id`.** Set it through `enrichSpan`.
- **Content capture is on by default.** `recordInputs` and `recordOutputs`
  default to `true`, and no `OTEL_*` variable changes that.
- **`OTEL_SEMCONV_STABILITY_OPT_IN` is not read.** The attribute names are
  fixed by the `@ai-sdk/otel` version.

## What to Look For in Scout

### Follow one plan across the lead and its researchers

Filter spans on `gen_ai.conversation.id` with the `id` from the response's
`accepted` line.
Each researcher's `invoke_agent gemma4:e2b` sits under
`execute_tool research_subtopic` in the lead's trace, with its own
`base14.subtopic`.

### Find failed runs and why

Filter spans on `status = Error` and read the recorded exception. There is no
`error.type` to group on. `base14.plan.gap.count` grouped by `reason` separates
a model that never called a tool (`no_tool_call`) from an outage
(`service_error`). The `plan failed` log record carries the error and links to
the trace.

### Read tokens and cost by model

Sum `gen_ai.client.inference.usage.input_tokens` and `.output_tokens`
grouped by `gen_ai.request.model`, and chart the
`gen_ai.client.inference.operation.*` histograms for tokens per call. For
cost, sum
`base14.gen_ai.cost` on `invoke_agent` spans, or read `base14.plan.cost` per
run. Check
`base14.gen_ai.cost.simulated` before reading a cost as a bill.

### Compare the tool catalogues

Group `base14.gen_ai.tool_definition.tokens` and the input tokens of each
first `chat` span by `base14.tool.catalogue`. `full` sends every tool
definition on every step.

### Go from a log line to its trace

Open the trace ID on a `plan accepted` or `plan finished` record. From a
trace, filter logs by trace ID or by `planId`.

## Production Patterns

- **Turn content capture off.** Set `recordInputs` and `recordOutputs` to
  `false` on every agent. They default to `true`. Token counts are recorded
  either way.
- **Redact in the collector.** Use the `attributes` or `transform` processor
  to remove fields such as `gen_ai.input.messages` before export.
- **Set a conversation ID.** Put your chat or session ID in the runtime
  context and map it to `gen_ai.conversation.id` in `enrichSpan`.
- **Sum cost from `invoke_agent` spans only.** `chat` spans repeat the same
  tokens. Mark borrowed rates as simulated.
- **No keys in telemetry.** Provider keys come from the environment and are
  not set as attributes. The example starts a hosted provider only with
  `ALLOW_HOSTED_PROVIDER=true`.
- **Batch every signal and flush on exit.** Spans and logs go through batch
  processors. Call `sdk.shutdown()` on `SIGTERM` and `SIGINT`.
- **Span count grows with steps.** Each loop step adds a `step` and a `chat`
  span, each tool call one more, and each subagent its own tree.

## Running Your Application

```mdx-code-block
<Tabs>
<TabItem value="docker" label="Docker" default>
```

```bash showLineNumbers
cp .env.example .env
ollama pull qwen3.5:9B
ollama pull gemma4:e2b
make docker-up

curl -sN -X POST http://localhost:3000/plans \
  -H 'Content-Type: application/json' \
  -d '{"topic": "OpenTelemetry tracing for Node.js services"}'

make verify
```

```mdx-code-block
</TabItem>
<TabItem value="host" label="Host">
```

```bash showLineNumbers
npm install
npm run build
make start
```

The collector must be running on `http://localhost:4318`.

```mdx-code-block
</TabItem>
</Tabs>
```

`make verify` runs a plan and a declined topic, then checks the spans,
attributes, log records, the six instruments and the three derived GenAI metrics
in the collector's `debug` output. It does not need Scout.

## Troubleshooting

### No HTTP server span

The ESM loader hook was registered after `node:http` was imported. Register it
at the top of the module loaded with `node --import`.

### No spans from the container

The container started without `--import ./dist/telemetry.js`. Check the
Dockerfile `CMD`.

### Runtime context attributes are missing

The key is not listed in `includeRuntimeContext`, or the agent has no
`runtimeContext`. Both are needed.

### Cost attributes are missing

The cost processor is registered after the exporting processor. Put it ahead
of the `BatchSpanProcessor` in `spanProcessors`.

### Every cost is zero

The model has no price row and no `PRICE_MODEL` applies. Set `PRICE_MODEL` to a
model ID in `_shared/pricing.json`.

### A run returns no output

The context window is too small. Ollama defaults to 4096 tokens, which a lead
run exceeds. The example sets `OLLAMA_NUM_CTX=16384`.

### No `gen_ai.client.inference.operation.*` or `.usage.*` token metrics

`signal_to_metrics` is missing from the traces `exporters` list, often because
a second config file replaced the list. Add it back, and keep it in the metrics
`receivers`.

### No `gen_ai.client.inference.duration` metric

The `NodeSDK` has no `metricReaders`, or the SDK started after the first
model call. `@ai-sdk/otel` records through the global meter provider, which
the SDK registers in `sdk.start()`.

### No log records in the collector

The logger was imported before the telemetry module started the SDK, or
`logRecordProcessors` is not set. Load the telemetry module with
`node --import`.

### No traces in Scout

Check that all four `SCOUT_*` variables are set for the collector, that it
loaded the second config file, and that `docker compose logs otel-collector`
shows no export errors.

## Semconv Middleware

`@ai-sdk/otel` traces the agent loop. When you call models directly and want
one GenAI span per model call that you control, with retries, cost and
metrics in the same place, leave `@ai-sdk/otel` out and wrap each model in a
`LanguageModelV4Middleware`.

The
[`ai-contract-analyzer`](https://github.com/base-14/examples/tree/main/nodejs/ai-contract-analyzer)
example does this on Bun with AI SDK 7. It uses Ollama by default and supports
Anthropic, Google and OpenAI, with retries and provider fallback.

```typescript showLineNumbers title="src/llm/middleware.ts"
import type { LanguageModelV4, LanguageModelV4Middleware } from "@ai-sdk/provider";
import { SpanKind, trace } from "@opentelemetry/api";
import { wrapLanguageModel } from "ai";

const tracer = trace.getTracer("ai-contract-analyzer");

export function createSemconvMiddleware(
  target: ProviderTarget,
  pricing?: ModelPricing,
): LanguageModelV4Middleware {
  return {
    specificationVersion: "v4",
    async wrapGenerate({ doGenerate, model }) {
      const modelId = model.modelId;
      const metricAttrs = {
        "gen_ai.operation.name": "chat",
        "gen_ai.provider.name": target.semconvName,
        "gen_ai.request.model": modelId,
      };

      return tracer.startActiveSpan(
        `chat ${modelId}`,
        {
          kind: SpanKind.CLIENT,
          attributes: {
            ...metricAttrs,
            "server.address": target.serverAddress,
            "server.port": target.serverPort,
          },
        },
        async (span) => {
          const startMs = Date.now();
          const result = await doGenerate();

          const inputTokens = result.usage.inputTokens.total ?? 0;
          const outputTokens = result.usage.outputTokens.total ?? 0;
          if (result.response?.modelId)
            span.setAttribute("gen_ai.response.model", result.response.modelId);
          span.setAttribute("gen_ai.usage.input_tokens", inputTokens);
          span.setAttribute("gen_ai.usage.output_tokens", outputTokens);

          inputTokensHistogram.record(inputTokens, metricAttrs);
          outputTokensHistogram.record(outputTokens, metricAttrs);
          recordUsage(result.usage, metricAttrs);
          inferenceDurationHistogram.record((Date.now() - startMs) / 1000, metricAttrs);

          span.end();
          return result;
        },
      );
    },
  };
}

export function withSemconv(
  model: LanguageModelV4,
  target: ProviderTarget,
  pricing?: ModelPricing,
): LanguageModelV4 {
  return wrapLanguageModel({ model, middleware: createSemconvMiddleware(target, pricing) });
}
```

The full middleware in the example also:

- Retries with backoff.
- Sets `error.type` and an error status on failure, and records the token
  histograms (as 0) and the duration with that `error.type`.
- Adds the reported counts to the `gen_ai.client.inference.usage.*` counters
  in `recordUsage`, skipping zero or missing counts: input and output, plus
  `cache_read`, `cache_write` and `reasoning` when the provider reports them.
- Records cost.
- Adds a `gen_ai.client.inference.operation.details` event when capture is on.
  The content follows the semconv message structure, with roles, text parts,
  tool calls and tool responses. Each string inside it is scrubbed of email
  addresses, phone numbers and IPv4 addresses and capped
  at 1000 characters for input, 2000 for output and 500 for system
  instructions, and the whole is recorded as a JSON string, since OpenTelemetry
  JS span event attributes take only simple values.

The example's embeddings and retrieval wrappers record
`gen_ai.client.embeddings.duration`,
`gen_ai.client.embeddings.operation.input_tokens` and
`gen_ai.retrieval.duration` the same way.

`withFallback` switches to a second provider when the first one's retries run
out. The failed call and the successful call appear as two `chat` spans.

| | Middleware | `@ai-sdk/otel` |
| --- | --- | --- |
| Spans | One `chat` span per model call, written by you. | Agent, step, chat and tool spans from the SDK. |
| Metrics | `gen_ai.client.inference.operation.*` token histograms, `gen_ai.client.inference.usage.*` counters and `gen_ai.client.inference.duration` from the middleware. | `gen_ai.client.inference.duration`. Derive the token histograms and counters in the collector. |
| Streaming | Needs `wrapStream` as well. | Included. |
| Run context | Set attributes on your own spans. | `enrichSpan` with runtime context. |

## FAQ

### Does AI SDK 7 emit OpenTelemetry spans by itself?

AI SDK 7 emits spans through `@ai-sdk/otel`. After
`registerTelemetry(new OpenTelemetry())`,
each `ToolLoopAgent`, `generateText` or `streamText` call produces
`invoke_agent`, `step`, `chat` and `execute_tool` spans.

### Does `@ai-sdk/otel` record metrics?

`@ai-sdk/otel` records `gen_ai.client.inference.duration` through the global
meter provider. It records no token metrics. Derive the
`gen_ai.client.inference.operation.*` token histograms and the
`gen_ai.client.inference.usage.*` counters from `chat` spans with
the collector's `signal_to_metrics` connector, and record run-level metrics in
your application.

### Does `@ai-sdk/otel` export logs?

`@ai-sdk/otel` exports no logs. Log with a library that has an OpenTelemetry
instrumentation, such as pino, and add a log record processor to the
`NodeSDK`. Each record then
carries the trace and span ID.

### Does AI SDK 7 read `OTEL_SEMCONV_STABILITY_OPT_IN`?

AI SDK 7 does not read `OTEL_SEMCONV_STABILITY_OPT_IN` or any other `OTEL_*`
variable. Its attribute names are set by the `@ai-sdk/otel` version. Pin
`@ai-sdk/otel` and re-check the spans after each upgrade.

### How do I set `gen_ai.conversation.id`?

Set `gen_ai.conversation.id` by returning it from `enrichSpan`. Pass your
chat or session ID in the agent's runtime context and list the key in
`includeRuntimeContext`.

### How do I add my own attributes to AI SDK spans?

Pass `enrichSpan` to the `OpenTelemetry` constructor. It receives the agent's
runtime context. List each key you use in `includeRuntimeContext`.

### Why is `gen_ai.agent.name` not my agent's ID?

It comes from the telemetry `functionId`, not the agent `id`. Set `functionId`
on each agent.

### How do I track the cost of one agent run?

Add the run ID with `enrichSpan`. Compute cost in a span processor's `onEnd`
and sum it per run ID over `invoke_agent` spans only.

### How do I report cost for a local model?

Borrow a hosted model's rate and mark the cost as simulated. The example sets
`base14.gen_ai.cost.simulated=true`.

### Why do subagent spans nest under a tool span?

The subagent runs inside the tool's `execute`, so the tool span is its parent.

### Why is the HTTP server span missing under ESM?

The loader hook was registered after `node:http` was imported. Register it at
the top of the module loaded with `node --import`.

### Which AI SDK versions does this guide cover?

AI SDK 7, with `@ai-sdk/otel` or with a `LanguageModelV4Middleware` in
[Semconv Middleware](#semconv-middleware).

### Can I see prompts and completions in traces?

AI SDK 7 records prompts and completions in traces by default.
`recordInputs` and `recordOutputs` on the agent's telemetry settings default
to `true`. Set both to `false` to keep
content out.

### Can I use this with Next.js, Express or Fastify?

Yes. AI SDK telemetry does not depend on the HTTP framework. Start the
OpenTelemetry SDK before the framework loads. See [Next.js](./nextjs-scout.md)
and [Express](./express.md).

## What's Next?

### Related Guides

- [AI Agent Observability](../../../guides/ai-observability/agent-observability.md)
  \- agent timelines, conversation IDs and multi-agent patterns.
- [LLM Observability](../../../guides/ai-observability/llm-observability.md) -
  token and cost metrics and evaluation, in Python.
- [Mastra](./mastra.md) - the same example's agents on Mastra, through
  `@mastra/otel-bridge`.
- [Node.js Custom Instrumentation](../custom-instrumentation/javascript-node.md)
  \- manual spans and metrics.

### Scout Platform Features

- [Creating Alerts](../../../guides/creating-alerts-with-logx.md) - alert on
  run cost, failure rate or duration.
- [Dashboard Creation](../../../guides/create-your-first-dashboard.md) - chart
  cost, fan-out and tool definition tokens.
- [All framework guides](/instrument/apps/auto-instrumentation/) -
  Auto-instrumentation overview for every language

## Complete Example

### `@ai-sdk/otel`

```text showLineNumbers
ai-learning-path-planner/
├── src/
│   ├── telemetry.ts            # NodeSDK, loader hook, registerTelemetry
│   ├── log.ts                  # pino logger
│   ├── telemetry/
│   │   ├── enrich.ts           # enrichSpan, cost span processor
│   │   └── metrics.ts          # Six run-level instruments
│   ├── agents/
│   │   ├── lead.ts             # Lead ToolLoopAgent and shaping call
│   │   └── researcher.ts       # Researcher subagent per subtopic
│   ├── tools/
│   │   ├── research-subtopic.ts # Fan-out tool, caps
│   │   └── catalogue.ts        # Deferred and full tool catalogues
│   ├── llm/cost.ts             # Real and simulated cost
│   └── routes/plans.ts         # POST /plans, run id, metric recording
├── config/
│   ├── otel-collector.yaml     # Local pipelines, GenAI metrics connector
│   └── otel-collector-scout.yaml
├── scripts/
│   ├── verify-scout.sh         # Span, attribute and metric assertions
│   └── measure-catalogue.sh    # Deferred against full
├── compose.yaml
└── Dockerfile
```

Source:
[`nodejs/ai-learning-path-planner`](https://github.com/base-14/examples/tree/main/nodejs/ai-learning-path-planner).

### Middleware

A `LanguageModelV4Middleware`, a multi-stage pipeline, pgvector retrieval,
retries and provider fallback on Bun:
[`nodejs/ai-contract-analyzer`](https://github.com/base-14/examples/tree/main/nodejs/ai-contract-analyzer).

## References

- [Vercel AI SDK telemetry](https://ai-sdk.dev/docs/ai-sdk-core/telemetry)
- [OpenTelemetry GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai/tree/main/docs/gen-ai)
- [OpenTelemetry JavaScript SDK](https://opentelemetry.io/docs/languages/js/)
- [OpenTelemetry Collector configuration](https://opentelemetry.io/docs/collector/configuration/)
