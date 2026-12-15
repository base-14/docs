---
title:
  Send AI Agent Traces to base14 Evals - Span Shape, Trace Attributes and
  Checklist
sidebar_label: Send Agent Traces to Evals
sidebar_position: 12
description:
  Send LLM and AI agent traces through the Scout Collector to base14 Evals.
  Which spans reach Evals, the attributes it reads, trace-level tags for
  evaluation rules, and Python and TypeScript examples.
keywords:
  [
    base14 evals,
    llm evaluation,
    llm as a judge,
    ai agent evals,
    agent trace evaluation,
    gen_ai operation name,
    genai semantic conventions,
    invoke_agent span,
    execute_tool span,
    llm tracing opentelemetry,
    online evaluation,
    base14 scout,
  ]
---

# Send AI Agent Traces to base14 Evals

base14 Evals scores your agents' traces with LLM judges and shows them as
traces, sessions and tool calls. Your application sends the traces as
ordinary OpenTelemetry spans to the Scout Collector you already run. The
app needs no Evals keys and no extra SDK: the collector authenticates and
forwards the spans.

One rule decides what reaches Evals: **a span must carry
`gen_ai.operation.name`**. Spans without it still appear in Scout traces,
but Evals never receives them.

```text showLineNumbers title="Where agent spans go"
your agent (OTel SDK + GenAI spans)
  └─ OTLP ─> Scout Collector
               ├─> Scout traces        every span
               └─> base14 Evals        spans with gen_ai.operation.name
                     └─ LLM judges score them
```

This page covers what Evals needs from your spans. For instrumenting a
specific framework, start from the [AI Observability](./index.md) guides and
come back here for the Evals-specific attributes.

## Prerequisites

- A Scout Collector receiving OTLP from your application. See
  [collector setup](../../instrument/collector-setup/docker-compose-example.md).
- base14 Evals enabled for your account. Contact base14 support if the Evals
  page is missing from Scout.
- An OpenTelemetry SDK in your application, or a framework with built-in
  OpenTelemetry support.

## Span Shape: One Agent Turn Is One Trace

Model each agent turn as one trace with three kinds of span, and set
`gen_ai.operation.name` on every one of them:

| Span | `gen_ai.operation.name` | Span name | Shows in Evals as |
| --- | --- | --- | --- |
| Agent turn | `invoke_agent` | `invoke_agent {agent}` | Agent observation |
| Each model call | `chat` (or `text_completion`, `embeddings`) | `chat {model}` | Generation, with usage and cost |
| Each tool call | `execute_tool` | `execute_tool {tool}` | Tool observation |

Model and tool spans must be children of the agent span, in the same trace.
When an agent calls a sub-agent, nest another `invoke_agent` span under the
caller. The [AI Agent Observability](./agent-observability.md) guide covers
this shape in depth.

## Attributes Evals Reads

Evals reads prompts, responses and usage from span attributes. They feed the
conversation view, cost, and the `{{input}}` and `{{output}}` variables of
LLM judges.

| Attribute | On | Need | Value |
| --- | --- | --- | --- |
| `gen_ai.operation.name` | all | Required | See the span table above |
| `gen_ai.request.model` | chat | Required | Model ID, for example `gpt-4.1`. Cost is priced from it |
| `gen_ai.provider.name` | chat | Recommended | `openai`, `anthropic`, `aws.bedrock` |
| `gen_ai.system_instructions` | chat | Recommended | The system prompt, as JSON parts |
| `gen_ai.input.messages` | chat | Required for judges | JSON array of `{role, parts: [{type: "text", content}]}` |
| `gen_ai.output.messages` | chat | Required for judges | Same shape. Tool calls as parts `{type: "tool_call", id, name, arguments}` |
| `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens` | chat | Required for cost | Integers. Add `gen_ai.usage.cache_read.input_tokens` when the provider reports it |
| `gen_ai.request.temperature`, `gen_ai.request.max_tokens` | chat | Optional | Shown as model parameters |
| `gen_ai.response.finish_reasons` | chat | Optional | For example `["stop"]` |
| `gen_ai.agent.name` | invoke_agent | Recommended | A stable agent name |
| `gen_ai.conversation.id` | all | Recommended | Thread or run ID. Use the same value as the session ID below |
| `gen_ai.tool.name`, `gen_ai.tool.call.id` | execute_tool | Required | Tool name and call ID |
| `gen_ai.tool.call.arguments`, `gen_ai.tool.call.result` | execute_tool | Recommended | JSON strings, shown as the tool's input and output |

Write tool calls as `tool_call` parts in `gen_ai.output.messages`. Evals then
knows which tools a generation called, and an evaluation rule can target, for
example, only runs that called `send_email`.

Attribute values over 128 KiB are truncated, not dropped. Very long prompts
keep their first 128 KiB.

## Trace-Level Tags for Evaluation Rules

Evaluation rules and filters in Evals select traces by name, tags,
environment, session, user and metadata. Evals reads these from the
following attributes, the same keys the Langfuse SDKs write:

