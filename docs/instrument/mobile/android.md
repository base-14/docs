---
title: Android RUM with scout-android (Kotlin)
sidebar_label: Android
sidebar_position: 21
description:
  Android OpenTelemetry RUM for native Kotlin/Java apps with the
  scout-android SDK. Captures taps, screens, crashes, ANR, HTTP, and
  frame metrics as traces.
keywords:
  [
    android opentelemetry,
    android rum,
    android crash reporting,
    android ndk crash,
    application exit info,
    android anr detection,
    jetpack compose observability,
    android distributed tracing,
    android otlp exporter,
    scout-android,
  ]
---

# Android OpenTelemetry instrumentation

`scout-android` is a native Kotlin SDK that ships **zero-config
OpenTelemetry RUM** for Android. One `Scout.initialize(...)` call
auto-captures the full Real User Monitoring event set — taps, screens,
crashes, ANR, jank, startup, lifecycle — and exports it as OTLP traces,
metrics, and logs to a Scout collector.

```kotlin
Scout.initialize(
  this,
  ScoutConfig(
    serviceName = "my-app",
    endpoint = "https://otel.example.com",
  ),
)
```

That's the only code you write. Every tap, screen view, crash, ANR,
frozen frame, and startup is gathered automatically — no manual
`Scout.track(...)` calls anywhere in your app. HTTP tracking is the one
opt-in (add one OkHttp interceptor — see below).

## What You Get

| Capability | Signal | Mechanism |
|---|---|---|
| Screen / navigation | `screen_view` (long-lived **root span**) + `screen_load` + `view_session` | `ActivityLifecycleCallbacks` (250 ms post-resume debounce); Compose via `NavController.trackScoutScreens()`. Root span is resurrected on the next launch if the process dies mid-screen |
| App startup | `app_startup` span with `app_startup.type = cold \| warm` | Cold: `Process.getStartUptimeMillis()` → first resume. Warm: `onStart` |
| FBC vital (First Build Complete) | `app_vital` span with `vital.name = fbc` | Emitted from cold start; ready as a first-class dashboard vital |
| INV vital (Interaction → Next View) | `app_vital` span with `vital.name = inv` | Tap timestamp correlated with the next `screen_view` within 5 s |
| Lifecycle | `app_lifecycle.changed` (`device.app.lifecycle.resumed` / `.paused`) | `ProcessLifecycleOwner`; also drives session foreground/background |
| Tap tracking | `user_interaction` span (`ui.type = tap`, target, name source, x/y) | `Window.Callback` wrap intercepting `ACTION_UP`. Label resolved from Compose semantics (contentDescription / text / testTag) or the View tree (contentDescription → resource id → `TextView` text → class name) |
| HTTP requests | `http.request` CLIENT span with method, URL, status, duration | `ScoutOkHttpInterceptor` — **opt-in**: add it to your `OkHttpClient`. Injects a W3C `traceparent` on first-party hosts |
| Errors (handled) | `error` span with `error.fingerprint`, breadcrumbs | `Scout.reportError(...)` |
| JVM crashes | `native_crash` span with `crash.type = jvm_exception`, `crash.reason` (`<class>: <message>`), `crash.stack_trace`, `crash.thread_name`, `error.type`, `error.stack_trace`, `error.fingerprint`, `crash.last_screen`, breadcrumbs | `Thread.setDefaultUncaughtExceptionHandler` persists synchronously; replayed on next launch. Before scout-android 0.1.15 this was an `app_crash` span |
| Native crashes | `native_crash` span with `crash.reason` (for example `SIGSEGV (SEGV_MAPERR)`), crash time, signal info, registers, stack, memory map, binary images (ELF build-ids, including libraries loaded after init) | Custom NDK signal handler (`libscout_crash`) + `ApplicationExitInfo` (API 30+). Each OS death is reported exactly once (persisted watermark); normal exits (swipe-away, Force Stop, `exit()`) are never reported as crashes |
| Unclean exits | `app_unclean_exit` span (`crash.type = unclean_termination`; not counted as a crash, shown on the session timeline) with the dead session's `session.id`, `crash.previous_session_id`, `crash.started_at`, `crash.timestamp` (last active), `crash.status = started`, `crash.last_screen`, breadcrumbs, and `crash.os_reason_name` on Android 11+ (for example `low_memory`, `signaled`) | Checked on the next launch: sent when the previous process died in the foreground and no crash handler reported it, such as a memory or OS kill. Not sent after Force Stop, an app update, a reboot, or a kill while backgrounded. From scout-android 0.1.15 |
| ANR | `anr` span with thread dump + breadcrumbs | Main-thread watchdog (`scout-anr-watchdog`, polls at `anrThresholdMs / 5`, clamped 200-1000 ms) + `ApplicationExitInfo` `REASON_ANR` post-mortem tombstone. One freeze is counted once (`anr.source = watchdog \| exit_info`) |
| Jank | `long_task` (≥ `longTaskThresholdMs`) + `frozen_frame` (≥ `frozenFrameThresholdMs`) | AndroidX `JankStats` per Activity window |
| Memory (opt-in) | `android.memory.usage` gauge (`By`) | `scout-metrics` thread polling every `vitalsCollectionIntervalSeconds` (60 s). Off by default (`enableMemoryMetrics`) |
| CPU (opt-in) | `android.cpu.usage` gauge (`%`) | Reads `/proc/self/stat`. Off by default (`enableCpuMetrics`) |
| Frame (opt-in) | `android.frame.build_time` gauge (`ms`) | Drains `FrameStats` averages. Off by default (`enableFrameMetrics`) |
| Device / network context | `network.connection.type`, device attributes | `DynamicAttributes` + `DeviceResources` as resource attributes (always on) |
| Logs | OTLP logs | `Scout.log*()` |
| Anonymous user id | `user.anonymous_id` on every span | UUID minted on first launch, persisted |

