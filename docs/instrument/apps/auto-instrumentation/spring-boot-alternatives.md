---
title: Spring Boot OpenTelemetry Alternatives
sidebar_label: Spring Boot Alternatives
sidebar_position: 21
description:
  Spring Boot OpenTelemetry alternatives compared - Java Agent, SDK, and
  Spring Boot 4 Native Starter. When to use each with base14 Scout.
keywords:
  [
    opentelemetry java agent,
    spring boot java agent,
    zero code instrumentation,
    spring boot 4.0 opentelemetry,
    micrometer opentelemetry,
    spring boot monitoring alternatives,
    spring boot apm comparison,
    spring boot observability options,
    java agent vs sdk,
    spring boot native opentelemetry,
    spring boot native starter,
    java agent instrumentation,
    bytecode instrumentation,
  ]
---

# Spring Boot OpenTelemetry alternatives

There are two main alternatives to wiring the OpenTelemetry SDK into a Spring
Boot app yourself: the **OpenTelemetry Java agent**, which instruments 150+
libraries with no code changes, and Spring Boot 4's own
**`spring-boot-starter-opentelemetry`**, which exports through Micrometer.
This guide sets up both and explains when each one fits.

Looking for alternatives to OpenTelemetry itself? See
[OpenTelemetry alternatives](/opentelemetry-alternatives).

> 📌 **Looking for the recommended approach?**
>
> See [Spring Boot OpenTelemetry Instrumentation](./spring-boot.md) for the
> **OpenTelemetry SDK Integration** approach, which provides the best balance of
> features, stability, and flexibility for most production use cases.

:::tip TL;DR

Attach the OpenTelemetry Java Agent JAR at JVM startup with
`-javaagent:opentelemetry-javaagent.jar` for zero-code instrumentation of 150+
libraries - no dependency changes needed. On Spring Boot 4, the native
`spring-boot-starter-opentelemetry` starter offers Spring-managed OTel via
Micrometer. For production, the recommended path
remains the OpenTelemetry SDK Integration.

:::

## Overview

While the [OpenTelemetry SDK Integration](./spring-boot.md) is our recommended
approach for most Spring Boot applications, there are scenarios where
alternative approaches may be more suitable:

- **Java Agent**: Zero-code instrumentation when you can't modify application
  code
- **Spring Boot 4 Native Starter**: Spring's own OpenTelemetry starter, built
  on Micrometer

### When to Use These Alternatives

**Use Java Agent when:**

- You need zero-code instrumentation (no dependency changes allowed)
- Working with legacy applications where code changes are difficult
- You want maximum auto-instrumentation coverage (150+ libraries)
- Operations team manages instrumentation separately from dev team
- Quick proof-of-concept without modifying application

**Use Spring Boot 4 Native Starter when:**

- Your application runs on Spring Boot 4
- You want simpler Spring Boot dependency management
- Your team is standardizing on Micrometer abstractions
- You don't need advanced OpenTelemetry SDK features

**Stick with OpenTelemetry SDK Integration for:**

- Production deployments requiring stability and full feature support
- GraalVM native-image compilation
- Full OpenTelemetry API access for custom instrumentation
- Advanced use cases (custom exporters and processors)
- Multi-framework observability (using OpenTelemetry across Java, Node.js, etc.)

:::note Running this in production