| Attribute | Use it for | Example |
| --- | --- | --- |
| `langfuse.trace.name` | Which agent or workflow this is. Rules filter on it | `support-agent` |
| `langfuse.trace.tags` | String array to slice traces by | `["support", "tier:pro"]` |
| `langfuse.session.id` | Groups the turns of one conversation | Chat or thread ID |
| `langfuse.user.id` | End user, as an opaque ID, never an email | `u_8412` |
| `langfuse.environment` | Keeps production, staging and test apart | `production` |
| `langfuse.release` | The code version that produced the trace | `1.14.2+3f9c2a` |
| `langfuse.trace.metadata.<key>` | Any string to filter on later | `langfuse.trace.metadata.prompt_version` |

`session.id` and `user.id` are accepted as well.

:::warning Set the tags on every GenAI span
Evals receives only GenAI spans. Tags set on an HTTP or job root span never
reach it, and rules then match nothing. Stamp the tags on every span of the
turn from a span processor, as the examples below do. `service.name` is not
available to evaluation rules either.
:::

## Examples

Point the exporter at your Scout Collector: the agent on the same host, or
the gateway service in your cluster. Replace the agent name, model and
endpoint with your own.

### Python

```python showLineNumbers title="tracing.py"
import json
import os
from contextvars import ContextVar

from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import (
    OTLPSpanExporter,
)
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import SpanProcessor, TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

turn_tags: ContextVar[dict] = ContextVar("turn_tags", default={})


class EvalsTagger(SpanProcessor):
    def on_start(self, span, parent_context=None):
        for key, value in turn_tags.get().items():
            span.set_attribute(key, value)


provider = TracerProvider(
    resource=Resource.create({"service.name": "support-agent"})
)
provider.add_span_processor(EvalsTagger())
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
trace.set_tracer_provider(provider)
tracer = trace.get_tracer("gen_ai")


def run_turn(thread_id: str, user_id: str, question: str):
    token = turn_tags.set({
        "langfuse.trace.name": "support-agent",
        "langfuse.trace.tags": ["support"],
        "langfuse.session.id": thread_id,
        "langfuse.user.id": user_id,
        "langfuse.environment": "production",
        "langfuse.release": os.environ.get("APP_VERSION", "dev"),
        "gen_ai.conversation.id": thread_id,
    })
    try:
        with tracer.start_as_current_span("invoke_agent support-agent") as agent:
            agent.set_attribute("gen_ai.operation.name", "invoke_agent")
            agent.set_attribute("gen_ai.agent.name", "support-agent")
            messages = [
                {"role": "user", "parts": [{"type": "text", "content": question}]}
            ]
            with tracer.start_as_current_span("chat gpt-4.1") as llm:
                llm.set_attribute("gen_ai.operation.name", "chat")
                llm.set_attribute("gen_ai.provider.name", "openai")
                llm.set_attribute("gen_ai.request.model", "gpt-4.1")
                llm.set_attribute("gen_ai.input.messages", json.dumps(messages))
                response = call_model(messages)
                llm.set_attribute(
                    "gen_ai.output.messages", json.dumps(response.messages)
                )
                llm.set_attribute("gen_ai.usage.input_tokens", response.input_tokens)
                llm.set_attribute("gen_ai.usage.output_tokens", response.output_tokens)
            for call in response.tool_calls:
                with tracer.start_as_current_span(f"execute_tool {call.name}") as tool:
                    tool.set_attribute("gen_ai.operation.name", "execute_tool")
                    tool.set_attribute("gen_ai.tool.name", call.name)
                    tool.set_attribute("gen_ai.tool.call.id", call.id)
                    tool.set_attribute(
                        "gen_ai.tool.call.arguments", json.dumps(call.args)
                    )
                    tool.set_attribute(
                        "gen_ai.tool.call.result", json.dumps(run_tool(call))
                    )
            return response
    finally:
        turn_tags.reset(token)
```

`call_model` and `run_tool` stand for your own code. With an
auto-instrumentation library, keep `EvalsTagger` and the `invoke_agent`
wrapper and let the library write the `chat` spans. Call
`provider.shutdown()` on exit so buffered spans are sent.

### TypeScript

```typescript showLineNumbers title="tracing.ts"
import { context, createContextKey, trace } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchSpanProcessor,
  NodeTracerProvider,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-node";

const TAGS = createContextKey("evals.tags");

const evalsTagger: SpanProcessor = {
  onStart(span, ctx) {
    const tags = (ctx.getValue(TAGS) ?? {}) as Record<string, string | string[]>;
    for (const [key, value] of Object.entries(tags)) span.setAttribute(key, value);
  },
  onEnd() {},
  shutdown: async () => {},
  forceFlush: async () => {},
};

const provider = new NodeTracerProvider({
  resource: resourceFromAttributes({ "service.name": "support-agent" }),
  spanProcessors: [evalsTagger, new BatchSpanProcessor(new OTLPTraceExporter())],
});
provider.register();
process.on("SIGTERM", () => provider.shutdown());

const tracer = trace.getTracer("gen_ai");

export function runTurn(threadId: string, userId: string, question: string) {
  const ctx = context.active().setValue(TAGS, {
    "langfuse.trace.name": "support-agent",
    "langfuse.trace.tags": ["support"],
    "langfuse.session.id": threadId,
    "langfuse.user.id": userId,
    "langfuse.environment": "production",
    "langfuse.release": process.env.APP_VERSION ?? "dev",
    "gen_ai.conversation.id": threadId,
  });
  return context.with(ctx, () =>
    tracer.startActiveSpan("invoke_agent support-agent", async (agent) => {
      agent.setAttribute("gen_ai.operation.name", "invoke_agent");
      agent.setAttribute("gen_ai.agent.name", "support-agent");
      try {
        return await agentLoop(question);
      } finally {
        agent.end();
      }
    }),
  );
}
```

