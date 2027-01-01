---
title: OpenTelemetry GenAI metrics reference
sidebar_label: GenAI metrics reference
sidebar_position: 11
description:
  Every OpenTelemetry GenAI and MCP metric in one place, with units,
  attributes and buckets, from semantic-conventions-genai v0.1.0.
keywords:
  [
    opentelemetry genai metrics,
    opentelemetry llm metrics,
    gen_ai metrics,
    opentelemetry llm metrics taxonomy,
    gen_ai.client.token.usage,
    gen_ai.client.inference.duration,
    genai semantic conventions,
    mcp metrics opentelemetry,
  ]
---

# OpenTelemetry GenAI metrics reference

OpenTelemetry defines 26 metrics for generative AI: 22 `gen_ai.*` metrics for
model calls, embeddings, model servers, agents, tools and retrieval, and 4
`mcp.*` metrics for the Model Context Protocol. Token usage is counted with
one counter per token type, and every duration is a histogram in seconds. None
of them measures cost. All 26 are at development stability, so names can
change between releases.

_Last verified 2026-12-25 against
[open-telemetry/semantic-conventions-genai](https://github.com/open-telemetry/semantic-conventions-genai/tree/v0.1.0)
v0.1.0 (2026-11-21), development stability._

:::note Where the GenAI conventions live

The GenAI, MCP and OpenAI conventions live in their own repository,
`open-telemetry/semantic-conventions-genai`. The core semantic-conventions
repository, from v1.42.0 on, keeps only "moved" notices and deprecated
definitions. If your instrumentation emits `gen_ai.client.token.usage`, it
follows the older core conventions; see [Replaced names](#replaced-names).

:::

## The GenAI metrics taxonomy at a glance

| Group | Metrics | Measures |
| --- | --- | --- |
| [Client inference](#client-inference-metrics) | 10 | Model call duration, streaming speed and token usage |
| [Embeddings](#embeddings-metrics) | 2 | Embeddings call duration and input tokens |
| [Other client operations](#other-client-operations) | 1 | Any GenAI operation without its own metric |
| [Model server](#model-server-metrics) | 3 | Request duration, time to first token, time per output token |
| [Agents](#agent-metrics) | 4 | Agent run duration, model calls and tool calls per run |
| [Tools and retrieval](#tool-and-retrieval-metrics) | 2 | Tool execution and retrieval pipeline duration |
| [MCP](#mcp-metrics) | 4 | MCP operation and session duration, client and server side |

Most client metrics share the same attributes:

- **Required:** `gen_ai.operation.name` (for example `chat`) and
  `gen_ai.provider.name` (for example `openai`, `anthropic`, `aws.bedrock`).
- **Conditionally required:** `gen_ai.request.model` when known,
  `error.type` when the call failed, and `server.port` when `server.address`
  is set.
- **Recommended:** `gen_ai.response.model` and `server.address`.

The tables below call this the **standard set**.

## Client inference metrics

These cover calls to a model for chat, text completion or content generation.

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `gen_ai.client.inference.duration` | Histogram | `s` | Whole inference call, from request to full response, error or cancellation | Standard set |
| `gen_ai.client.inference.time_to_first_chunk` | Histogram | `s` | Time to the first streamed chunk (streaming only) | Standard set, no `error.type` |
| `gen_ai.client.inference.time_per_output_chunk` | Histogram | `s` | Time between chunks after the first (streaming only) | Standard set, no `error.type` |
| `gen_ai.client.inference.usage.input_tokens` | Counter | `{token}` | Input tokens, cached tokens included | Standard set + `gen_ai.token.modality` |
| `gen_ai.client.inference.usage.output_tokens` | Counter | `{token}` | Output tokens, reasoning tokens included | Standard set + `gen_ai.token.modality` |
| `gen_ai.client.inference.usage.cache_read.input_tokens` | Counter | `{token}` | Input tokens served from the provider's cache | Standard set + `gen_ai.token.modality` |
| `gen_ai.client.inference.usage.cache_write.input_tokens` | Counter | `{token}` | Input tokens written to the provider's cache | Standard set + `gen_ai.token.modality` |
| `gen_ai.client.inference.usage.reasoning.output_tokens` | Counter | `{token}` | Output tokens spent on reasoning | Standard set, no modality |
| `gen_ai.client.inference.operation.input_tokens` | Histogram | `{token}` | Input tokens per call, for percentiles | Standard set |
| `gen_ai.client.inference.operation.output_tokens` | Histogram | `{token}` | Output tokens per call, for percentiles | Standard set |

Two rules that are easy to miss:

- **Counters for totals, histograms for outliers.** Sum the `usage.*`
  counters for spend and usage. Use the `operation.*` histograms for p95 and
  p99 tokens per call; the spec says not to use them for totals.
- **Cache and reasoning are subsets.** `cache_read` and `cache_write` are part
  of `input_tokens`, and `reasoning` is part of `output_tokens`. Adding them on
  top counts those tokens twice.

`gen_ai.token.modality` is `text`, `image`, `audio` or `unknown`. When a
provider reports billable and used token counts separately, instrumentation
must report the billable count.

## Embeddings metrics

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `gen_ai.client.embeddings.duration` | Histogram | `s` | Whole embeddings call | Standard set |
| `gen_ai.client.embeddings.operation.input_tokens` | Histogram | `{token}` | Input tokens per embeddings call | Standard set |

There is no embeddings token counter. Total embeddings usage comes from the
sum of the histogram.

## Other client operations

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `gen_ai.client.operation.duration` | Histogram | `s` | Any GenAI operation without its own metric, such as memory operations or `create_agent` | `gen_ai.operation.name` required; `gen_ai.provider.name` when a provider is called; rest of the standard set |

Inference, embeddings, tools, agents and retrieval each have a dedicated
duration metric, so they do not record on this one.

## Model server metrics

For teams running their own model servers, such as vLLM or llama.cpp behind an
OpenAI-compatible API.

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `gen_ai.server.request.duration` | Histogram | `s` | Server-side request time, to the last byte or last output token | Standard set |
| `gen_ai.server.time_to_first_token` | Histogram | `s` | Time to generate the first token, successful requests only | Standard set, no `error.type` |
| `gen_ai.server.time_per_output_token` | Histogram | `s` | Time per output token after the first (the decode phase), successful requests only | Standard set, no `error.type` |

## Agent metrics

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `gen_ai.invoke_agent.duration` | Histogram | `s` | One in-process agent or workflow run (LangChain, ADK, CrewAI and similar), up to 24 hours | `gen_ai.operation.name`; `gen_ai.agent.name` when known; `error.type` on failure |
| `gen_ai.client.invoke_agent.duration` | Histogram | `s` | A call to a remote agent running in another process or service | Standard set + `gen_ai.agent.name` |
| `gen_ai.invoke_agent.inference_calls` | Histogram | `{inference_call}` | Model calls one agent run makes itself, failures included | `gen_ai.operation.name`, `gen_ai.agent.name` |
| `gen_ai.invoke_agent.tool_calls` | Histogram | `{tool_call}` | Client-side tool calls one agent run triggers itself | `gen_ai.operation.name`, `gen_ai.agent.name` |

Sub-agents count their own calls, retries count once per logical call, and
provider-side tools such as built-in web search are not counted as tool calls.
Workflows are recorded on `gen_ai.invoke_agent.duration` with
`gen_ai.operation.name` set to `invoke_workflow`.

## Tool and retrieval metrics

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `gen_ai.execute_tool.duration` | Histogram | `s` | One tool execution | `gen_ai.tool.name` required; `gen_ai.tool.type`, `gen_ai.agent.name`, `error.type` |
| `gen_ai.retrieval.duration` | Histogram | `s` | A retrieval pipeline, from query to returned documents | `gen_ai.operation.name`; `error.type` on failure |

`gen_ai.execute_tool.duration` carries neither `gen_ai.operation.name` nor
`gen_ai.provider.name`.

## MCP metrics

| Metric | Type | Unit | What it measures | Attributes |
| --- | --- | --- | --- | --- |
| `mcp.client.operation.duration` | Histogram | `s` | An MCP request or notification, as the sender sees it | `mcp.method.name` required; `gen_ai.tool.name` or `gen_ai.prompt.name` when relevant; `error.type`, `rpc.status_code` on errors |
| `mcp.server.operation.duration` | Histogram | `s` | The same operation, as the receiver sees it | Same as the client metric, without `server.address` |
| `mcp.client.session.duration` | Histogram | `s` | A whole MCP session, client side | `mcp.protocol.version`; `error.type` if the session ends in an error |
| `mcp.server.session.duration` | Histogram | `s` | A whole MCP session, server side | Same as the client session metric |

For a tool call, `gen_ai.operation.name` on the MCP operation metrics should be
`execute_tool`. `mcp.resource.uri` is the only opt-in attribute in the whole
GenAI metric set.

## Recommended histogram buckets

| Applies to | Buckets |
| --- | --- |
| Most `s` durations (inference, embeddings, server request, remote agents, tools, retrieval, other operations) | 0.01, 0.02, 0.04, 0.08, 0.16, 0.32, 0.64, 1.28, 2.56, 5.12, 10.24, 20.48, 40.96, 81.92 |
| `gen_ai.invoke_agent.duration` | 0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.4, 12.8, 25.6, 51.2, 102.4, 204.8, 409.6, 900, 1800, 3600, 7200, 14400, 43200, 86400 |
| `gen_ai.server.time_to_first_token` | 0.001, 0.005, 0.01, 0.02, 0.04, 0.06, 0.08, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10 |
| `gen_ai.server.time_per_output_token` | 0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.75, 1, 2.5 |
| MCP durations | 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60, 120, 300 |
| Token histograms | 1, 4, 16, 64, 256, 1024, 4096, 16384, 65536, 262144, 1048576, 4194304, 16777216, 67108864 |
| Agent `inference_calls` and `tool_calls` | 1, 2, 4, 8, 16, 32, 64, 128 |

Unreleased changes on the repository's main branch replace the duration
buckets with decimal steps. The Python `opentelemetry-util-genai` 1.4b0
package uses them for its client duration, streaming chunk and tool
histograms: 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60. Pin your
instrumentation to a release, not to main.

## Is there an OpenTelemetry metric for LLM cost?

No. The GenAI conventions define no cost or price metric and no cost
attribute. The spec describes the token counters as a proxy for cost: you
multiply them by a price table you maintain.

The base14 guides add cost on top of the standard metrics: a
`base14.gen_ai.cost_usd` attribute on each chat span and a `base14.gen_ai.cost`
counter, both computed from token counts and a price table. Scout then shows
tokens and cost per model, agent and service next to the traces. The
[LLM observability guide](./llm-observability.md) shows how to set this up.

## Replaced names

Instrumentation written against semantic-conventions v1.41 or earlier uses the
names on the left. v0.1.0 uses the names on the right.

| Older name | v0.1.0 name |
| --- | --- |
| `gen_ai.client.token.usage` (histogram split by `gen_ai.token.type`) | The five `gen_ai.client.inference.usage.*` counters and the two `gen_ai.client.inference.operation.*` histograms; for embeddings, `gen_ai.client.embeddings.operation.input_tokens` |
| `gen_ai.client.operation.time_to_first_chunk` | `gen_ai.client.inference.time_to_first_chunk` |
| `gen_ai.client.operation.time_per_output_chunk` | `gen_ai.client.inference.time_per_output_chunk` |
| `gen_ai.client.operation.duration` for inference, embeddings, tools, agents and retrieval | The dedicated duration metric for each |
| `gen_ai.invoke_workflow.duration` and `gen_ai.workflow.name` | `gen_ai.invoke_agent.duration` with `gen_ai.operation.name=invoke_workflow` and `gen_ai.agent.name` |
| `gen_ai.system` attribute | `gen_ai.provider.name` (renamed in v1.37.0) |
| `gen_ai.usage.cache_creation.input_tokens` | `gen_ai.usage.cache_write.input_tokens` |
| Provider value `mistral_ai` | `mistral` |

v0.1.0 has no `gen_ai.token.type` attribute. Each token type has its own
counter.

## Which names libraries emit

Libraries move to v0.1.0 at their own pace, so one service can carry both sets
of names. These are the GenAI metric names each library emitted in the base14
example runs on 2026-12-25.

| Source | GenAI metric names |
| --- | --- |
| OpenTelemetry Python GenAI packages 1.4b0 (`opentelemetry-util-genai` 1.4b0) | v0.1.0 names: `gen_ai.client.inference.*`, `gen_ai.client.embeddings.*`, `gen_ai.retrieval.duration`, `gen_ai.invoke_agent.*`, `gen_ai.execute_tool.duration` |
| Google ADK 2.14.1 | `gen_ai.client.operation.duration`, `gen_ai.client.token.usage`, `gen_ai.invoke_workflow.duration`, and v0.1.0 names for the token counters and histograms, agents and tools |
| Microsoft Agent Framework 1.27.0 (Python) | `gen_ai.client.operation.duration`, `gen_ai.client.token.usage` |
| Microsoft Agent Framework 1.29.0 (.NET, through Microsoft.Extensions.AI 11.1.0) | `gen_ai.client.operation.duration`, `gen_ai.client.token.usage`, `gen_ai.client.operation.time_to_first_chunk`, `gen_ai.client.operation.time_per_output_chunk` |
| Pydantic AI 2.83.0 | `gen_ai.client.token.usage` |
| Spring AI 2.0.2 (Micrometer, through the OpenTelemetry Java agent) | `gen_ai.client.token.usage`, `gen_ai.client.operation` |
| `@ai-sdk/otel` 1.0.206 | `gen_ai.client.inference.duration` |
| Strands Agents 1.69.0 | None under `gen_ai.*`; its own `strands.*` metrics |
| Mastra 1.91.0 (`@mastra/otel-bridge` 1.6.7) | None; spans only |

Hand-written instrumentation in the base14 Go, Rust, Node.js and Java examples
records the v0.1.0 names. Where a library emits older names beside them, the
framework guide labels which names come from the library.

## FAQ

### What replaced gen_ai.client.token.usage?

One counter per token type: `gen_ai.client.inference.usage.input_tokens`,
`.output_tokens`, `.cache_read.input_tokens`, `.cache_write.input_tokens` and
`.reasoning.output_tokens`, plus two per-call histograms for percentiles. The
old histogram and its `gen_ai.token.type` attribute are not part of
semantic-conventions-genai v0.1.0.

### Are the OpenTelemetry GenAI metrics stable?

No. Every GenAI and MCP metric is at development stability in v0.1.0, and the
main branch already has breaking changes queued. Pin the semantic-conventions
version your instrumentation library uses and check its changelog when you
upgrade.

### Which metric should I use for time to first token?

On the client, `gen_ai.client.inference.time_to_first_chunk`, recorded only
for streaming calls. On a model server you run, `gen_ai.server.time_to_first_token`.

### How do I count tokens used by agents?

Agent runs don't have their own token metric. The model calls inside the run
record the inference counters; filter or group them by `gen_ai.agent.name`
where your instrumentation sets it. `gen_ai.invoke_agent.inference_calls`
tells you how many model calls each run made.

## Related guides

- [LLM observability with OpenTelemetry](./llm-observability.md)
- [AI agent observability](./agent-observability.md)
- [Spring AI OpenTelemetry instrumentation](./spring-ai-llm-observability.md)
- [LangGraph OpenTelemetry instrumentation](../../instrument/apps/auto-instrumentation/langgraph.md)
- [Claude Code monitoring](../../instrument/component/claude-code.md)
- [OpenAI Codex CLI monitoring](../../instrument/component/codex.md)