:::note Running this in production

Storing and querying these sessions at production volume is what base14 Scout
does. [Check out Scout RUM](https://base14.io/scout/rum).

:::

## Prerequisites

| Requirement | Version |
|---|---|
| `minSdkVersion` | ≥ 26 (`ApplicationExitInfo` features activate from API 30+) |
| `compileSdkVersion` | 35 |
| Android Gradle Plugin | ≥ 8.0 |
| Gradle | ≥ 7 |
| JDK | 17 |
| NDK (bundled native crash handler) | 27.1.12297006 |
| CMake | 3.22.1 |

The native signal handler ships as a prebuilt `libscout_crash` inside
the artifact for `arm64-v8a`, `x86_64`, `armeabi-v7a`, and `x86` — no
NDK setup is required in your app.

## Installation

`scout-android` is published on Maven Central. Add `mavenCentral()` to
your repositories and the dependency to your module:

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
  repositories {
    google()
    mavenCentral()
  }
}

// app/build.gradle.kts
dependencies {
  implementation("io.base14:scout-android:0.1.14")
}
```

`scout-android` re-exports `scout-core` transitively (`api(...)`) — you
do not add `scout-core` yourself.

## Initialization

Initialize once, as early as possible — in your `Application.onCreate()`
so the crash handler is armed and cold-start timing is anchored before
the first Activity:

```kotlin
import android.app.Application
import io.base14.scout.android.Scout
import io.base14.scout.core.ScoutConfig

class MyApp : Application() {
  override fun onCreate() {
    super.onCreate()
    Scout.initialize(
      this,
      ScoutConfig(
        serviceName = "my-app",
        serviceVersion = "1.0.0",
        endpoint = "https://otel.example.com",
        headers = mapOf("Authorization" to "Bearer …"),
      ),
    )
  }
}
```

`initialize` is **idempotent** — a second call is a no-op. Read-only
state is available on `Scout`: `isInitialized`, `sessionId`, `userId`,
`anonymousId`.

### Screen tracking with Compose Navigation

Activity screens are tracked automatically. For Compose Navigation,
attach the tracker to your `NavController` so route changes emit
`screen_view`:

```kotlin
val navController = rememberNavController()
navController.trackScoutScreens()
```

You can also set the current screen manually at any time —
`Scout.setScreen("Checkout")` switches the screen tracker to manual
mode.

### HTTP tracking (opt-in)

HTTP is the one signal you wire up. Add `ScoutOkHttpInterceptor` to your
client:

```kotlin
val client = OkHttpClient.Builder()
  .addInterceptor(ScoutOkHttpInterceptor())
  .build()