`agentLoop` stands for your own code; give its model and tool spans the
attributes from the Python example.

### Environment Variables

```bash showLineNumbers title="Terminal"
export OTEL_SERVICE_NAME=support-agent
export OTEL_EXPORTER_OTLP_ENDPOINT=http://<scout-collector-host>:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=production

# The OpenTelemetry GenAI instrumentations record prompts and responses
# only with these set
export OTEL_SEMCONV_STABILITY_OPT_IN=gen_ai_latest_experimental
export OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=true
```

OTLP over gRPC on port 4317 works as well.

## Instrumentation Libraries

Instrumentation that follows the GenAI semantic conventions reaches Evals
unchanged. Libraries that use their own attribute names need one extra step.

| Library | Reaches Evals as is | Note |
| --- | --- | --- |
| Hand-written GenAI spans (above) | Yes | Full control over span shape and tags |
| OpenTelemetry GenAI instrumentations (`opentelemetry-instrumentation-openai-v2` and others) | Yes | Turn on message content capture |
| [Pydantic AI](../../instrument/apps/auto-instrumentation/pydantic-ai.md) | Yes | Emits `invoke_agent`, `chat` and `execute_tool` |
| [Vercel AI SDK 7](../../instrument/apps/auto-instrumentation/vercel-ai-sdk.md) with `@ai-sdk/otel` | Yes | Agent, step, chat and tool spans |
| [Other framework guides](./index.md#guides) | Usually | Check that every span you want evaluated has `gen_ai.operation.name` |
| Langfuse SDK, exporting to the collector | With a span processor | Its observations have no operation name. Set it from `langfuse.observation.type` before export: `agent` as `invoke_agent`, `generation` as `chat`, `tool` as `execute_tool` |
| OpenInference (Arize), older OpenLLMetry | No | Their spans have no `gen_ai.operation.name`. Add it in a span processor, or move to a GenAI semantic conventions instrumentation |

## Troubleshooting

- **Spans show in Scout but not in Evals.** The span has no
  `gen_ai.operation.name`. Open one span in Scout traces and check its
  attributes.
- **Evaluation rules match nothing.** The trace tags are only on a
  non-GenAI root span, or the rule filters on an attribute Evals does not
  receive.
- **Judges get an empty input or output.** Message content capture is off,
  or the messages went out as span events only. Send
  `gen_ai.input.messages` and `gen_ai.output.messages` as attributes.
- **No cost.** `gen_ai.request.model` is missing, or the model has no price
  in Evals. Contact base14 support with the model ID.
- **Spans lost on deploy.** Flush the tracer provider on shutdown. The batch
  processor holds a few seconds of spans in memory.
- **A change does not show on old traces.** Traces are processed once when
  they arrive. Send a new turn to see the change.

Prompts and responses are stored as sent. Redact personal data in your
application or a span processor before export, and use opaque user IDs. See
[Content Capture, PII and Security](./agent-observability.md#content-capture-pii-and-security).

## Checklist

1. The OpenTelemetry SDK exports OTLP to your Scout Collector, with
   `service.name` set.
2. Every agent turn is one `invoke_agent` span with `chat` and
   `execute_tool` children.
3. Every GenAI span has `gen_ai.operation.name`. Model spans also have the
   model, messages and token usage.
4. Trace name, tags, session, user, environment and release are on every
   GenAI span.
5. Message content capture is on, with personal data redacted.
6. The tracer provider flushes on shutdown.
7. A test turn appears in Scout traces, then in Evals under Traces within a
   couple of minutes, with input, output, tools and cost filled in.

## FAQ

### Do I need an API key for base14 Evals in my application?

No, your application needs no Evals key. It sends OTLP to the base14
collector, which authenticates with base14 and forwards the GenAI spans to
Evals.

### Why do my agent spans appear in Scout traces but not in base14 Evals?

Evals receives only spans that carry `gen_ai.operation.name`. Add it to every
agent, model and tool span, either directly or in a span processor.

### Can I send traces straight to Evals instead of through the collector?

No, send them through the Scout Collector. Evals has no public OTLP
endpoint of its own.

## See Also

- [AI Observability](./index.md)
- [AI Agent Observability](./agent-observability.md)
- [LLM Observability](./llm-observability.md)
- [Collector setup](../../instrument/collector-setup/docker-compose-example.md)
