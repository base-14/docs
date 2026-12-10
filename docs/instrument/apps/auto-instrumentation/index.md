---
title: "Auto-instrumentation: zero-code OpenTelemetry setup"
sidebar_label: Overview
sidebar_position: 1
description:
  Zero-code OpenTelemetry auto-instrumentation for Python, Node.js, Java, Go,
  Rust, Ruby, PHP, .NET, and Elixir frameworks. Get traces, metrics, and logs
  with minimal setup.
keywords:
  [
    opentelemetry auto instrumentation,
    zero code instrumentation,
    automatic tracing,
    apm setup,
    distributed tracing,
    opentelemetry python,
    opentelemetry nodejs,
    opentelemetry java,
    base14 scout,
  ]
---

# Auto-Instrumentation

Auto-instrumentation provides **zero-code observability** by automatically
capturing traces, metrics, and logs from your application and its dependencies.
This is the fastest way to get started with OpenTelemetry. If you want to verify
your collector is working first, try the
[Hello World guide](/instrument/apps/hello-world).

## When to Use Auto-Instrumentation

| Use Case                          | Recommendation                                              |
| --------------------------------- | ----------------------------------------------------------- |
| Quick proof-of-concept            | ✅ Auto-instrumentation                                     |
| Standard HTTP/database operations | ✅ Auto-instrumentation                                     |
| Business-specific metrics         | ❌ Use [custom instrumentation](../custom-instrumentation/) |
| Fine-grained span control         | ❌ Use [custom instrumentation](../custom-instrumentation/) |
| Legacy framework not supported    | ❌ Use [custom instrumentation](../custom-instrumentation/) |

## On Kubernetes, Without Code Changes

If your applications run on Kubernetes, Scout Operator can add the
OpenTelemetry agent to a pod when it starts, with one annotation and no change
to the image. It covers Java, Node.js, Python, .NET, Go, PHP, Ruby, Apache
HTTPD, and nginx. See
[Scout Operator auto-instrumentation](../../collector-setup/scout-operator/auto-instrumentation.md).

Use the framework guides below when you add instrumentation in code, or need
spans and metrics the agents do not produce.

## Frameworks by Language

### Python

| Framework               | Guide                                             | What's Instrumented                                                               |
| ----------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| Django                  | [Django OpenTelemetry](./django)                                | HTTP requests, ORM queries, middleware, templates, Celery tasks                   |
| Flask                   | [Flask](./flask)                                  | HTTP requests, Jinja2 templates, SQLAlchemy                                       |
| FastAPI                 | [FastAPI OpenTelemetry](./fast-api)                             | HTTP requests, async handlers, Pydantic validation                                |
| Litestar                | [Litestar OpenTelemetry](./litestar)                            | HTTP requests, asyncpg, SQLAlchemy, httpx, msgspec validation                     |
| Celery                  | [Celery OpenTelemetry](./celery)                                | Task execution, retries, worker lifecycle                                         |
| LangChain               | [LangChain OpenTelemetry](./langchain)                          | Agent runs, LLM calls, tool execution, RAG retrieval, token/cost tracking         |
| LangGraph               | [LangGraph OpenTelemetry](./langgraph)                          | Agent pipelines, LLM calls, tool nodes, conditional routing, token/cost tracking  |
| LlamaIndex              | [LlamaIndex OpenTelemetry](./llamaindex)                        | LLM calls, structured output, token/cost tracking, quality evaluation             |
| Pydantic AI             | [Pydantic AI OpenTelemetry](./pydantic-ai)                      | Agent runs, LLM calls, tool execution, token usage, prompt versions               |
| Pydantic AI on Temporal | [Pydantic AI on Temporal OpenTelemetry](./pydantic-ai-temporal) | Durable agent workflows, replay-safe spans, signal and update links, case metrics |
| Strands Agents          | [Strands Agents OpenTelemetry](./strands-agents)                | Agent runs, LLM calls, tool execution, agents as tools, trace-correlated logs     |
| Google ADK              | [Google ADK OpenTelemetry](./google-adk)                        | Agent runs, LLM calls, tool execution, agents as tools, inference events          |
| Microsoft Agent Framework | [Microsoft Agent Framework OpenTelemetry](./microsoft-agent-framework) | Agent runs, LLM calls, tool execution, agents as tools, message events |
| OpenAI Agents SDK       | [OpenAI Agents SDK OpenTelemetry](./openai-agents-sdk)          | Workflows, agent runs, LLM calls, tool execution, agents as tools                 |

### Node.js

| Framework         | Guide                | What's Instrumented                               |
| ----------------- | -------------------- | ------------------------------------------------- |
| Express           | [Express OpenTelemetry](./express)             | HTTP requests, middleware, routing                |
| Fastify           | [Fastify OpenTelemetry](./fastify)             | HTTP requests, hooks, plugins, PostgreSQL, BullMQ |
| Hono              | [Hono OpenTelemetry](./hono)                   | HTTP requests, middleware, PostgreSQL, BullMQ     |
| Elysia (Bun)      | [Elysia](./elysia)               | HTTP requests, middleware, structured logging     |
| tRPC              | [tRPC OpenTelemetry](./trpc)                   | Procedures, Prisma queries, PostgreSQL            |
| NestJS            | [NestJS](./nestjs)               | Controllers, services, guards, interceptors       |
| Next.js           | [Next.js OpenTelemetry](./nextjs-scout)        | SSR, route handlers, outbound fetch — direct OTLP to Scout, no collector |
| Next.js (full-stack) | [Next.js Full-Stack OpenTelemetry](./nextjs-fullstack) | Browser + server traces, error boundaries, Web Vitals, OTLP proxy route |
| Next.js (collector) | [Next.js Collector OpenTelemetry](./nextjs)  | SSR, API routes, middleware, React components — exports to your collector |
| Node.js (generic) | [Node.js OpenTelemetry](./nodejs)              | HTTP, filesystem, child processes                 |
| Vercel AI SDK     | [Vercel AI SDK OpenTelemetry](./vercel-ai-sdk) | LLM calls, AI pipelines, token/cost tracking      |
| Mastra            | [Mastra OpenTelemetry](./mastra)               | Agent runs, LLM calls, tool calls through the OTel bridge |