```

It emits an `http.request` span per call, skips the collector endpoint
and any `ignoreUrlPatterns`, and injects a W3C `traceparent` header on
hosts listed in `firstPartyHosts`.

### Setting user identity

```kotlin
Scout.setUser(
  id = "user-123",
  attributes = mapOf(
    "email" to "jane@example.com",
    "plan" to "pro",
  ),
)

// On logout:
Scout.clearUser()
```

`user.id` and every attribute ride on every span until cleared.

### Per-user sampling

To decide per user whether sessions are recorded, for example from your
remote config, pass the cached value at initialization with `userSampling`
and update it on login with `Scout.setUserSampling(value)`, before `setUser`:

```kotlin
Scout.setUserSampling(remoteConfig.fetchRumEnabled(user.id))
Scout.setUser(user.id)
```

`true` records all of the user's sessions, `false` drops their spans (logs,
metrics, and errors still flow), and `null` falls back to `sessionSampleRate`.
A new value applies from the next session start. See
[Per-user Sampling](./user-sampling.md) for the full behavior.

### Turning RUM off at runtime

To turn RUM fully off, for example outside working hours or when a background
job wakes the app, pass `enabled` at initialization and call
`Scout.setEnabled(true | false)` at runtime. While it is off, nothing leaves the
device, errors and crashes included, and no session is counted. Turning it on
always starts a new session. See
[Turning RUM Off at Runtime](./runtime-enable.md) for the full behavior.

### Setting session attributes

```kotlin
Scout.setSessionAttributes(mapOf("tenant" to "acme", "ab_bucket" to "B"))
Scout.clearSessionAttributes()
```

They attach to every subsequent span, metric, and log for the rest of
the session, and persist until cleared.

## Configuration

`ScoutConfig` is the single config object. `serviceName` and `endpoint`
are the only **required** fields; everything else has a sensible
default.

### Identity

| Field | Type | Default | Description |
|---|---|---|---|
| `serviceName` | `String` | **(required)** | Logical app identifier. Used as `service.name`. Must be non-blank. |
| `endpoint` | `String` | **(required)** | OTLP-HTTP collector URL. `/v1/traces`, `/v1/metrics`, `/v1/logs` are appended automatically. Must be non-blank. |
| `serviceVersion` | `String?` | `null` | Maps to `service.version`. Auto-detected if null. |
| `environment` | `String?` | `null` | Deployment environment (e.g. `production`). |
| `headers` | `Map<String, String>` | `{}` | Extra HTTP headers on every OTLP export. Use for auth. |
| `resourceAttributes` | `Map<String, String>` | `{}` | Extra attributes merged into every signal's `Resource`. |

### Sessions

| Field | Type | Default | Description |
|---|---|---|---|
| `sessionSampleRate` | `Double (0-100)` | `1.0` | Percent of sessions sampled — default **1%**. Decided once per session; a sampled session sends everything (spans, metrics, logs), an unsampled one sends nothing. |
| `alwaysCaptureErrors` | `Boolean` | `true` | Error / crash / ANR-class spans bypass `sessionSampleRate` and are always exported. |
| `userSampling` | `Boolean?` | `null` | Per-user sampling decided by your app. `true` records all of this user's sessions, `false` drops their spans (logs, metrics, and errors still flow), `null` uses `sessionSampleRate`. Applies from the next session start and is persisted. See [Per-user Sampling](./user-sampling.md). |
| `enabled` | `Boolean` | `true` | Whether RUM is on for this launch. `false` sends nothing and creates no session until `Scout.setEnabled(true)`. Not persisted. See [Turning RUM Off at Runtime](./runtime-enable.md). |
| `sessionTimeoutMinutes` | `Int` | `30` | Inactivity timeout before a new `session.id` is minted. |
| `maxSessionDurationMinutes` | `Int` | `60` | Hard cap on session lifetime. |

### Network

| Field | Type | Default | Description |
|---|---|---|---|
| `firstPartyHosts` | `List<String>` | `[]` | Hosts that receive a W3C `traceparent` header. Supports exact match or `*.host` wildcards. |
| `ignoreUrlPatterns` | `List<String>` | `[]` | URL substrings excluded from HTTP tracking. |

### Thresholds

| Field | Type | Default | Description |
|---|---|---|---|
| `anrThresholdMs` | `Long` | `5000` | Main-thread block duration that fires an `anr` span. |
| `longTaskThresholdMs` | `Long` | `100` | Frame duration that qualifies as a `long_task`. |
| `frozenFrameThresholdMs` | `Long` | `700` | Frame duration that qualifies as a `frozen_frame`. |

### Batching & export (applies to spans, metrics, AND logs)

| Field | Type | Default | Description |
|---|---|---|---|
| `exportIntervalSeconds` | `Int` | `30` | One export cadence for spans, metrics, and logs (coerced ≥ 1). |
| `maxExportBatchSize` | `Int` | `512` | Max items per export batch, per signal. |
| `maxQueueSize` | `Int` | `2048` | Max items buffered awaiting export; overflow is dropped. |
| `maxRetries` | `Int` | `0` | Delivery attempts after a failed export. Default **0 = at-most-once**. |
| `metricExportIntervalSeconds` | `Int?` | `null` | Metrics-only override of `exportIntervalSeconds`. |
| `vitalsCollectionIntervalSeconds` | `Int` | `60` | How often memory/CPU/frame gauges are polled (when enabled). |

### Per-metric switches

The SDK ships **no metrics by default** — each gauge is opt-in.

| Field | Default | Description |
|---|---|---|
| `enableMetrics` | `true` | Master switch for the metrics pipeline. Individual gauges still need their own switch below. |
| `enableMemoryMetrics` | `false` | `android.memory.usage` gauge. |
| `enableCpuMetrics` | `false` | `android.cpu.usage` gauge. |
| `enableFrameMetrics` | `false` | `android.frame.build_time` gauge. |

### Auto-instrumentation toggles

Every auto-instrumentation can be turned off independently. Span and log
instrumentation defaults to **on**; metric collection defaults to
**off** (see [Per-metric switches](#per-metric-switches)).

| Toggle | Default | What you lose when `false` |
|---|---|---|
| `enableScreenTracking` | `true` | `screen_view` / `screen_load` / `view_session` spans. |
| `enableTapTracking` | `true` | All `user_interaction` spans. |
| `enableHttpTracking` | `true` | `http.request` spans from `ScoutOkHttpInterceptor`. |
| `enableErrorTracking` | `true` | `error` spans — including manual `Scout.reportError(...)` calls, which become no-ops. |
| `enableCrashTracking` | `true` | JVM and NDK `native_crash` + `ApplicationExitInfo` fallback + unclean-exit `app_unclean_exit`. |
| `enableAnrTracking` | `true` | `anr` spans (watchdog + tombstone). |
| `enableJankTracking` | `true` | `long_task` / `frozen_frame` spans. |
| `enableLifecycleTracking` | `true` | `app_lifecycle.changed` spans and the session foreground/background transitions they drive. |
| `enableStartupTracking` | `true` | `app_startup` spans and the FBC vital. |
| `enableLogging` | `true` | `Scout.log*()` calls become no-ops. |

### Offline buffer

Offline buffering is **fully disabled by default** — nothing is written
to disk, and a batch that fails to export is dropped (strict
at-most-once delivery).

| Field | Type | Default | Description |
|---|---|---|---|
| `offlineBufferEnabled` | `Boolean` | `false` | Master toggle. Persist failed batches and replay them on next `initialize()` or connectivity change. |
| `maxOfflineStorageMb` | `Int` | `5` | Cap on the on-disk offline buffer. Once it is exceeded, the oldest persisted batches are pruned first (FIFO). Only active when `offlineBufferEnabled` is on. |

When `offlineBufferEnabled` is on, the persisted queue is also bounded by
`maxQueueSize` and `maxExportBatchSize` — the same limits the in-memory
path uses.

### Diagnostics

| Field | Type | Default | Description |
|---|---|---|---|
| `debugLogging` | `Boolean` | `false` | Print SDK-internal export logging to Logcat. Use it to confirm batches are leaving the device; leave it off in release builds. |

### Filtering — `beforeSend`

Your app's last look at every span, log and metric before it leaves
the device. Edit `attributes` in place to change what is sent, or
return `false` to drop the item. The SDK adds no rules of its own.

```kotlin
import io.base14.scout.core.ScoutBeforeSend
import io.base14.scout.core.semantics.ScoutAttributes

