---
title: "AI observability: LLM and agent tracing"
sidebar_label: AI Observability
sidebar_position: 8
description:
  Instrument AI and LLM apps with OpenTelemetry. Trace LLM calls, track tokens
  and costs, monitor agent pipelines with base14 Scout.
keywords:
  [
    ai observability,
    llm observability,
    llm opentelemetry,
    ai application monitoring,
    genai semantic conventions,
    llm tracing,
    llm cost tracking,
    ai agent monitoring,
    base14 scout,
  ]
---

# AI Observability

Instrument AI and LLM applications with OpenTelemetry to get **unified traces**
that connect HTTP requests, agent orchestration, LLM API calls, and database
queries in a single view.

## The Problem

Traditional APM tools (Datadog, New Relic) capture HTTP and database telemetry.
Specialized AI tools (LangSmith, Weights & Biases) capture LLM traces. Neither
shows the full picture:

| Tool Type         | Captures                           | Misses                                   |
| ----------------- | ---------------------------------- | ---------------------------------------- |
| Traditional APM   | HTTP requests, DB queries, latency | Model name, tokens, cost, prompt content |
| AI-specific tools | LLM calls, prompts, model metadata | HTTP context, DB queries, infrastructure |
| **OpenTelemetry** | **All of the above in one trace**  | -                                        |

With OpenTelemetry, a single trace shows that a slow HTTP response was caused by
a specific LLM call in a specific agent, which also triggered 3 database queries
and a fallback to a different provider. Keeping APM and LLM telemetry in one
backend also avoids paying for two stacks; see
[LLM observability cost](/llm-observability-cost/) for the numbers.

## When to Use AI Observability

| Use Case                                         | Recommendation                                                          |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| Track LLM token usage and costs                  | AI Observability                                                        |
| Monitor agent pipeline performance               | AI Observability                                                        |
| Evaluate LLM output quality over time            | AI Observability                                                        |
| Debug slow AI requests end-to-end                | AI Observability                                                        |
| Attribute costs to agents or business operations | AI Observability                                                        |
| Standard HTTP/database monitoring only           | [Auto-instrumentation](../../instrument/apps/auto-instrumentation/)     |
| Generic custom spans and metrics                 | [Custom instrumentation](../../instrument/apps/custom-instrumentation/) |

## Guides

