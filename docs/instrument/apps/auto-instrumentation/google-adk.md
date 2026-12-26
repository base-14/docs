---
title: "Google ADK OpenTelemetry: agent and tool spans"
sidebar_label: Google ADK
sidebar_position: 7.8
description:
  Trace Google ADK agents with OpenTelemetry on any model. Agent, model and
  tool spans, gen_ai metrics, inference events, trace-correlated logs, content
  capture and the known gaps.
keywords:
  [
    google adk opentelemetry,
    google adk tracing,
    google adk observability,
    agent development kit opentelemetry,
    adk agent monitoring,
    adk litellm ollama,
    adk AgentTool tracing,
    adk output_schema set_model_response,
    adk before_model_callback,
    adk invoke_workflow,
    ADK_TELEMETRY_SCHEMA_VERSION_OPT_IN,
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT,
    gen_ai.client.inference.operation.details,
    maybe_set_otel_providers,
    llm observability python,
    ai agent monitoring python,
    multi-agent tracing python,
  ]
---

# Google ADK OpenTelemetry instrumentation

Google's Agent Development Kit (ADK) has OpenTelemetry tracing and metrics
built in. It writes to the global tracer, meter and logger providers, so once
you set them, every agent run emits spans for the run, the agent, each model
call and each tool call, plus `gen_ai.*` metrics and one inference event per
model call.

:::tip TL;DR

Set global tracer, meter and logger providers before the first run, or call
`maybe_set_otel_providers()`. Each run emits `invoke_workflow <agent>`,
`invoke_agent <agent>`, `generate_content <model>` and `execute_tool <tool>`
spans, and ADK writes the GenAI conventions' experimental format by default.
ADK has no per-agent trace attributes, so put your request IDs on its spans
with a span processor.

:::

> **Note:** For framework-agnostic agent patterns, see
> [AI Agent Observability](../../../guides/ai-observability/agent-observability.md).
> For other Python agent frameworks, see
> [Strands Agents](./strands-agents.md),
> [Microsoft Agent Framework](./microsoft-agent-framework.md) and
> [OpenAI Agents SDK](./openai-agents-sdk.md).

## Who This Guide Is For

- Python developers running ADK agents who want traces, metrics and logs in
  an OpenTelemetry backend.
- Teams running ADK on models other than Gemini through LiteLLM, such as a
  local Ollama model.
- Teams nesting one agent inside another with `AgentTool`, who want one trace
  per request across both.

:::note Running this in production