private val EMAIL = Regex("\\S+@\\S+") // compiled once, not per item

ScoutConfig(
  // …
  beforeSend = { name, attributes ->
    attributes.remove("user.email")
    (attributes[ScoutAttributes.URL_FULL] as? String)?.let {
      attributes[ScoutAttributes.URL_FULL] =
        it.substringBefore("?").substringBefore("#")
    }
    if (name == ScoutBeforeSend.LOG) {
      (attributes[ScoutBeforeSend.LOG_MESSAGE] as? String)?.let {
        attributes[ScoutBeforeSend.LOG_MESSAGE] = EMAIL.replace(it, "<email>")
      }
    }
    name != "debug_probe" // a span name of your own; false drops it
  },
)
```

| Signal | `name` | What the filter can change |
|---|---|---|
| Spans | The span name (`http.request`, `screen_view`, …) | Any attribute. Filtered once, when the span ends, with its start and end attributes together — so values added at the end, such as `http.response.status_code`, are included. |
| Logs | `"log"` (`ScoutBeforeSend.LOG`) | Any attribute, plus the message (`ScoutBeforeSend.LOG_MESSAGE`, `log.message`) and severity (`ScoutBeforeSend.LOG_SEVERITY`, `log.severity`). Those two become the log record's body and severity, not attributes. |
| Metrics | The metric name | Attributes only; the value can't be changed. |

- **Every exported item goes through the filter once.** That includes
  data forwarded from a Flutter or React Native layer and crash reports
  replayed on the next launch. It sees per-signal attributes only —
  resource attributes (`service.name`, `os.*`, `device.*`) are not in
  the payload.
- **Screens get one extra pass when they start**, for the copy kept on
  the device in case the app dies on that screen, so a `screen_view` can
  reach the filter twice. Write the filter so running it again on its
  own output changes nothing.
- **What's stored on the device.** The screen copy is saved after the
  filter runs, and so is the offline buffer when you turn it on. A crash
  report is saved as captured, at crash time, and filtered when it is
  sent on the next launch.
- **Dropping a span doesn't remove what other items carry.** Every span
  and crash report on a screen has `screen.name`; filter it on every
  item to hide a screen name. The spans recorded on a dropped
  `screen_view` still share one trace.
- **`url.full` is the only attribute with the full request URL.**
  `http.route` is the path without the query or fragment.
- **`http.response.status_code` can be an `Int` or a `String`.** It's
  an `Int` from `ScoutOkHttpInterceptor` and a `String` from
  `Scout.reportHttp(...)`. To match both, compare its text:
  `attributes[ScoutAttributes.HTTP_STATUS_CODE]?.toString() == "404"`.
- **A dropped first-party HTTP call has already sent its `traceparent`
  header**, so backend spans for it point to a parent that never
  arrives. To skip a call entirely, use `ignoreUrlPatterns` instead.
- **It runs on any thread**, so keep it fast and thread-safe. A filter
  that throws drops the item, and anything sent to Scout from inside
  the filter is dropped.
- **Crashes arrive as `native_crash`.** From scout-android 0.1.15,
  scout-android no longer sends `app_crash`: JVM and NDK crashes are
  `native_crash` spans, and [unclean exits](#unclean-exits) are a
  separate `app_unclean_exit` span. A filter that matches
  `name == "app_crash"` to scrub or drop JVM crashes must match
  `native_crash` instead. See
  [Crash span changes in 0.1.15](#crash-span-changes-in-0115).

## Native crash setup

No app-side setup is required — the JVM handler, the NDK signal handler,
and the `ApplicationExitInfo` reader all install automatically inside
`Scout.initialize`.

### JVM crashes

A `Thread.setDefaultUncaughtExceptionHandler` (chaining any previous
handler) catches uncaught exceptions on **any** thread, persists a
report synchronously before the process dies, and replays it as a
`native_crash` span on the **next launch** with `crash.type =
jvm_exception`, `crash.reason` (`<class>: <message>`),
`crash.stack_trace`, `crash.thread_name`, `crash.last_screen`,
breadcrumbs, and the `error.*` fields (`error.type`, `error.message`,
`error.stack_trace`, `error.fingerprint`). Before scout-android 0.1.15
this was an `app_crash` span.

### Native (NDK) crashes

A custom in-process signal handler (`libscout_crash`) catches SIGSEGV /
SIGABRT / SIGBUS / SIGILL / SIGFPE, writes a compact report to
`cacheDir` (signal info, registers, stack, memory map, binary images
with ELF build-ids), and emits it as a `native_crash` span on the next
launch. The span carries `crash.reason` (for example
`SIGSEGV (SEGV_MAPERR)`), the crash time, and
`crash.binary_images_json` with the build-id of every loaded library,
including ones loaded after `Scout.initialize`.

### ApplicationExitInfo fallback (API 30+)

On Android 11+, scout-android reads
`ActivityManager.getHistoricalProcessExitReasons` and emits a span for
any OS-recorded death newer than a persisted watermark — **each death
exactly once across launches**. `REASON_CRASH_NATIVE` → `native_crash`,
`REASON_CRASH` (a JVM crash the OS recorded, without a stack) →
`native_crash` with `crash.type = jvm_crash` and
`crash.source = exit_info` (`app_crash` before scout-android 0.1.15),
`REASON_ANR` → `anr` (with a tombstone thread dump, capped at 128 KB).
Benign exits (`user_requested`, `user_stopped`, `exit_self`) are
filtered out. This catches deaths the OS killed before in-process
handlers could run (OOM, hard watchdog).

An ANR caught by both the in-app watchdog and `ApplicationExitInfo` is
reported once, with `anr.source = watchdog` or `exit_info`. A JVM crash
no longer also produces an `anr` while the process tears down.

### Unclean exits

From scout-android 0.1.15, an `app_unclean_exit` span
(`crash.type = unclean_termination`) is sent on the next launch when
the previous process died while the app was in the foreground and no
crash handler reported it — for example a memory kill or another OS
kill. It carries the dead session's `session.id`,
`crash.previous_session_id`, `crash.started_at`, `crash.timestamp`
(when the app was last active), `crash.status = started`,
`crash.last_screen`, and breadcrumbs. On Android 11+ it also carries
the OS exit reason in `crash.os_reason_name` (for example `low_memory`
or `signaled`). It is not sent after a user Force Stop, an app update,
a device reboot, or a kill while the app was in the background.

An unclean exit is not counted as a crash: it does not appear in crash
lists or affect the crash-free rate. It shows on the session timeline.

### Crash span changes in 0.1.15

If you upgrade from scout-android 0.1.14 or earlier:

- Uncaught JVM crashes and OS-recorded JVM crashes are `native_crash`
  spans (`crash.type = jvm_exception` / `jvm_crash`), not `app_crash`.
- scout-android no longer sends `app_crash`. Unclean exits are a
  separate [`app_unclean_exit`](#unclean-exits) span, which is not
  counted as a crash.
- A `beforeSend` filter that matches `name == "app_crash"` to scrub or
  drop JVM crashes must match `native_crash`. Dashboards and alerts that
  count `app_crash` as crashes should do the same.

Because crashes drain on the **next** launch, to test: trigger a real
fault, relaunch the app, then check the collector.

## Manual API

Every method is `@JvmStatic` and a no-op if the SDK is not initialized.

| Method | Purpose |
|---|---|
| `setScreen(name)` | Set the current screen (switches to manual mode). |
| `setUser(id, attributes = {})` / `setUserAttributes(attributes)` / `clearUser()` | User identity. |
| `setUserSampling(value)` | Per-user sampling (`true` / `false` / `null`), applied from the next session start. |
| `setEnabled(value)` / `isEnabled` | Runtime kill switch: `false` stops all telemetry and ends the session, `true` starts a new session. |
| `setAccount(id, name = null)` / `clearAccount()` | Account / org context. |
| `setFeatureFlag(name, value)` / `clearFeatureFlags()` | Feature-flag values. |
| `setSessionAttributes(attributes)` / `clearSessionAttributes()` | Session attributes. |
| `addBreadcrumb(type, message)` / `setBreadcrumbs(list)` | Breadcrumb trail. |
| `reportError(throwable, handled = true)` | Report an error from a `Throwable` (`error` span). |
| `reportError(type, message, stackTrace)` | Report an error from string fields. |
| `logDebug / logInfo / logWarning / logError(message, attributes = {})` | Emit a log at that level. |
| `log(level, message, attributes = {})` | Emit a log at an explicit `ScoutLogLevel`. |
| `logEvent(name, attributes = {})` | Emit a named custom event. |
| `addTiming(name)` | Record a named timing marker. |
| `startVital(name)` / `endVital(name, description = null)` | Custom vital measurement. |
| `recordOperationStep(name, step, key = null, failureReason = null)` | Step in a multi-step operation. |
| `reportHttp(method, url, statusCode, startEpochNanos, endEpochNanos)` | Manually emit an `http.request` span. |
| `reportLongTask(durationMs)` | Manually emit a `long_task` span. |
| `reportTap(target, targetType, x, y)` | Manually emit a `user_interaction` span. |
| `emitGauge(name, value, unit)` | Emit a custom gauge metric. |
| `recordScreenLoad(name, durationMs)` / `recordViewSession(name, durationMs)` | Timing spans. |
| `recordSpan(name, durationMs, attributes = {})` | Emit an arbitrary named span. |

## What happens when export fails

Delivery is **at-most-once by default** (`maxRetries = 0`): a batch gets
one attempt, and a failed batch is dropped rather than risking a
duplicate delivery. A retried timeout whose first request the collector
already ingested would store the same events twice.

A batch counts as delivered only on an HTTP 2xx. Any other status, or a
transport exception, is a failure.

| Failure | What Scout does (defaults) |
|---|---|
| Any export failure, `maxRetries = 0` (default) | One attempt; batch dropped. No duplicates, ever. |
| `maxRetries = n` configured | Up to `n + 1` attempts total, retried back-to-back with no backoff. Duplicate risk on ambiguous failures. |
| Failure with `offlineBufferEnabled = true` | Batch persisted to `cacheDir` and replayed on a later launch. |
| Queue overflow (`maxQueueSize`, default 2048) | Oldest items dropped before they are ever exported. |
| Process dies mid-interval | Anything emitted since the last export is lost — there is no flush-on-background hook. Crash evidence is the exception: it is persisted synchronously at crash time and replayed on the next launch. |

Set `debugLogging = true` to print each batch's destination and HTTP
status to Logcat.

## Troubleshooting

| Symptom | Likely cause + fix |
|---|---|
| No `http.request` spans | HTTP is opt-in — add `ScoutOkHttpInterceptor` to your `OkHttpClient`. |
| `native_crash` not appearing after a crash | Crashes drain on the *next* launch. Relaunch the app, then check the collector. |
| `app_unclean_exit` not appearing after the app was killed | `app_unclean_exit` reports an [unclean exit](#unclean-exits) on the next launch, and only when the app died in the foreground. It is not sent after Force Stop, an app update, a reboot, or a background kill. |
| Android `native_crash` empty on API < 30 | `ApplicationExitInfo` requires API 30+. Older devices only get whatever the in-process NDK handler caught. |
| Crash button gives a graceful shutdown | You're calling `exit()`, which no crash reporter intercepts. Trigger a real fault (uncaught exception, or a native null-deref). |
| Compose screens not tracked | Attach `NavController.trackScoutScreens()`, or call `Scout.setScreen(...)` manually. |
| Tap labels are class names | The tapped widget has no `contentDescription` / `testTag` / text to resolve a friendlier name. Add a `contentDescription` or `Modifier.testTag(...)`. |
| Requests not getting `traceparent` | The host isn't in `firstPartyHosts`. Add it (`api.example.com`) or a wildcard (`*.example.com`). |
| No telemetry at all | Set `debugLogging = true` to print export attempts and their HTTP status to Logcat, then confirm the endpoint is reachable from the device. Remember the default `sessionSampleRate` is **1%**. |

## Performance considerations

- **Unified 30 s batching.** Spans, metrics, and logs each flush once
  per `exportIntervalSeconds` (default 30 s).
- **No metrics unless enabled.** The default configuration ships zero
  metric data points; the memory / CPU / frame gauges are opt-ins.
- **Zero disk usage by default.** Offline buffering is off; the only
  disk writes are crash evidence.
- **Sampling.** `sessionSampleRate` drops *full sessions* — never
  individual events — so session traces stay coherent.
- **Idempotent init.** A second `initialize` is a no-op.

## Security considerations

- **PII scrubbing.** Use `beforeSend` to edit attributes and log
  messages, or drop items (return `false`). See
  [Filtering — `beforeSend`](#filtering--beforesend).
- **Custom headers for auth.** Pass
  `headers = mapOf("Authorization" to "Bearer …")`.
- **What's stored on the device.** The offline buffer is off by
  default; when on, it stores items after `beforeSend`. Crash reports
  are saved on the device as captured, including `screen.name` and
  breadcrumbs, and pass through `beforeSend` when they're sent on the
  next launch.

## FAQ

### Does scout-android require the NDK in my app?

No. The native crash handler ships prebuilt for all four ABIs inside
the artifact.

### Will init block app startup?

`Scout.initialize` does its work inline but is lightweight; call it in
`Application.onCreate()`. Instrumentation runs on background threads.

### Can I add custom spans, metrics, or logs?

Yes — `recordSpan`, `emitGauge`, and `log*` are the manual entry
points. They go through the same sampling / export pipeline.

### Does it work with Java-only apps?

Yes — every method is `@JvmStatic`; call `Scout.initialize(this, config)`
from Java the same way.

## What's next

- [Configure your collector](/instrument/collector-setup/docker-compose-example/)
  to receive OTLP-HTTP on `:4318`
- Instrument [iOS](/instrument/mobile/ios) for the Swift counterpart, or
  [Kotlin Multiplatform](/instrument/mobile/kotlin-multiplatform) to
  cover both from shared code
- Ship [Flutter](/instrument/mobile/flutter) apps on the same backend

## References

- scout-kotlin-multiplatform repo:
  [github.com/base-14/scout-kotlin-multiplatform](https://github.com/base-14/scout-kotlin-multiplatform)
- Android ApplicationExitInfo:
  [developer.android.com/reference/android/app/ApplicationExitInfo](https://developer.android.com/reference/android/app/ApplicationExitInfo)
- AndroidX JankStats:
  [developer.android.com/reference/androidx/metrics/performance/JankStats](https://developer.android.com/reference/androidx/metrics/performance/JankStats)