| Guide                                                                                     | What It Covers                                                                                                                                                                |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [AI Agent Observability](./agent-observability)                                           | Framework-agnostic concepts and patterns: the agent timeline, GenAI operation types, conversation-id propagation, tool-call (`execute_tool`) instrumentation, MCP tools, multi-agent handoffs, agent metrics and evaluation |
| [Send Agent Traces to Evals](./send-agent-traces-to-evals)                                | base14 Evals: which spans reach Evals (`gen_ai.operation.name`), the attributes it reads, trace-level tags for evaluation rules, Python and TypeScript examples, troubleshooting |
| [Agent Approval Gates](./agent-approval-gates)                                            | Human-in-the-loop agents (C#, Microsoft Agent Framework): approval as a linked span pair plus a wait histogram, MCP tool-call spans and `params._meta` trace context, trace context across the pause, and which span carries the error status |
| [LLM Observability](./llm-observability)                                                  | End-to-end guide (Python): GenAI semantic conventions, token/cost metrics, agent pipeline spans, evaluation tracking, PII scrubbing, production deployment                    |
| [GenAI Metrics Reference](./opentelemetry-genai-metrics-reference)                       | Reference: every OpenTelemetry GenAI and MCP metric, with units, attributes, buckets and the names they replace |
| [Rust LLM Observability](./rust-llm-observability)                                        | End-to-end guide (Rust): GenAI semantic conventions, multi-provider LLM with fallback, token/cost metrics, multi-stage pipeline spans, retry observability, Docker deployment |
| [Spring AI LLM Observability](./spring-ai-llm-observability)                                    | End-to-end guide (Java): Three-layer instrumentation (Java Agent + Spring AI + manual OTel), GenAI semantic conventions, tool calling, RAG, domain metrics, Docker deployment |
| [LangChain Instrumentation](../../instrument/apps/auto-instrumentation/langchain)         | Framework-specific: the official OpenTelemetry GenAI instrumentation for LangChain, agent, chat, tool and retrieval spans, conversation IDs, cost and scrubbing in a span exporter, retries in middleware and known gaps |
| [LangChain Callback Handler](./langchain-callback-handler)                                | Writing your own LangChain callback handler: run tree to span tree, parenting on `parent_run_id`, error handling, for chains the official package does not cover |
| [LangGraph Instrumentation](../../instrument/apps/auto-instrumentation/langgraph)         | Framework-specific: LangGraph node wrapping, conditional edge routing, tool-calling nodes, state management, pipeline traces                                                  |
| [LlamaIndex Instrumentation](../../instrument/apps/auto-instrumentation/llamaindex)       | Framework-specific: LlamaIndex model calls traced by the official OpenTelemetry GenAI SDK packages, Ollama through `OpenAILike`, request context, cost and scrubbing in a span processor and exporter, structured output corrections and known gaps |
| [Vercel AI SDK Instrumentation](../../instrument/apps/auto-instrumentation/vercel-ai-sdk) | Framework-specific: AI SDK 7 agent spans via @ai-sdk/otel, run ids, per-run cost and subagent fan-out, plus the v6 middleware path                                            |
| [Pydantic AI Instrumentation](../../instrument/apps/auto-instrumentation/pydantic-ai)     | Framework-specific: Pydantic AI's built-in OpenTelemetry via `Agent.instrument_all`, agent, model and tool spans, token metrics, content capture and prompt versions, no Logfire |
| [Pydantic AI on Temporal](../../instrument/apps/auto-instrumentation/pydantic-ai-temporal) | Framework-specific: one trace per durable Pydantic AI workflow on Temporal, across replay and worker restarts, with replay-safe logs and metrics |
| [Strands Agents Instrumentation](../../instrument/apps/auto-instrumentation/strands-agents) | Framework-specific: Strands Agents' built-in OpenTelemetry, agent, model and tool spans, an agent called as a tool, trace-correlated logs, redaction and known gaps |
| [Google ADK Instrumentation](../../instrument/apps/auto-instrumentation/google-adk) | Framework-specific: Google ADK's built-in OpenTelemetry, agent, model and tool spans, `gen_ai.*` metrics and inference events, an agent called through `AgentTool`, content capture and known gaps |
| [Microsoft Agent Framework Instrumentation](../../instrument/apps/auto-instrumentation/microsoft-agent-framework) | Framework-specific: Agent Framework's built-in OpenTelemetry for Python and .NET, agent, chat and tool spans, `gen_ai.*` metrics and message events, sensitive data, middleware budgets and known gaps |
| [OpenAI Agents SDK Instrumentation](../../instrument/apps/auto-instrumentation/openai-agents-sdk) | Framework-specific: the contrib OpenAI Agents and OpenAI instrumentations, workflow, agent, chat and tool spans, `gen_ai.*` metrics, trace export off OpenAI, content capture modes and known gaps |
| [Mastra Instrumentation](../../instrument/apps/auto-instrumentation/mastra) | Framework-specific: Mastra's tracing on the OpenTelemetry SDK through `@mastra/otel-bridge`, agent, chat and tool spans in the request's trace, an agent called from a tool, content hiding, your IDs in a span processor and known gaps |
| [OpenClaw](../../instrument/component/collecting-openclaw-telemetry) | Agent runtime: the gateway's `diagnostics-otel` plugin, run, model and tool spans, `gen_ai.*` and `openclaw.*` metrics, trace-correlated logs and known gaps |
| [Claude Code](../../instrument/component/collecting-claude-code-telemetry) | Agent runtime: Claude Code and the Claude Agent SDK by environment variables, interaction, model request and tool spans, cost and token metrics, per-event logs and known gaps |
| [Codex CLI](../../instrument/component/collecting-codex-telemetry) | Agent runtime: the OpenAI Codex CLI's `[otel]` config, turn, model request and command spans, `codex.*` metrics, per-event logs, a stream event filter and known gaps |

## What Gets Instrumented

AI observability builds on top of auto and custom instrumentation, adding an
LLM-specific layer:

### Auto-Instrumentation Layer (zero code changes)

- **HTTP requests** via FastAPI/Django/Flask instrumentors (Python), tower-http
  TraceLayer (Rust), Java Agent (Spring WebFlux)
- **Database queries** via SQLAlchemy/Django ORM instrumentors (Python), SQLx
  tracing (Rust), Java Agent (JDBC/R2DBC)
- **Outbound HTTP** via httpx/requests instrumentors (Python), Java Agent
  (captures raw LLM API calls)
- **Log correlation** via logging instrumentor (Python),
  OpenTelemetryTracingBridge (Rust), Java Agent (Logback/Log4j)

### Custom AI Layer (GenAI semantic conventions)

- **LLM spans** with model, provider, token counts, cost
- **Prompt/completion events** with PII scrubbing
- **Agent spans** with pipeline orchestration context
- **Tool-call spans** (`execute_tool`) with tool name, arguments, result, and
  error type - where most agentic failures live
- **Multi-agent handoffs** bound by `gen_ai.conversation.id` so a full run
  reads as one timeline across agents and downstream services
- **Evaluation events** with quality scores and pass/fail
- **Cost metrics** with attribution by agent and business operation
- **Retry/fallback tracking** with error type classification

### Example: Unified Trace

```text showLineNumbers title="Single trace spanning all layers"
POST /api/generate                            4.2s  [auto: HTTP]
├─ db.query SELECT context                   15ms   [auto: DB]
├─ invoke_agent enrich                        1.8s  [custom: agent]
│  └─ chat claude-sonnet-4                    1.7s  [custom: LLM]
│     └─ HTTP POST api.anthropic.com          1.7s  [auto: httpx]
├─ invoke_agent draft                         2.3s  [custom: agent]
│  └─ chat claude-sonnet-4                    2.2s  [custom: LLM]
│     └─ HTTP POST api.anthropic.com          2.2s  [auto: httpx]
└─ db.query INSERT result                     5ms   [auto: DB]
```

## Key Concepts

### GenAI Semantic Conventions

OpenTelemetry defines
[GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai/tree/main/docs/gen-ai)
for standardized LLM telemetry. The conventions live in their own repository.
The guides follow semconv-genai v0.1.0 (2026-11-21), development stability, so
names can change between releases.
Key attributes:

| Attribute                              | Example             | Purpose                         |
| -------------------------------------- | ------------------- | ------------------------------- |
| `gen_ai.operation.name`                | `"invoke_agent"`    | Operation type                  |
| `gen_ai.provider.name`                 | `"anthropic"`       | LLM provider                    |
| `gen_ai.request.model`                 | `"claude-sonnet-4"` | Model used                      |
| `gen_ai.request.reasoning.level`       | `"high"`            | Requested reasoning effort      |
| `gen_ai.usage.input_tokens`            | `1240`              | Tokens consumed                 |
| `gen_ai.usage.output_tokens`           | `320`               | Tokens generated                |
| `gen_ai.usage.cache_read.input_tokens` | `980`               | Input tokens served from cache  |
| `gen_ai.conversation.id`               | `"conv-8f2a"`       | Binds a full agent run          |
| `gen_ai.agent.name`                    | `"draft"`           | Agent in pipeline               |
| `gen_ai.tool.name`                     | `"search_orders"`   | Tool an agent invoked           |

For the agent-specific attributes (`gen_ai.conversation.id`,
`gen_ai.tool.*`, multi-agent handoffs), see the
[AI Agent Observability guide](./agent-observability).

### GenAI Metrics

Metrics defined by the GenAI semantic conventions:

| Metric                                             | Type      | Purpose                            |
| -------------------------------------------------- | --------- | ---------------------------------- |
| `gen_ai.client.inference.duration`                 | Histogram | LLM call latency                   |
| `gen_ai.client.inference.time_to_first_chunk`      | Histogram | Time to first streamed chunk       |
| `gen_ai.client.inference.operation.input_tokens`   | Histogram | Input tokens per call              |
| `gen_ai.client.inference.operation.output_tokens`  | Histogram | Output tokens per call             |
| `gen_ai.client.inference.usage.input_tokens`       | Counter   | Total input token spend            |
| `gen_ai.client.inference.usage.output_tokens`      | Counter   | Total output token spend           |
| `gen_ai.invoke_agent.duration`                     | Histogram | End-to-end agent invocation time   |
| `gen_ai.execute_tool.duration`                     | Histogram | Tool execution time                |

The `gen_ai.client.inference.usage.*` counters also come in `cache_read`,
`cache_write` and `reasoning` variants for cache and reasoning token spend.

The OpenTelemetry Python GenAI packages 1.4b0 and the hand-written
instrumentation in the base14 examples emit these names. Several agent
frameworks emit the older `gen_ai.client.token.usage` and
`gen_ai.client.operation.duration` metrics on their own; each framework guide
lists the names that framework emits, and the
[GenAI metrics reference](./opentelemetry-genai-metrics-reference.md#which-names-libraries-emit)
has the full list. Build dashboards on whichever names your SDK emits.

The conventions do not cover cost, quality, retries, or fallbacks, so the
guides add custom metrics under a `base14.` prefix:

| Metric                           | Type      | Purpose                         |
| -------------------------------- | --------- | ------------------------------- |
| `base14.gen_ai.cost`             | Counter   | Cost in USD by model/agent      |
| `base14.gen_ai.evaluation.score` | Histogram | Output quality scores           |
| `base14.gen_ai.error.count`      | Counter   | Errors by provider/type         |
| `base14.gen_ai.retry.count`      | Counter   | Retries before a call succeeds  |
| `base14.gen_ai.fallback.count`   | Counter   | Switches to a fallback provider |

## Next Steps

1. **Follow the [LLM Observability guide](./llm-observability)** for a complete
   Python setup walkthrough
2. **Follow the [Rust LLM Observability guide](./rust-llm-observability)** for
   Rust AI applications with manual GenAI instrumentation
3. **Follow the [Spring AI LLM Observability guide](./spring-ai-llm-observability)**
   for Java Spring AI applications with three-layer instrumentation
4. **Set up
   [auto-instrumentation](../../instrument/apps/auto-instrumentation/)** for
   your web framework if you haven't already
5. **Configure the
   [OpenTelemetry Collector](../../instrument/collector-setup/docker-compose-example.md)**
   to export telemetry to base14 Scout