Storing and querying these traces at production volume is what base14 Scout
does.
[Check out Scout LLM Observability](https://base14.io/scout/llm-observability).

:::

## Overview

- Set up tracing, metrics and logs yourself or with
  `maybe_set_otel_providers`.
- Read the span tree of a run, including an agent called through `AgentTool`.
- Put request IDs, prompt versions and the model server on ADK's spans with a
  span processor.
- Read the inference event ADK writes for each model call.
- Control content capture with one variable.
- Recognize a budget stop and a failed tool in a trace.
- Add cost and the model server's provider name in a span exporter.

### Signals

| Signal | What ADK emits | What the [example](#complete-example) adds |
| --- | --- | --- |
| Traces | `invoke_workflow`, `invoke_agent`, `generate_content` and `execute_tool` spans. | Request IDs, prompt versions and the model server through a span processor. Cost and `gen_ai.provider.name=ollama` in a span exporter. FastAPI, httpx and psycopg spans, and one hand-written span. |
| Metrics | ADK's own names: `gen_ai.client.operation.duration`, `gen_ai.client.token.usage` and `gen_ai.invoke_workflow.duration` from older conventions, beside the semconv-genai v0.1.0 token histograms and counters, `gen_ai.invoke_agent.*` and `gen_ai.execute_tool.duration`. | Application counters and a duration histogram under `base14.filing.*`. `http.server.*` and `http.client.duration`. |
| Logs | A `gen_ai.client.inference.operation.details` event per model call, through the logger provider. | The OpenTelemetry `LoggingHandler` on the root logger, so application log lines carry the trace and span ID. The request ID on every record. |

## Prerequisites

- Python 3.11 or later. The example uses 3.14.
- A model ADK can reach, with tool calling. The Quick Start and the example
  use Ollama with `qwen3.5:9B` through LiteLLM, which needs no API key.
- An OpenTelemetry Collector. See
  [Docker Compose Setup](../../collector-setup/docker-compose-example.md).
- A base14 Scout account, optional. The example runs without one.

### Compatibility Matrix

| Component | Version in the example |
| --- | --- |
| `google-adk` | 2.14.1 |
| `litellm` | 1.113.2 |
| `opentelemetry-sdk`, `opentelemetry-api` | 1.45.2 |
| `opentelemetry-exporter-otlp-proto-http` | 1.45.2 |
| `opentelemetry-instrumentation-httpx`, `-psycopg`, `-logging` | 0.66b2 |
| `fastapi` | 0.167.0 |
| Python | 3.14 |
| Ollama | 0.40.25, with `qwen3.5:9B` and `gemma4:e2b` |
| OpenTelemetry Collector Contrib | 0.167.0 |
| Example | [`ai-filing-analyst`](https://github.com/base-14/examples/tree/main/python/ai-filing-analyst) with `FILING_FRAMEWORK=adk` |

Last verified 2026-12-25 with Google ADK 2.14.1. ADK emits part of
semconv-genai v0.1.0 (2026-11-21), development stability, and keeps older
names for the rest, so names can change between ADK releases. Pin
`google-adk` to an exact version and re-check the spans and metrics after
each upgrade.

`google-adk` 2.14.1 requires `opentelemetry-api` and `opentelemetry-sdk` at
1.39 or later and 1.45.2 or earlier. Pin the SDK, the exporters and the
instrumentations to match, as the table does.

## Installation

```mdx-code-block
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

<Tabs>
<TabItem value="uv" label="uv" default>
```

```bash showLineNumbers title="Terminal"
uv add google-adk==2.14.1 litellm==1.113.2 \
  opentelemetry-sdk==1.45.2 \
  opentelemetry-exporter-otlp-proto-http==1.45.2
```

```mdx-code-block
</TabItem>
<TabItem value="pip" label="pip">
```

```bash showLineNumbers title="Terminal"
pip install google-adk==2.14.1 litellm==1.113.2 \
  opentelemetry-sdk==1.45.2 \
  opentelemetry-exporter-otlp-proto-http==1.45.2
```

```mdx-code-block
</TabItem>
</Tabs>
```

`litellm` is only needed for models other than Gemini. For Gemini, pass the
model name as a string and leave it out. For logs from your own code, add
`opentelemetry-instrumentation-logging==0.66b2`.

## Quick Start

This file is a minimal starting point, not part of the example. It sets up
tracing, metrics and logs with ADK's `maybe_set_otel_providers` and runs one
agent with one tool on Ollama through LiteLLM. Save it as `quickstart.py`:

```python showLineNumbers title="quickstart.py"
import asyncio

from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import InMemoryRunner
from google.adk.telemetry.setup import maybe_set_otel_providers
from google.genai import types
from opentelemetry import _logs, metrics, trace

maybe_set_otel_providers()


def order_status(order_id: str) -> str:
    """Return the shipping status of an order."""
    return "shipped" if order_id == "A-100" else "not found"


agent = LlmAgent(
    name="order_agent",
    model=LiteLlm(model="ollama_chat/qwen3.5:9B", api_base="http://localhost:11434", reasoning_effort="none"),
    tools=[order_status],
    instruction="Look up the order with the order_status tool, then answer in one sentence.",
)


async def main() -> None:
    runner = InMemoryRunner(agent=agent, app_name="orders")
    await runner.session_service.create_session(app_name="orders", user_id="user-1", session_id="order-A-100")
    message = types.Content(role="user", parts=[types.Part(text="Where is order A-100?")])
    async for event in runner.run_async(user_id="user-1", session_id="order-A-100", new_message=message):
        if event.is_final_response() and event.content and event.content.parts:
            print(event.content.parts[0].text)


asyncio.run(main())
trace.get_tracer_provider().shutdown()
metrics.get_meter_provider().shutdown()
_logs.get_logger_provider().shutdown()
```

Pull the model, point the file at your collector and run it:

```bash showLineNumbers title="Terminal"
ollama pull qwen3.5:9B
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
export OTEL_SERVICE_NAME=order-agent
python quickstart.py
```

It prints the answer, for example `Order A-100 has been shipped.` Your backend
then shows one trace for the run under the service `order-agent`:

```text showLineNumbers title="The Quick Start trace"
invoke_workflow order_agent
`-- invoke_agent order_agent
    |-- generate_content ollama_chat/qwen3.5:9B    asks for the tool call
    |-- execute_tool order_status
    `-- generate_content ollama_chat/qwen3.5:9B    writes the answer
```

The session ID, `order-A-100`, is `gen_ai.conversation.id` on
`invoke_workflow`, `invoke_agent` and `generate_content`. The `gen_ai.*`
metrics and two
`gen_ai.client.inference.operation.details` events arrive with the same
service name. If no trace shows up, check the endpoint and see
[Troubleshooting](#troubleshooting).

`maybe_set_otel_providers` adds an OTLP exporter for each signal whose
endpoint is set, and does not replace a provider that is already set. An
agent name must be a Python identifier, so `order_agent`, not `order-agent`.

## Configuration

ADK reads the global tracer, meter and logger providers. Set them before the
first run and ADK uses them, with your resource. The example does this in
`telemetry.py` and does not call `maybe_set_otel_providers`. Imports are left
out:

```python showLineNumbers title="telemetry.py (condensed)"
def build_tracer_provider(
    exporter: SpanExporter,
    resource: Resource,
    processor: Callable[[SpanExporter], SpanProcessor] = BatchSpanProcessor,
) -> TracerProvider:
    provider = TracerProvider(resource=resource)
    provider.add_span_processor(AgentRunAttributesProcessor())
    provider.add_span_processor(processor(exporter))
    return provider


def build_meter_provider(reader: MetricReader, resource: Resource) -> MeterProvider:
    return MeterProvider(resource=resource, metric_readers=[reader])


def build_logger_provider(exporter: LogRecordExporter, resource: Resource) -> LoggerProvider:
    provider = LoggerProvider(resource=resource)
    provider.add_log_record_processor(QuestionIdLogProcessor())
    provider.add_log_record_processor(GenAIEventProcessor(BatchLogRecordProcessor(exporter)))
    return provider


def install_logging(provider: LoggerProvider) -> None:
    set_logger_provider(provider)
    handler = LoggingHandler(logger_provider=provider)
    handler.addFilter(QuestionIdFilter())
    logging.getLogger().addHandler(handler)


def configure_telemetry() -> None:
    apply_content_capture_setting()
    resource = build_resource()
    trace.set_tracer_provider(
        build_tracer_provider(GenAISpanExporter(OTLPSpanExporter(), MODEL_PROVIDER), resource)
    )
    metrics.set_meter_provider(
        build_meter_provider(PeriodicExportingMetricReader(OTLPMetricExporter()), resource)
    )
    install_logging(build_logger_provider(OTLPLogExporter(), resource))
    correlate_console_logs()
    instrument_libraries()
```

`build_resource` calls `Resource.create`, which reads `OTEL_SERVICE_NAME` and
`OTEL_RESOURCE_ATTRIBUTES`, and adds a `service.instance.id` per process and
`base14.filing.framework`. `MODEL_PROVIDER` is `ollama`.
`apply_content_capture_setting` maps the capture variable onto Strands'
redaction, which matters only when the example runs on Strands, and
`instrument_libraries` instruments psycopg. `AgentRunAttributesProcessor`,
`QuestionIdLogProcessor`, `QuestionIdFilter`, `GenAIEventProcessor` and
`GenAISpanExporter` are the example's own. Each is covered below.

### FastAPI Requests

FastAPI 0.142 and later traces requests itself once the tracer and meter
providers are set, so the example installs no FastAPI instrumentation package.
Its server spans are named `METHOD /route` under the `fastapi` scope, and it
records `http.server.request.duration` and `http.server.active_requests`. The
example turns off FastAPI's operation spans, so `trace.get_current_span()` in a
route returns the server span:

```python showLineNumbers title="telemetry.py"
# Routes, and the spans they start, run directly under the server span rather than
# under FastAPI's operation spans, so trace.get_current_span() in a route is the request span.
FASTAPI_TELEMETRY: TelemetryConfig = {"operation_spans": False}
```

`TelemetryConfig` comes from `fastapi.telemetry`, and `main.py` passes the
config to the app as `telemetry=FASTAPI_TELEMETRY`. For FastAPI 0.141 and
earlier, see [FastAPI](./fast-api.md#fastapi-0141-and-earlier).

### Environment Variables

| Variable | Value in the example | Read by |
| --- | --- | --- |
| `OTEL_SERVICE_NAME` | `ai-filing-analyst` | The SDK resource. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://otel-collector:4318` | The OTLP exporters. |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `http/protobuf` | The OTLP exporters. |
| `OTEL_SEMCONV_STABILITY_OPT_IN` | `gen_ai_latest_experimental` | ADK. Selects the experimental GenAI format, which is also ADK's default. |
| `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` | `true` | ADK, for content on the inference events and spans. See [Content Capture](#content-capture). |
| `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS` | Set by the example to match the variable above | ADK, for content in the `gcp.vertex.agent.*` attributes of schema version 1 spans. On by default. |
| `ADK_TELEMETRY_SCHEMA_VERSION_OPT_IN` | Unset | ADK. `1` selects the legacy span format. Unset, ADK uses schema version 2. |
| `OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT` | `4096` | The SDK. Caps each captured value. |
| `OTEL_PYTHON_LOG_CORRELATION` | `true` | The example. Adds trace and span IDs to console log lines. |

This page describes ADK's default telemetry schema, version 2, which follows
the GenAI conventions. ADK writes one
`gen_ai.client.inference.operation.details` event per model call. With
`ADK_TELEMETRY_SCHEMA_VERSION_OPT_IN=1`, ADK emits `invocation` and `call_llm`
spans in place of `invoke_workflow`, and without `gen_ai_latest_experimental`
in `OTEL_SEMCONV_STABILITY_OPT_IN` it writes the older per-message events,
such as `gen_ai.user.message` and `gen_ai.choice`. ADK supports version 1
until at least 2027-03-31.

## What ADK Emits

This is the ranking question from the example, one trace per HTTP request.
The psycopg `SELECT` and `INSERT` spans are left out.

```text showLineNumbers title="One ranking question"
POST /questions
|-- invoke_workflow analyst
|   `-- invoke_agent analyst
|       |-- generate_content ollama_chat/qwen3.5:9B
|       |-- execute_tool rank_among_filers
|       |   `-- invoke_workflow ranking
|       |       `-- invoke_agent ranking
|       |           |-- generate_content ollama_chat/gemma4:e2b
|       |           |-- execute_tool frame_values
|       |           |   `-- GET                            SEC frames API
|       |           `-- generate_content ollama_chat/gemma4:e2b
|       |-- generate_content ollama_chat/qwen3.5:9B
|       `-- execute_tool set_model_response              the typed answer
`-- filing.verify_answer                                  hand-written
```

ADK emits one `invoke_workflow <agent>` span per runner call, named after the
root agent, one `invoke_agent <agent>` per agent run, one
`generate_content <model>` per model call and one `execute_tool <tool>` per
tool call. The model and tool spans sit directly under `invoke_agent`. An
agent attached with `AgentTool` runs its own `invoke_workflow` inside the
`execute_tool` span, so both agents share one trace. The model name keeps the
LiteLLM route, `ollama_chat/`.

The model decides the tool calls, so the shape varies between runs of the
same question.

The attributes worth knowing:

- `gen_ai.workflow.name` on `invoke_workflow`, and
  `gen_ai.workflow.nested=true` on one that runs inside a tool.
- `gen_ai.agent.name` and `gen_ai.agent.description` on `invoke_agent`.
- `gen_ai.conversation.id`, the session ID, on `invoke_workflow`,
  `invoke_agent` and `generate_content`.
- `gen_ai.request.model`, `gen_ai.provider.name`, `gen_ai.usage.input_tokens`,
  `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens` and
  `gen_ai.response.finish_reasons` on `generate_content`.
- `gen_ai.tool.definitions` on `generate_content`. The parameters are there
  only when `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` is `SPAN_ONLY`
  or `SPAN_AND_EVENT`.
- `gen_ai.tool.name`, `gen_ai.tool.description`, `gen_ai.tool.type` and
  `gen_ai.tool.call.id` on `execute_tool`.
- `error.type` on a failed span, set to the exception's class name.

ADK also writes `gcp.vertex.agent.event_id` and
`gcp.vertex.agent.invocation_id` on `generate_content`, and
`gcp.vertex.agent.event_id` on `execute_tool`. Through LiteLLM,
`gen_ai.provider.name` is the route, `ollama_chat`. No ADK span carries
`server.address`.

### ADK Metrics

ADK records these through the global meter provider, under its own names.
`gen_ai.client.operation.duration`, `gen_ai.client.token.usage` and
`gen_ai.invoke_workflow.duration` come from older conventions, which
semconv-genai v0.1.0 replaces with `gen_ai.client.inference.duration`, the
token counters and histograms, and `gen_ai.invoke_agent.duration` with
`gen_ai.operation.name=invoke_workflow`. ADK records the v0.1.0 token metrics
beside the older ones and no `gen_ai.client.inference.duration`:

| Metric | What it measures | Attributes |
| --- | --- | --- |
| `gen_ai.client.operation.duration` | Model call duration. | `gen_ai.operation.name`, `gen_ai.provider.name`, `gen_ai.request.model`, `gen_ai.response.model`, `gen_ai.agent.name`. |
| `gen_ai.client.token.usage` | Tokens per model call. | The above, plus `gen_ai.token.type`. |
| `gen_ai.client.inference.operation.input_tokens`, `.output_tokens` | Input and output tokens per model call. | `gen_ai.operation.name`, `gen_ai.provider.name`, `gen_ai.request.model`, `gen_ai.response.model`. |
| `gen_ai.client.inference.usage.input_tokens`, `.output_tokens`, `.cache_read.input_tokens`, `.cache_write.input_tokens`, `.reasoning.output_tokens` | Token counters. | The above, plus `gen_ai.token.modality`. |
| `gen_ai.invoke_workflow.duration` | Runner call duration. | `gen_ai.operation.name`, `gen_ai.workflow.name`, `gen_ai.workflow.nested` on a nested run, and `error.type` on a failed or cancelled run. |
| `gen_ai.invoke_agent.duration` | Agent run duration. | `gen_ai.agent.name`, and `error.type` on a failed run. |
| `gen_ai.invoke_agent.inference_calls` | Model calls per agent run. | `gen_ai.agent.name`. |
| `gen_ai.invoke_agent.tool_calls` | Tool calls per agent run. | `gen_ai.agent.name`. |
| `gen_ai.execute_tool.duration` | Tool call duration. | `gen_ai.tool.name`, `gen_ai.tool.type`, `gen_ai.agent.name`, and `error.type` on a failed call. |

Through LiteLLM, `gen_ai.provider.name` on the metrics is the route, such as
`ollama_chat`, and `gen_ai.request.model` carries the route prefix. With
Ollama, ADK adds 0 to the `cache_read`, `cache_write` and `reasoning` counters
on every model call, and `gen_ai.token.modality` is `unknown`.

### Inference Events

ADK writes a `gen_ai.client.inference.operation.details` log record for each
model call, through the global logger provider. It carries the trace and span
ID of the model call, the agent name, the conversation ID, the provider name,
the token counts, the finish reasons and the tool definitions. With content
capture on, it also carries
`gen_ai.system_instructions`, `gen_ai.input.messages` and
`gen_ai.output.messages`. The record has no body.

## Request Attributes

ADK has no per-agent trace attributes. The example sets the request's
attributes in a context variable around the run, and a span processor copies
them onto each GenAI span as it starts:

```python showLineNumbers title="telemetry.py (condensed)"
class AgentRunAttributesProcessor(SpanProcessor):
    def on_start(self, span: Span, parent_context: otel_context.Context | None = None) -> None:
        run = _agent_run.get()
        if run is None or not span.name.startswith(GEN_AI_SPAN_PREFIXES):
            return
        attributes = span.attributes or {}
        added: dict[str, AttributeValue] = dict(run.question)
        added.update(_agent_or_model(run, span.name, attributes))
        span.set_attributes({key: value for key, value in added.items() if key not in attributes})
```

`GEN_AI_SPAN_PREFIXES` covers `invoke_workflow`, `invoke_agent`,
`generate_content` and `execute_tool`, among the span names of other
frameworks. `run.question` holds the request ID, `gen_ai.conversation.id` and
the ticker. `_agent_or_model` picks the agent's prompt version, model digest
and server from the span's agent name or model, so the ranking agent's spans
carry its own. `server.address` and `server.port` come from the Ollama URL.
ADK sets its own attributes after the span starts, so where both set a key,
ADK's value wins.

The session ID is ADK's `gen_ai.conversation.id`. The example uses the
request ID as the analyst's session ID, so the two match.

## Agents as Tools

`AgentTool` wraps an agent as a tool of another agent:

```python showLineNumbers title="frameworks/adk.py (condensed)"
ranking = LlmAgent(
    name=RANKING_NAME,
    model=self._models(config.ranking_model),
    description=RANKING_TOOL_DESCRIPTION,
    instruction=verbatim(config.ranking_prompt.system),
    tools=list(tools.ranking),
    generate_content_config=settings,
    **hooks,
)
ranking_tool = AgentTool(agent=ranking)
ranking_tool.name = RANKING_TOOL_NAME
return LlmAgent(
    name=ANALYST_NAME,
    model=self._models(config.analyst_model),
    instruction=verbatim(analyst_instructions(config, FINISH_RULE)),
    tools=[*tools.analyst, ranking_tool],
    output_schema=FilingAnswer,
    generate_content_config=settings,
    **hooks,
)
```

This is the body of `build_analyst`. `RANKING_NAME` is `ranking`,
`ANALYST_NAME` is `analyst` and `RANKING_TOOL_NAME` is `rank_among_filers`.
`self._models` builds a `LiteLlm` on the `ollama_chat` route for a model ID,
and `settings` holds the temperature. `hooks` maps the four `*_callback`
arguments to the methods of one `Callbacks` object, shown in
[Budgets](#budgets).

The inner agent runs in a new session, so ADK sets that session's UUID as
`gen_ai.conversation.id` on its `invoke_workflow`, `invoke_agent` and
`generate_content` spans, not the outer session ID. ADK sets no conversation
ID on `execute_tool`, so the example's processor puts the request ID there.
Search by your own request ID attribute to see both agents.

ADK fills `{name}` placeholders in a string instruction from session state.
The ranking prompt holds `{rank}` as text, so the example passes each prompt
through an instruction provider, `verbatim`, whose text ADK uses as it is.

A tool that fails inside the inner agent shows on its `execute_tool` span with
error status. The outer `execute_tool rank_among_filers` span ends without
error. The example's `after_tool_callback` on the ranking tool appends the
frame's facts to the inner agent's reply, and replaces the reply with a fixed
line when the frames fetch failed.

## Structured Output

`output_schema=FilingAnswer` on an agent with tools gives it ADK's
`set_model_response` tool, with the schema as its parameters. The model
finishes by calling it, which shows as `execute_tool set_model_response`.

ADK lists `set_model_response` before the agent's own tools. With the answer
schema listed first, `qwen3.5:9B` passes fiscal years it assumes to
`query_facts` on "last three years" questions instead of calling the tool
without years. The example moves the answer tool to the end of the request in
`before_model_callback`:

```python showLineNumbers title="frameworks/adk.py (condensed)"
def answer_tool_last(llm_request: LlmRequest) -> None:
    for tool in llm_request.config.tools or []:
        if isinstance(tool, types.Tool) and tool.function_declarations:
            tool.function_declarations.sort(key=lambda declaration: declaration.name == ANSWER_TOOL)
```

`ANSWER_TOOL` is `set_model_response`.

The typed answer arrives as the final event's text, and the example
validates it with Pydantic after the run.

## Budgets

ADK's callbacks cover both agents when you pass the same ones to each. The
example counts model and tool calls across both agents with a plain
`CallBudget` counter:

```python showLineNumbers title="frameworks/adk.py (condensed)"
class Callbacks:
    async def before_model(
        self, callback_context: CallbackContext, llm_request: LlmRequest
    ) -> LlmResponse | None:
        answer_tool_last(llm_request)
        self._budget.count_model()
        if callback_context.agent_name == ANALYST_NAME:
            await before_model_call(self._fault, SLOW_MODEL_SECONDS)
        return None

    def before_tool(
        self, tool: BaseTool, args: dict[str, Any], tool_context: AdkToolContext
    ) -> dict[str, Any] | None:
        exceeded = self._budget.count_tool()
        if exceeded is None:
            return None
        trace.get_current_span().set_attribute(ERROR_TYPE_ATTRIBUTE, BUDGET_ERROR_TYPE)
        return {"error": "budget", "detail": str(exceeded)}

    def on_tool_error(
        self,
        tool: BaseTool,
        args: dict[str, Any],
        tool_context: AdkToolContext,
        error: Exception,
    ) -> dict[str, Any] | None:
        if tool.name == RANKING_TOOL_NAME:
            count_ranking(self._collector, failed=True)
        logger.warning("Tool %s failed: %s", tool.name, type(error).__name__)
        return {"error": type(error).__name__, "detail": str(error)}
```

`count_model` raises once the run passes its model call budget, and
`count_tool` returns the stop instead. `before_model_call` injects the
example's model faults into the analyst's calls, and `count_ranking` counts
ranking outcomes for a metric.

`before_model` runs before ADK opens the model span, so a model call over the
budget raises with no `generate_content` span, and ends `invoke_agent` and
`invoke_workflow` with error status and `error.type=BudgetExceeded`. A dict
returned from `before_tool` replaces the tool's result, so the tool does not
run. The example also sets `error.type=filing_analyst.budget.BudgetExceeded`
on that tool's span.

A tool that raises ends the whole run. The example's `on_tool_error` returns
the error to the model as a tool result instead, so the model can answer
without it.

ADK marks a function tool's span with error status and `error.type=TOOL_ERROR`
whenever the tool's result is a dict with an `error` key, whether the tool,
`before_tool` or `on_tool_error` produced it. An `AgentTool` span and a
`set_model_response` span end without error.

ADK has no wall-clock limit. The example wraps the run in `asyncio.wait_for`,
which cancels it at the deadline. A cancelled run ends `invoke_agent` and
`invoke_workflow` without error status. The `gen_ai.invoke_workflow.duration`
metric records it with `error.type=CancelledError`.

## Logs and Trace Correlation

The `LoggingHandler` in [Configuration](#configuration) sends every
application log record to the collector with the trace ID and span ID of the
span it was written under. ADK's own loggers, under `google_adk`, go through
the same handler. A failed run logs `Node execution failed with exception` and
`Root node <agent> failed.` at ERROR, with the traceback.

The inference events go to the logger provider directly, not through
`logging`. The example's `QuestionIdLogProcessor` adds the request ID to
those records too, so every record of a request can be found by one
attribute.

## Content Capture

`OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` controls content:

- `true` or `EVENT_ONLY` puts the system instructions and messages on the
  inference events only.
- `SPAN_ONLY` puts them on the `generate_content` span, with the tool
  parameters in `gen_ai.tool.definitions`, and puts
  `gen_ai.tool.call.arguments` and `gen_ai.tool.call.result` on
  `execute_tool`. `SPAN_AND_EVENT` does both.
- Unset or `false` records none.

`ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS` applies only to schema version 1,
where it controls the request, response, tool arguments and tool results in
the `gcp.vertex.agent.*` span attributes. It is on unless set to `false`. The
example sets it from the first variable before the first run, so content
stays off in either schema:

```python showLineNumbers title="frameworks/adk.py (condensed)"
def apply_capture_setting() -> None:
    capture = os.environ.get(CAPTURE_CONTENT_VARIABLE, "true").strip().lower() != "false"
    os.environ[ADK_CAPTURE_VARIABLE] = "true" if capture else "false"
```

`CAPTURE_CONTENT_VARIABLE` is `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT`
and `ADK_CAPTURE_VARIABLE` is `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS`.

The example scrubs captured content on the way out. `GenAISpanExporter` scrubs
the content attributes of spans and span events, and `GenAIEventProcessor`
scrubs log records. Every string inside the content, whether structured or JSON
text, is scrubbed of email addresses, phone numbers, IPv4 addresses, bearer
tokens and API keys, and each text value is capped at 1000 characters in
`gen_ai.input.messages`, 2000 in `gen_ai.output.messages` and 500 in
`gen_ai.system_instructions`.

## Adding Cost and Error Type with a Span Exporter

ADK records token counts but no cost, and names the provider after the
LiteLLM route. The example wraps the OTLP span exporter to add these on the
way out:

- `base14.gen_ai.cost` on each `generate_content` span, from the token counts
  and a price table. A model with no price, such as a local Ollama model, gets
  0 and `base14.gen_ai.cost.simulated=true`.
- `gen_ai.provider.name=ollama` on each `generate_content` span, in place of
  ADK's `ollama_chat`.
- `error.type` on a failed span that has none, from the first recorded
  exception, then from the HTTP status code, then `_OTHER`. ADK sets
  `error.type` on its own failed spans, so this covers other instrumentations.

See `GenAISpanExporter` in the example's
[`telemetry.py`](https://github.com/base-14/examples/blob/main/python/ai-filing-analyst/src/filing_analyst/telemetry.py).

## Known Gaps

As of Google ADK 2.14.1, verified 2026-12-25:

- **OpenTelemetry is capped at 1.45.2.** Libraries that need a later SDK
  cannot share an environment with ADK.
- **The provider is the LiteLLM route, and no span has `server.address`.**
  Spans, metrics and inference events carry `gen_ai.provider.name=ollama_chat`.
  Set the provider and server in a span processor or exporter.
- **Model names keep the LiteLLM route.** `gen_ai.request.model` reads
  `ollama_chat/qwen3.5:9B`, on spans and metrics.
- **`error.type` is the bare class name.** A budget stop reads
  `BudgetExceeded`, while the recorded `exception.type` reads
  `filing_analyst.budget.BudgetExceeded`.
- **A cancelled run has no error status.** `invoke_agent` and
  `invoke_workflow` end without error. Only the
  `gen_ai.invoke_workflow.duration` metric records `error.type=CancelledError`.
- **A tool that raises ends the run.** Return the error from
  `on_tool_error_callback` to hand it to the model instead.
- **A tool error returned to the model is marked by the result's shape.** A
  function tool whose result is a dict with an `error` key ends with error
  status and `error.type=TOOL_ERROR`. An `AgentTool` span and a
  `set_model_response` span end without error.
- **An agent called through `AgentTool` gets its own conversation ID**, the
  inner session's UUID.
- **Span names depend on ADK's telemetry schema version.** This page shows
  version 2, the default. `ADK_TELEMETRY_SCHEMA_VERSION_OPT_IN=1` brings back
  `invocation` in place of `invoke_workflow`, and `call_llm` around each
  model call.
- **`set_model_response` is listed first.** With a schema that has fields
  like the tools' parameters, a small model can fill tool parameters from it.
  Move it to the end in `before_model_callback`.
- **String instructions are templates.** `{name}` in an instruction is filled
  from session state. Pass literal braces through an instruction provider.
- **Older and v0.1.0 metric names side by side.** ADK records
  `gen_ai.client.operation.duration` and `gen_ai.client.token.usage` beside the
  v0.1.0 token histograms and counters, keeps `gen_ai.invoke_workflow.duration`
  for workflows, and records no `gen_ai.client.inference.duration`. Read model
  call latency from `gen_ai.client.operation.duration`.
- **The usage counters receive zero.** ADK adds 0 to the `cache_read`,
  `cache_write` and `reasoning` counters when the provider reports no such
  tokens. semconv-genai v0.1.0 records only positive counts. The zero points do
  not change a sum.

## What to Look For in Scout

### Follow one request across both agents

Search spans by your own request ID attribute. The trace shows
`invoke_workflow ranking` and `invoke_agent ranking` under
`execute_tool rank_among_filers`, and the ranking agent's `generate_content`
spans carry its own `gen_ai.request.model`. `gen_ai.conversation.id` differs
between the two agents.

### Find failed runs and why

Filter spans on `status = Error` and group by `error.type`. A model call that
fails ends `generate_content` with error status and the exception's class
name. An error raised before the model call, such as the example's injected
`model_unavailable` fault, opens no model span and shows on `invoke_agent`
and `invoke_workflow` as `ConnectionError`. `BudgetExceeded` on the same two
spans marks a budget stop. A timeout leaves both without error status. The
example's server span ends with error status, a 504 and
`base14.filing.outcome=timeout`.

### Find a tool that failed inside a run that completed

Filter `execute_tool` spans on error status. A failed frames fetch in the
ranking agent shows here, with `error.type=TOOL_ERROR`, while
`invoke_agent analyst` completes. The analyst's answer then says the ranking
is unavailable.

### Read tokens by model

Sum `gen_ai.usage.input_tokens` and `gen_ai.usage.output_tokens` on
`generate_content` spans, grouped by `gen_ai.request.model`, or sum the
`gen_ai.client.inference.usage.input_tokens` and `.output_tokens` counters by
`gen_ai.request.model`. ADK's own `gen_ai.client.token.usage` histogram holds
the same counts split by `gen_ai.token.type`.

### Read a model call's messages

With content capture set to `true` or `EVENT_ONLY`, open the
`gen_ai.client.inference.operation.details` record for the `generate_content`
span. It holds the system instructions and the messages in the conventions'
format.

## Production Patterns

- **Turn content capture off for real data.** Set
  `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=false`. Under schema
  version 1, also set `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS=false`.
- **Cap attribute length.** Tool definitions, messages and tool results can
  be long. The example sets `OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT=4096`.
- **Bound every run twice.** A call budget in the callbacks stops a loop, and
  `asyncio.wait_for` stops a slow or stalled model or tool.
- **Put the prompt version and model digest on spans.** An Ollama tag can
  point at new weights. The example reads each model's digest from Ollama at
  startup.
- **Send through a collector.** The example exports OTLP HTTP to a collector,
  which authenticates to Scout and keeps a `debug` exporter for local checks.
- **Keep fault injection off.** The example's fault fields are refused unless
  `FILING_FAULTS_ENABLED=true`. Set it only for the scenario harness.

## Running Your Application

Run `quickstart.py` as in [Quick Start](#quick-start). For the full example on
ADK:

```bash showLineNumbers title="Terminal"
git clone https://github.com/base-14/examples.git
cd examples/python/ai-filing-analyst
cp .env.example .env
ollama pull qwen3.5:9B
ollama pull gemma4:e2b
make docker-up FRAMEWORK=adk
```

Set `SEC_USER_AGENT` in `.env` to your organisation's name and a contact
email first. Then ask a question:

```bash showLineNumbers title="Terminal"
curl -s -X POST http://localhost:8000/questions \
  -H 'Content-Type: application/json' \
  -d '{"ticker": "KVYO", "question": "What was Klaviyo'"'"'s revenue for its latest fiscal year?"}' | jq
```

`scripts/test-api.sh` runs seventeen scenarios, eight with injected faults,
and `scripts/verify-scout.sh` checks the telemetry each one produced. The
fault scenarios need the stack started with
`FILING_FAULTS_ENABLED=true make docker-up FRAMEWORK=adk`.

## Troubleshooting

### No ADK spans

No global tracer provider is set, so ADK writes to the no-op provider. Set
one at startup, or call `maybe_set_otel_providers()` with
`OTEL_EXPORTER_OTLP_ENDPOINT` set.

### Inference events arrive as separate message events

`ADK_TELEMETRY_SCHEMA_VERSION_OPT_IN=1` is set and
`OTEL_SEMCONV_STABILITY_OPT_IN` does not contain `gen_ai_latest_experimental`,
so ADK writes `gen_ai.user.message`, `gen_ai.choice` and similar events
instead of `gen_ai.client.inference.operation.details`. Unset the schema
variable, or add the opt-in.

### Prompts still show with capture turned off

Under schema version 1, `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS` is unset, so
ADK keeps content in the `gcp.vertex.agent.*` span attributes. Set it to
`false`.

### A tool error stops the run

The tool raised and no `on_tool_error_callback` returned a result. The
`execute_tool` span has error status and `error.type` set to the exception
class. Add a callback that returns the error as a result.

### Dependency conflict on opentelemetry-sdk

Another package needs OpenTelemetry later than 1.45.2. Pin the SDK and the
instrumentations to 1.45.2 and 0.66b2, or run that package in another
environment.

## FAQ

### Does Google ADK support OpenTelemetry?

Yes, Google ADK emits OpenTelemetry spans, `gen_ai.*` metrics and inference
events to the global tracer, meter and logger providers.

### Which spans does an ADK agent run produce?

One `invoke_workflow <agent>` per runner call, one `invoke_agent <agent>` per
agent run, one `generate_content <model>` per model call, and one
`execute_tool <tool>` per tool call.

### Does ADK work with OpenTelemetry on models other than Gemini?

Yes, the spans are the same through LiteLLM. The model name keeps the LiteLLM
route, such as `ollama_chat/qwen3.5:9B`.

### How do I add my own IDs to ADK spans?

Add a span processor that sets them in `on_start` from a context variable you
set around the run. ADK has no per-agent trace attributes.

### How do I turn off prompt capture in ADK?

Set `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=false`. It covers the
inference events and the spans. Under schema version 1, also set
`ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS=false` for ADK's `gcp.vertex.agent.*`
span attributes.

### Does ADK record token usage?

Yes, ADK records `gen_ai.usage.input_tokens` and `output_tokens` on each
`generate_content` span, and in its own `gen_ai.client.token.usage` histogram
and the v0.1.0 `gen_ai.client.inference.*` token metrics.

### Does ADK record cost?

No, ADK records token counts but not cost. Add a cost attribute in a span
exporter, as in
[Adding Cost and Error Type](#adding-cost-and-error-type-with-a-span-exporter).

### How do I trace one ADK agent calling another?

Attach the inner agent with `AgentTool`. It runs inside the outer agent's
`execute_tool` span, so both share one trace.

## What's Next?

### Related Guides

- [AI Agent Observability](../../../guides/ai-observability/agent-observability.md)
  \- agent timelines, conversation IDs and tool calls.
- [LLM Observability](../../../guides/ai-observability/llm-observability.md) -
  token, cost and latency signals.
- [Strands Agents](./strands-agents.md) - the same example on Strands.
- [Microsoft Agent Framework](./microsoft-agent-framework.md) - the same
  example on Agent Framework.
- [OpenAI Agents SDK](./openai-agents-sdk.md) - the same example on the
  OpenAI Agents SDK.
- [FastAPI](./fast-api.md) - the HTTP service in front of the agents.

### Scout Platform Features

- [Creating Alerts](../../../guides/creating-alerts-with-logx.md) - alert on
  failed runs or budget stops.
- [Dashboard Creation](../../../guides/create-your-first-dashboard.md) - chart
  tokens by model and runs by outcome.
- [All framework guides](/instrument/apps/auto-instrumentation/) -
  Auto-instrumentation overview for every language

## Complete Example

`ai-filing-analyst` answers questions about a US-listed company's reported
financials from SEC XBRL data. An analyst agent on local Ollama calls tools
and, for a ranking question, a second agent attached as a tool. A verifier
checks every figure against the tool results before the answer is served.
`FILING_FRAMEWORK=adk` runs it on ADK.

```text showLineNumbers
ai-filing-analyst/
|-- prompts/                     analyst and ranking prompts, named by UTC timestamp
|-- scripts/
|   |-- test-api.sh              seventeen scenarios
|   `-- verify-scout.sh          checks the run's telemetry in the collector output
`-- src/filing_analyst/
    |-- telemetry.py             providers, logging, run attributes, cost and error attributes
    |-- frameworks/adk.py        the two agents, callbacks, answer tool order, capture setting
    |-- agents.py                what every framework adapter shares
    |-- budget.py                the call budget counter
    |-- tools.py                 query_facts, compute_ratio, frame_values
    `-- verifier.py              the grounding check
```

Source:
[`python/ai-filing-analyst`](https://github.com/base-14/examples/tree/main/python/ai-filing-analyst).

## References

- [ADK observability](https://google.github.io/adk-docs/observability/).
- [ADK LiteLLM models](https://google.github.io/adk-docs/agents/models/litellm/).
- [OpenTelemetry GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai/tree/main/docs/gen-ai).
- [OpenTelemetry Python SDK](https://opentelemetry.io/docs/languages/python/).
- [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces).