### Frontend / Browser

| Framework | Guide                | What's Instrumented                                            |
| --------- | -------------------- | -------------------------------------------------------------- |
| Angular   | [Angular OpenTelemetry](./angular) | Browser traces, Core Web Vitals metrics, error logs (zoneless) |
| React     | [React OpenTelemetry](./react)     | Routes, clicks, fetch/XHR, Core Web Vitals, error logs         |

### Java / JVM

| Framework         | Guide                                      | What's Instrumented                    |
| ----------------- | ------------------------------------------ | -------------------------------------- |
| Spring Boot       | [Spring Boot OpenTelemetry](./spring-boot)               | REST controllers, JPA, JDBC, messaging |
| Spring Boot (alt) | [Alternatives OpenTelemetry](./spring-boot-alternatives) | Micrometer, manual agent setup         |
| Quarkus           | [Quarkus OpenTelemetry](./quarkus)                       | REST endpoints, Hibernate, Kafka       |
| Micronaut         | [Micronaut OpenTelemetry](./micronaut)                   | HTTP endpoints, Hibernate JPA, logs    |
| Ktor (Kotlin)     | [Ktor OpenTelemetry](./ktor)                             | HTTP routing, Exposed ORM, logs        |

### Ruby

| Framework                | Guide                          | What's Instrumented                             |
| ------------------------ | ------------------------------ | ----------------------------------------------- |
| Rails 6+ (Ruby 3.1+)     | [Rails](./rails)               | Controllers, ActiveRecord, ActionCable, Sidekiq |
| Rails 5.x–6.1 (EOL Ruby) | [Rails Legacy OpenTelemetry](./rails-legacy) | Controllers, ActiveRecord (pinned SDK versions) |

### Go

| Framework            | Guide                                              | What's Instrumented                              |
| -------------------- | -------------------------------------------------- | ------------------------------------------------ |
| Go (net/http)        | [Go](./go)                                         | HTTP handlers, database/sql, gRPC                |
| Go stdlib + Postgres | [Go stdlib + Postgres OpenTelemetry](./go-stdlib-postgres)       | net/http server + client, pgx queries, slog logs |

### Rust

| Framework | Guide                    | What's Instrumented                         |
| --------- | ------------------------ | ------------------------------------------- |
| Actix Web | [Actix Web](./actix-web) | HTTP requests, middleware, database queries |
| Axum      | [Axum OpenTelemetry](./axum)           | Handlers, middleware, tower layers          |

### PHP

| Framework       | Guide                    | What's Instrumented                                             |
| --------------- | ------------------------ | --------------------------------------------------------------- |
| Laravel         | [Laravel OpenTelemetry](./laravel)     | HTTP requests, Eloquent, queues, caching                        |
| Slim 4 / Slim 3 | [Slim OpenTelemetry](./slim)           | HTTP requests, MongoDB, metrics, log correlation                |
| Symfony         | [Symfony OpenTelemetry](./symfony)     | HTTP requests, Doctrine ORM, HTTP client, logs                  |
| WordPress       | [WordPress OpenTelemetry](./wordpress) | HTTP requests, WP lifecycle, template selection, mysqli queries |

### .NET

| Framework    | Guide                          | What's Instrumented                       |
| ------------ | ------------------------------ | ----------------------------------------- |
| ASP.NET Core | [.NET OpenTelemetry](./dotnet)               | HTTP requests, EF Core, HttpClient        |
| .NET Aspire  | [.NET Aspire](./dotnet-aspire) | Multi-service tracing, HTTP, EF Core       |

### Elixir

| Framework | Guide                       | What's Instrumented                 |
| --------- | --------------------------- | ----------------------------------- |
| Phoenix   | [Phoenix OpenTelemetry](./elixir-phoenix) | Controllers, Ecto, LiveView, PubSub |

### Mobile / Cross-Platform

| Framework | Guide                           | What's Instrumented                                               |
| --------- | ------------------------------- | ----------------------------------------------------------------- |
| Flutter   | [Flutter](../../mobile/flutter) | HTTP requests, crash handling, app lifecycle, distributed tracing |

## How Auto-Instrumentation Works

import ThemedImage from '@theme/ThemedImage';

<ThemedImage alt="Auto-instrumentation architecture diagram" sources={{
    light: '/img/docs/auto-instrumentation-architecture.png',
    dark: '/img/docs/auto-instrumentation-architecture-dark.png',
  }} />

## Next Steps

1. **Choose your framework** from the tables above
2. **Follow the guide** to add auto-instrumentation
3. **Add [custom instrumentation](../custom-instrumentation/)** for
   business-specific telemetry