Storing and querying this data at production volume is what base14 Scout does.
[See APM in base14 Scout](https://base14.io/scout/apm).

:::

## Prerequisites

### For Java Agent

- **Java**: JDK 8 or later, including Java 25
- **Spring Boot**: Any version (2.x, 3.x, or 4.x)
- **No dependencies required**: Java Agent works with any Spring Boot application
- **base14 Scout**: Running collector endpoint (see [Collector Setup](../../collector-setup/docker-compose-example.md))

### For Spring Boot 4 Native Starter

- **Java**: JDK 17 or later (Spring Boot 4 requirement)
- **Spring Boot**: 4.0 or later
- **base14 Scout**: Running collector endpoint

For general prerequisites and compatibility, see the [OpenTelemetry SDK
Integration guide](./spring-boot.md#prerequisites).

## Java Agent Approach

The Java Agent provides zero-code automatic instrumentation by attaching to your
JVM at startup. This is the fastest way to add OpenTelemetry to Spring Boot
applications without any code or dependency changes.

A working example of this approach is
[java/spring-boot-java25-mongodb-java-agent](https://github.com/base-14/examples/tree/main/java/spring-boot-java25-mongodb-java-agent).

### Download the Agent

Download the latest OpenTelemetry Java agent JAR:

```bash showLineNumbers
# Using wget
wget https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/latest/download/opentelemetry-javaagent.jar

# Or using curl
curl -L -O https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/latest/download/opentelemetry-javaagent.jar
```

For specific versions:

```bash showLineNumbers
# Download specific version (e.g., v2.33.1)
wget https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/download/v2.33.1/opentelemetry-javaagent.jar
```

### Basic Configuration

Configure the agent using environment variables:

```bash title=".env" showLineNumbers
# Service identification
OTEL_SERVICE_NAME=your-service-name
OTEL_RESOURCE_ATTRIBUTES=service.namespace=your-namespace,environment=development

# OTLP Exporter configuration
OTEL_EXPORTER_OTLP_ENDPOINT=http://scout-collector:4318
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_TRACES_EXPORTER=otlp
OTEL_METRICS_EXPORTER=otlp
OTEL_LOGS_EXPORTER=otlp

# Optional: Logging configuration
OTEL_LOG_LEVEL=info
```

### Running Your Application

Attach the agent when starting your Spring Boot application:

```mdx-code-block
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

<Tabs>
<TabItem value="jar" label="JAR Execution" default>
```

```bash showLineNumbers
# Basic usage
java -javaagent:opentelemetry-javaagent.jar \
  -jar your-spring-app.jar

# With environment variables
export OTEL_SERVICE_NAME=my-service
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318

java -javaagent:opentelemetry-javaagent.jar \
  -jar target/my-service-1.0.0.jar

# With JVM system properties
java -javaagent:opentelemetry-javaagent.jar \
  -Dotel.service.name=my-service \
  -Dotel.exporter.otlp.endpoint=http://localhost:4318 \
  -jar your-spring-app.jar
```

```mdx-code-block
</TabItem>
<TabItem value="maven" label="Maven (Spring Boot Plugin)">
```

```bash showLineNumbers
# Set environment variables
export OTEL_SERVICE_NAME=my-service
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318

# Run with Maven
mvn spring-boot:run -Dspring-boot.run.jvmArguments="-javaagent:opentelemetry-javaagent.jar"
```

```mdx-code-block
</TabItem>
<TabItem value="gradle" label="Gradle">
```

```bash showLineNumbers
# Set environment variables
export OTEL_SERVICE_NAME=my-service
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318

# Run with Gradle
./gradlew bootRun --args='--javaagent:opentelemetry-javaagent.jar'
```

```mdx-code-block
</TabItem>
</Tabs>
```

### Docker Configuration

Add the agent to your Docker image:

```docker title="Dockerfile" showLineNumbers
FROM eclipse-temurin:25-jre-jammy

WORKDIR /app

# Download OpenTelemetry Java agent
ADD https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/latest/download/opentelemetry-javaagent.jar /app/opentelemetry-javaagent.jar

# Copy application JAR
COPY target/my-service-1.0.0.jar /app/app.jar

# Set environment variables (can be overridden at runtime)
ENV OTEL_SERVICE_NAME=my-service
ENV OTEL_EXPORTER_OTLP_ENDPOINT=http://scout-collector:4318
ENV OTEL_RESOURCE_ATTRIBUTES=environment=demo

# Run application with agent
ENTRYPOINT ["java", "-javaagent:/app/opentelemetry-javaagent.jar", "-jar", "/app/app.jar"]
```

### Docker Compose

Configure the agent with Docker Compose:

```yaml title="docker-compose.yml" showLineNumbers
version: '3.8'

services:
  app:
    build: .
    ports:
      - "8080:8080"
    environment:
      OTEL_SERVICE_NAME: my-service
      OTEL_EXPORTER_OTLP_ENDPOINT: http://scout-collector:4318
      OTEL_RESOURCE_ATTRIBUTES: environment=dev,service.version=1.0.0
      OTEL_TRACES_EXPORTER: otlp
      OTEL_METRICS_EXPORTER: otlp
      OTEL_LOGS_EXPORTER: otlp
    depends_on:
      - scout-collector

  scout-collector:
    image: base14/scout-collector:latest
    ports:
      - "4318:4318"
```

### Kubernetes Deployment

Deploy with the agent in Kubernetes using an init container:

```yaml title="k8s-deployment.yaml" showLineNumbers
apiVersion: apps/v1
kind: Deployment
metadata:
  name: spring-boot-app
spec:
  template:
    spec:
      initContainers:
      - name: agent-downloader
        image: busybox:latest
        command: [sh, -c]
        args:
        - wget -O /otel-agent/opentelemetry-javaagent.jar https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/latest/download/opentelemetry-javaagent.jar
        volumeMounts:
        - {name: otel-agent, mountPath: /otel-agent}
      containers:
      - name: app
        image: myregistry/spring-boot-app:1.2.3
        env:
        - name: JAVA_TOOL_OPTIONS
          value: "-javaagent:/otel-agent/opentelemetry-javaagent.jar"
        - name: OTEL_SERVICE_NAME
          value: "spring-boot-app"
        - name: OTEL_EXPORTER_OTLP_ENDPOINT
          value: "http://scout-collector.observability.svc:4318"
        - name: OTEL_RESOURCE_ATTRIBUTES
          value: "environment=demo"
        volumeMounts:
        - {name: otel-agent, mountPath: /otel-agent}
      volumes:
      - name: otel-agent
        emptyDir: {}
```

### Advanced Configuration

Fine-tune agent behavior with additional environment variables:

```bash title="advanced-config.env" showLineNumbers
# Disable specific instrumentations
OTEL_INSTRUMENTATION_SPRING_WEBMVC_ENABLED=true
OTEL_INSTRUMENTATION_JDBC_ENABLED=true
OTEL_INSTRUMENTATION_LOGBACK_ENABLED=false

# Batch processor tuning
OTEL_BSP_SCHEDULE_DELAY=5000
OTEL_BSP_MAX_QUEUE_SIZE=2048
OTEL_BSP_MAX_EXPORT_BATCH_SIZE=512
```

See [OpenTelemetry Java Agent
Configuration](https://opentelemetry.io/docs/zero-code/java/agent/configuration/)
for all options.

### Supported Libraries

The Java agent automatically instruments **150+ libraries** including Spring MVC/WebFlux,
Spring Data JPA, JDBC drivers, Hibernate, MongoDB, Redis, Kafka, RestTemplate,
WebClient, Apache HttpClient, and more.

See the [complete list of supported libraries](https://github.com/open-telemetry/opentelemetry-java-instrumentation/blob/main/docs/supported-libraries.md).

### Custom Instrumentation with Agent

While the agent provides automatic instrumentation, you can add custom spans
using annotations:

```java title="src/main/java/com/example/service/PaymentService.java" showLineNumbers
package com.example.service;

import io.opentelemetry.instrumentation.annotations.WithSpan;
import io.opentelemetry.instrumentation.annotations.SpanAttribute;
import org.springframework.stereotype.Service;

@Service
public class PaymentService {

    // Automatically creates a span named "processPayment"
    @WithSpan
    public PaymentResult processPayment(
        @SpanAttribute("payment.amount") double amount,
        @SpanAttribute("payment.method") String method
    ) {
        // Business logic
        validatePayment(amount, method);
        return chargeCustomer(amount, method);
    }

    // Custom span name
    @WithSpan(value = "validate-payment")
    private void validatePayment(double amount, String method) {
        // Validation logic
    }
}
```

> ℹ️ **Note**: Annotations need `opentelemetry-instrumentation-annotations` as a
> dependency. For programmatic spans and metrics, add
> `io.opentelemetry:opentelemetry-api`; the agent supplies the implementation,
> so the [custom instrumentation code](./spring-boot.md#custom-instrumentation)
> for the SDK integration works unchanged.

### Agent Limitations

Be aware of these limitations when using the Java agent:

1. **Version Compatibility**: Agent must match library versions (bytecode
   mismatch can cause issues)
2. **GraalVM Native Image**: Poor support for native compilation
3. **Agent Conflicts**: May conflict with other agents (APM tools, profilers)
4. **No Spring Configuration**: Can't use `application.yml` (environment
   variables only)
5. **No SDK Customization in Code**: Span processors and exporters are set
   through agent configuration or extensions, not Spring beans
6. **Debugging**: Bytecode manipulation issues harder to troubleshoot

### Verifying Agent is Running

Check agent startup in logs:

```bash showLineNumbers
java -javaagent:opentelemetry-javaagent.jar -jar app.jar
# Look for: opentelemetry-javaagent - version: 2.33.1
```

Test with any HTTP endpoint and verify traces appear in Scout UI.

## Spring Boot 4 Native Starter Approach

Spring Boot 4 includes native OpenTelemetry support with
`spring-boot-starter-opentelemetry`, available directly from start.spring.io.
It exports Micrometer observations, Micrometer metrics and, with extra setup,
logs over OTLP.

### Setup

Add the native starter to a Spring Boot 4 application:

```mdx-code-block
<Tabs>
<TabItem value="maven-native" label="Maven (Spring Boot 4)">
```

```xml title="pom.xml" showLineNumbers
<properties>
    <!-- Spring Boot 4 manages OpenTelemetry versions -->
    <!-- No need to specify versions manually -->
</properties>

<!-- No dependencyManagement needed - Spring Boot 4 manages this -->

<dependencies>
    <!-- Spring Boot Starters -->
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>

    <!-- Spring Boot 4 Native OpenTelemetry Starter -->
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-opentelemetry</artifactId>
    </dependency>
</dependencies>
```

```mdx-code-block
</TabItem>
<TabItem value="gradle-native" label="Gradle (Spring Boot 4)">
```

```groovy title="build.gradle" showLineNumbers
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.1.2'
    id 'io.spring.dependency-management' version '1.1.7'
}

// No need to specify OpenTelemetry versions
// Spring Boot 4 manages all OpenTelemetry dependencies

dependencies {
    // Spring Boot Starters
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'

    // Spring Boot 4 Native OpenTelemetry Starter
    implementation 'org.springframework.boot:spring-boot-starter-opentelemetry'
}
```

```mdx-code-block
</TabItem>
</Tabs>
```

> ℹ️ **Note**: The native starter uses Micrometer APIs instead of direct
> OpenTelemetry APIs for custom instrumentation. See the [Migration
> Guide](#migrating-from-opentelemetry-sdk-integration-to-spring-boot-4) for API
> differences.

### Configuration

The native starter reads `management.*` properties, not `otel.*`:

```properties title="src/main/resources/application.properties" showLineNumbers
# Used as service.name
spring.application.name=my-service

# OTLP export, one endpoint per signal
management.opentelemetry.tracing.export.otlp.endpoint=http://scout-collector:4318/v1/traces
management.otlp.metrics.export.url=http://scout-collector:4318/v1/metrics
management.opentelemetry.logging.export.otlp.endpoint=http://scout-collector:4318/v1/logs
```

Spring Boot also maps `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES` and
`OTEL_EXPORTER_OTLP_ENDPOINT` onto these properties at startup, appending the
signal path to the general endpoint. Other `OTEL_*` variables are ignored.
Application logs are not bridged to OpenTelemetry out of the box, so the logs
endpoint only receives records once a log appender is wired in.

## Migrating from OpenTelemetry SDK Integration to Spring Boot 4

If you're using the OpenTelemetry SDK integration and want to move to Spring
Boot 4's native starter, follow this migration guide.

### Why Migrate?

**Consider migrating when:**

- Your application is on Spring Boot 4
- You want simpler dependency management
- Your team is standardizing on Micrometer abstractions
- You don't need advanced OpenTelemetry SDK features

**Stay with OpenTelemetry SDK integration if:**

- You need fine-grained SDK control
- You use OpenTelemetry across multiple frameworks
- You require custom span processors or exporters
- You want the latest OpenTelemetry features immediately

### Migration Steps

#### Step 1: Update Spring Boot Version

```xml title="pom.xml" showLineNumbers
<parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <!-- <version>3.5.16</version> -->
    <version>4.1.2</version>
    <relativePath/>
</parent>
```

#### Step 2: Replace Dependencies

**Remove OpenTelemetry SDK integration:**

```xml
<!-- Remove these -->
<dependency>
    <groupId>io.opentelemetry.instrumentation</groupId>
    <artifactId>opentelemetry-spring-boot-starter</artifactId>
</dependency>
```

**Add native starter:**

```xml
<!-- Add this -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-opentelemetry</artifactId>
</dependency>
```

#### Step 3: Remove BOM (Optional)

Spring Boot 4 manages OpenTelemetry versions:

```xml
<!-- Can remove this from dependencyManagement -->
<!--
<dependency>
    <groupId>io.opentelemetry.instrumentation</groupId>
    <artifactId>opentelemetry-instrumentation-bom</artifactId>
    <version>2.33.0</version>
    <type>pom</type>
    <scope>import</scope>
</dependency>
-->
```

#### Step 4: Update Configuration Properties

Replace the `otel.*` properties with their `management.*` equivalents:

```properties
# OpenTelemetry SDK Integration (old)
otel.service.name=my-service
otel.exporter.otlp.endpoint=http://localhost:4318

# Spring Boot 4 Native
spring.application.name=my-service
management.opentelemetry.tracing.export.otlp.endpoint=http://localhost:4318/v1/traces
management.otlp.metrics.export.url=http://localhost:4318/v1/metrics
```

#### Step 5: Migrate Custom Instrumentation Code

Replace OpenTelemetry API with Micrometer API:

**OpenTelemetry SDK Integration (OpenTelemetry API):**

```java
import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.api.trace.Tracer;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.StatusCode;
import io.opentelemetry.context.Scope;

@Service
public class PaymentService {
    private final Tracer tracer;

    public PaymentService(OpenTelemetry openTelemetry) {
        this.tracer = openTelemetry.getTracer("payment-service");
    }

    public void processPayment(PaymentRequest request) {
        Span span = tracer.spanBuilder("process_payment")
            .setAttribute("payment.amount", request.getAmount())
            .startSpan();

        try (Scope scope = span.makeCurrent()) {
            // Business logic
            chargeCustomer(request);
            span.setStatus(StatusCode.OK);
        } catch (Exception e) {
            span.recordException(e);
            span.setStatus(StatusCode.ERROR, "Payment failed");
            throw e;
        } finally {
            span.end();
        }
    }
}
```

**Spring Boot 4 Native (Micrometer API):**

```java
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.Span;

@Service
public class PaymentService {
    private final Tracer tracer;

    public PaymentService(Tracer tracer) {
        this.tracer = tracer;
    }

    public void processPayment(PaymentRequest request) {
        Span span = tracer.nextSpan().name("process_payment").start();

        try (Tracer.SpanInScope ws = tracer.withSpan(span)) {
            // Business logic
            span.tag("payment.amount", String.valueOf(request.getAmount()));
            chargeCustomer(request);
        } catch (Exception e) {
            span.error(e);
            throw e;
        } finally {
            span.end();
        }
    }
}
```

#### Step 6: Update Custom Metrics

**OpenTelemetry SDK Integration (OpenTelemetry Metrics):**

```java
import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.api.metrics.LongCounter;
import io.opentelemetry.api.metrics.Meter;

@Component
public class BusinessMetrics {
    private final LongCounter orderCounter;

    public BusinessMetrics(OpenTelemetry openTelemetry) {
        Meter meter = openTelemetry.getMeter("business-metrics");
        this.orderCounter = meter.counterBuilder("orders.created")
            .setDescription("Total orders created")
            .build();
    }

    public void recordOrder() {
        orderCounter.add(1);
    }
}
```

**Spring Boot 4 Native (Micrometer Metrics):**

```java
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Counter;

@Component
public class BusinessMetrics {
    private final Counter orderCounter;

    public BusinessMetrics(MeterRegistry meterRegistry) {
        this.orderCounter = meterRegistry.counter("orders.created",
            "description", "Total orders created");
    }

    public void recordOrder() {
        orderCounter.increment();
    }
}
```

### API Comparison Cheat Sheet

| Task | OpenTelemetry SDK Integration (OTEL API) | Spring Boot 4 (Micrometer) |
|------|------------------------------|------------------------------|
| **Create span** | `tracer.spanBuilder("name").startSpan()` | `tracer.nextSpan().name("name").start()` |
| **Set attribute** | `span.setAttribute("key", "value")` | `span.tag("key", "value")` |
| **Record exception** | `span.recordException(e)` | `span.error(e)` |
| **Create scope** | `try (Scope scope = span.makeCurrent())` | `try (Tracer.SpanInScope ws = tracer.withSpan(span))` |
| **Set status** | `span.setStatus(StatusCode.OK)` | Auto-managed by Micrometer |
| **Create counter** | `meter.counterBuilder("name").build()` | `meterRegistry.counter("name")` |
| **Increment counter** | `counter.add(1)` | `counter.increment()` |

### Testing the Migration

1. **Build the application**: Ensure no compilation errors
2. **Run locally**: Test with local collector
3. **Verify traces**: Check that spans appear in Scout
4. **Check metrics**: Ensure metrics are exported
5. **Test custom instrumentation**: Verify custom spans and attributes
6. **Performance test**: Compare overhead with OpenTelemetry SDK integration

### Rollback Plan

If you encounter issues:

1. Restore the previous Spring Boot parent version in `pom.xml`
2. Restore OpenTelemetry SDK integration dependencies
3. Restore OpenTelemetry API imports
4. Rebuild and redeploy

### When to Migrate

Migrate when the application is already on Spring Boot 4 and the team prefers
Micrometer APIs. Stay on the OpenTelemetry SDK integration if you depend on
`otel.*` configuration, the OpenTelemetry API, or the Logback appender that the
starter wires in.

## Troubleshooting

### Java Agent Issues

#### Agent Not Loading

**Symptom**: No traces appearing in Scout, no agent startup message in logs.

**Solution**:

```bash
# Verify agent path is correct
ls -lh opentelemetry-javaagent.jar

# Check JVM is actually loading the agent
java -javaagent:opentelemetry-javaagent.jar -jar app.jar
# Should see: opentelemetry-javaagent - version: 2.33.1
```

#### Version Compatibility Issues

**Symptom**: ClassNotFoundException, NoClassDefFoundError, or bytecode errors.

**Solution**:

- Update to latest Java agent version
- Check [supported libraries list](https://github.com/open-telemetry/opentelemetry-java-instrumentation/blob/main/docs/supported-libraries.md)
- Disable specific instrumentations if conflicts occur:

```bash
OTEL_INSTRUMENTATION_[LIBRARY]_ENABLED=false
```

#### Agent Conflicts with Other Tools

**Symptom**: Application fails to start or behaves incorrectly when agent is attached.

**Solution**:

- Check for other JVM agents (APM tools, profilers)
- Load OpenTelemetry agent last in `-javaagent` list
- Consider using OpenTelemetry SDK Integration instead for better compatibility

### Spring Boot 4 Native Starter Issues

#### Micrometer API Confusion

**Symptom**: Compilation errors when trying to use OpenTelemetry API directly.

**Solution**:

The Spring Boot 4 Native Starter uses Micrometer, not the OpenTelemetry API directly:

```java
// Don't use OpenTelemetry API
// import io.opentelemetry.api.trace.Tracer;

// Use Micrometer API instead
import io.micrometer.tracing.Tracer;
```

See [API Comparison](#api-comparison-cheat-sheet) for migration guide.

#### Dependency Management Issues

**Symptom**: Version conflicts or missing dependencies.

**Solution**:

Remove custom OpenTelemetry BOMs - Spring Boot 4 manages versions:

```xml
<!-- Remove from dependencyManagement -->
<!--
<dependency>
    <groupId>io.opentelemetry.instrumentation</groupId>
    <artifactId>opentelemetry-instrumentation-bom</artifactId>
    ...
</dependency>
-->
```

### For Other Issues

See the [SDK Integration troubleshooting
guide](./spring-boot.md#troubleshooting) for:

- Framework-specific issues (Spring MVC, JPA, etc.)
- Security considerations
- Performance optimization
- General OpenTelemetry problems

## Frequently Asked Questions

### Is the Spring Boot 4 Native Starter ready for production?

The Spring Boot 4 native starter is production-ready: it ships with Spring
Boot 4, which has been generally available since November 2025. base14
recommends the OpenTelemetry SDK integration for most applications, because it
exports logs without extra setup and gives direct OpenTelemetry API access.

### Can I use the Java Agent with Spring Boot 4?

Yes! Java Agent works with any Spring Boot version (2.x, 3.x, or 4.x). It's
version-agnostic since it uses bytecode instrumentation rather than
dependencies.

### Will Java Agent work with GraalVM native-image?

No. Java Agent relies on bytecode manipulation which doesn't work well with
native compilation. Use [OpenTelemetry SDK Integration](./spring-boot.md) for GraalVM
support.

### Can I use application.yml with Java Agent?

No. Java Agent only supports environment variables for configuration. You cannot
use `application.yml` or `application.properties` for OpenTelemetry
configuration when using the agent.

For Spring Boot configuration support, use [OpenTelemetry SDK
Integration](./spring-boot.md#configuration).

### When should I use Java Agent vs OpenTelemetry SDK Integration?

Use the Java Agent when you cannot change the application: legacy apps, a
quick evaluation, or instrumentation managed by the ops team rather than by
the app's own dependencies. Use the OpenTelemetry SDK integration when you
build for GraalVM native image, need custom instrumentation, or want the
setup to follow the app's own Spring Boot configuration.

## Related Resources

### Recommended Approach

- [Spring Boot OpenTelemetry Instrumentation](./spring-boot.md) - Our
  recommended **OpenTelemetry SDK Integration** approach with complete setup,
  configuration, and production guidance

### Additional Resources

The following topics are covered in the SDK Integration guide:

- [Framework-Specific Features](./spring-boot.md#framework-specific-features) -
  Spring MVC, JPA, RestTemplate, WebClient
- [Security Considerations](./spring-boot.md#security-considerations) -
  Sensitive data masking, compliance
- [Performance Considerations](./spring-boot.md#performance-considerations) -
  Optimization and overhead analysis
- [Running Your Application](./spring-boot.md#running-your-application) - Local
  development and production deployment

### Reference

- [OpenTelemetry Java Agent Documentation](https://opentelemetry.io/docs/zero-code/java/agent/)
- [Spring Boot 4.0 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes)
- [Micrometer Tracing Documentation](https://micrometer.io/docs/tracing)
- [base14 Scout Documentation](/)

### Related Guides

- [Custom Java Instrumentation](../custom-instrumentation/java.md) - Manual
  instrumentation patterns
- [Docker Compose Setup](../../collector-setup/docker-compose-example.md) -
  Local development collector setup
- [Kubernetes Deployment](../../collector-setup/kubernetes-helm-setup.md) -
  Production collector deployment
- [All framework guides](/instrument/apps/auto-instrumentation/) -
  Auto-instrumentation overview for every language
