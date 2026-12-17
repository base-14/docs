---
title: Kotlin Multiplatform Instrumentation
sidebar_label: Kotlin Multiplatform
sidebar_position: 23
description:
  Kotlin Multiplatform OpenTelemetry RUM with the scout-kmp SDK. One
  commonMain initialize() call instruments Android and iOS with taps,
  screens, crashes, ANR, HTTP, and frame metrics.
keywords:
  [
    kotlin multiplatform opentelemetry,
    kmp rum,
    kmp crash reporting,
    compose multiplatform observability,
    kmp distributed tracing,
    kmp otlp exporter,
    scout-kmp,
  ]
---

# Kotlin Multiplatform OpenTelemetry instrumentation

`scout-kmp` is the unified Kotlin Multiplatform entry point for Scout
RUM. One `commonMain` call routes to the native `scout-android` and
`scout-ios` engines, so a KMP app gets the full native Real User
Monitoring event set on both platforms: taps, screens, crashes, ANR,
jank, startup, lifecycle, and HTTP.

```kotlin
import io.base14.scout.core.ScoutConfig
import io.base14.scout.kmp.Scout

Scout.initialize(
  ScoutConfig(
    serviceName = "my-app",
    endpoint = "https://otel.example.com",
  ),
)
```

That is the whole setup, in shared code — no Android `Context` argument
to thread through. HTTP on Android is the one exception: it needs an
OkHttp interceptor registered in `androidMain` (see
[HTTP tracking](#http-tracking-on-android)).

## What You Get

`scout-kmp` delegates to the platform SDKs, so you get the **same
capabilities** documented for each platform, driven from common code:

- **Android** — the full [scout-android](/instrument/mobile/android)
  set: Activity/Compose screens, taps, JVM + NDK crashes,
  `ApplicationExitInfo`, ANR, jank, startup, lifecycle, HTTP.
- **iOS** — the [scout-ios](/instrument/mobile/ios) set: screens, taps,
  KSCrash native crashes, app hangs, jank, startup, lifecycle, HTTP, and
  MetricKit `MXCrashDiagnostic` / `MXHangDiagnostic` diagnostics.

Every signal flows through the shared `scout-core` engine — the same
sessions, sampling, batching, and OTLP export on both platforms. Each
export additionally carries a `scout.kmp.version` resource attribute so
you can tell KMP-originated telemetry apart.

| Signal | Android | iOS |
|---|---|---|
| Screen / navigation (`screen_view`, `screen_load`, `view_session`) | ✓ | ✓ |
| Tap tracking (`user_interaction`) | ✓ | ✓ |
| App startup (`app_startup`) + FBC/INV vitals (`app_vital`) | ✓ | ✓ |
| Lifecycle (`app_lifecycle.changed`) | ✓ | ✓ |
| HTTP (`http.request`) | ✓ (add `ScoutOkHttpInterceptor`) | ✓ (automatic) |
| Crashes (`native_crash`) | ✓ (JVM + NDK + ExitInfo) | ✓ (KSCrash + MetricKit) |
| Unclean exits (`app_unclean_exit`, not counted as a crash) | ✓ | ✓ |
| ANR (`anr`) | ✓ | ✓ |
| Jank (`long_task`, `frozen_frame`) | ✓ | ✓ |
| Errors (`error`) | ✓ | ✓ |
| Memory / CPU gauges (opt-in) | ✓ | ✓ |
| Frame gauge (opt-in) | ✓ (`android.frame.build_time`) | — (jank still arrives as `long_task` / `frozen_frame` spans) |
| Logs | ✓ | ✓ |

See the [Android](/instrument/mobile/android) and
[iOS](/instrument/mobile/ios) docs for the exact span attributes and
per-platform mechanisms.

:::note Running this in production

Storing and querying these sessions at production volume is what base14 Scout
does. [Check out Scout RUM](https://base14.io/scout/rum).

:::

## Prerequisites

| Requirement | Version |
|---|---|
| Kotlin | 2.x (multiplatform) |
| Android `minSdkVersion` | ≥ 26 |
| Android `compileSdkVersion` | 35 |
| iOS deployment target | ≥ 13.0 |
| Targets | Android (via the AGP `androidLibrary` KMP plugin), `iosArm64`, `iosSimulatorArm64` |

`scout-kmp` publishes `iosArm64` and `iosSimulatorArm64` only. There is
no `iosX64` artifact, so the **Intel iOS simulator is unsupported** — on
an Intel Mac the link step fails with no matching binary.

## Installation

`scout-kmp` is published on Maven Central. Add it to your shared
module's `commonMain`:

```kotlin
// shared/build.gradle.kts
kotlin {
  sourceSets {
    commonMain.dependencies {
      implementation("io.base14:scout-kmp:0.1.16")
    }
  }
}
```

Make sure `mavenCentral()` is in your `dependencyResolutionManagement`
repositories. `scout-kmp` pins and re-exports the platform SDKs
transitively — you don't add them yourself:

| Module | Version | Reaches your build as |
|---|---|---|
| `scout-core` | 0.1.13 | Maven artifact `io.base14:scout-core` |
| `scout-android` | 0.1.14 | Maven artifact `io.base14:scout-android` |
| `scout-ios` | 0.1.14 | Kotlin/Native klib, linked into your iOS framework |

A pure-Swift app consumes `scout-ios` differently — as the `Scout` SPM
package described in the [iOS](/instrument/mobile/ios) docs. Under KMP
you never add it yourself.

## Initialization

Call `Scout.initialize(config)` once from shared code, as early as
possible in each platform's startup path (e.g. from a shared
`initialize()` you invoke in Android's `Application.onCreate()` and the
iOS app entry point).

```kotlin
import io.base14.scout.core.ScoutConfig
import io.base14.scout.kmp.Scout

fun startTelemetry() {
  Scout.initialize(
    ScoutConfig(
      serviceName = "my-app",
      serviceVersion = "1.0.0",
      endpoint = "https://otel.example.com",
      headers = mapOf("Authorization" to "Bearer …"),
    ),
  )
}
```

**No Android `Context` argument.** On Android, `scout-kmp` captures the
`Application` automatically via a `ContentProvider`
(`ScoutInitProvider`) auto-registered in the library manifest, which
runs before your app's `onCreate` — so `initialize` needs nothing
platform-specific. On iOS it delegates straight to the native engine.
Both platforms inject the `scout.kmp.version` resource attribute.

### HTTP tracking on Android

Android HTTP tracking is opt-in and is the one piece of setup that does
not live in `commonMain`. Register `ScoutOkHttpInterceptor` on the
`OkHttpClient` in your `androidMain` source set:

```kotlin
// androidMain
import io.base14.scout.android.http.ScoutOkHttpInterceptor
import okhttp3.OkHttpClient

val client = OkHttpClient.Builder()
  .addInterceptor(ScoutOkHttpInterceptor())
  .build()
```

The interceptor skips your collector endpoint and anything matching
`ignoreUrlPatterns`, and injects a W3C `traceparent` on hosts listed in
`firstPartyHosts`.

On iOS nothing is required — the engine installs a pass-through
`NSURLProtocol` that times every request automatically.

### Setting user identity & session attributes

```kotlin
Scout.setUser(id = "user-123", attributes = mapOf("plan" to "pro"))
Scout.clearUser()

Scout.setSessionAttributes(mapOf("tenant" to "acme"))
Scout.clearSessionAttributes()
```

### Per-user sampling

To decide per user whether sessions are recorded, for example from your
remote config, pass the cached value at initialization with `userSampling`
and update it on login with `Scout.setUserSampling(value)`, before `setUser`:

```kotlin
Scout.setUserSampling(remoteConfig.fetchRumEnabled(user.id))
Scout.setUser(id = user.id)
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

## Configuration

`ScoutConfig` is the single shared config object (from `scout-core`).
`serviceName` and `endpoint` are the only **required** fields.

### Identity

| Field | Type | Default | Description |
|---|---|---|---|
| `serviceName` | `String` | **(required)** | Logical app identifier (`service.name`). Must be non-blank. |
| `endpoint` | `String` | **(required)** | OTLP-HTTP collector URL. `/v1/traces`, `/v1/metrics`, `/v1/logs` are appended automatically. Must be non-blank. |
| `serviceVersion` | `String?` | `null` | Maps to `service.version`. |
| `environment` | `String?` | `null` | Deployment environment. |
| `headers` | `Map<String, String>` | `{}` | Extra HTTP headers on every OTLP export. Use for auth. |
| `resourceAttributes` | `Map<String, String>` | `{}` | Extra attributes merged into every signal's `Resource`. |

### Sessions

| Field | Type | Default | Description |
|---|---|---|---|
| `sessionSampleRate` | `Double (0-100)` | `1.0` | Percent of sessions sampled — default **1%**. Decided once per session; a sampled session sends everything (spans, metrics, logs), an unsampled one sends nothing. |
| `alwaysCaptureErrors` | `Boolean` | `true` | Error / crash / ANR-class spans bypass `sessionSampleRate` and are always exported. |
| `userSampling` | `Boolean?` | `null` | Per-user sampling decided by your app. `true` records all of this user's sessions, `false` drops their spans (logs, metrics, and errors still flow), `null` uses `sessionSampleRate`. Applies from the next session start and is persisted. See [Per-user Sampling](./user-sampling.md). |
| `enabled` | `Boolean` | `true` | Whether RUM is on for this launch. `false` sends nothing and creates no session until `Scout.setEnabled(true)`. Not persisted. See [Turning RUM Off at Runtime](./runtime-enable.md). |
| `sessionTimeoutMinutes` | `Int` | `30` | Inactivity timeout before a new session. |
| `maxSessionDurationMinutes` | `Int` | `60` | Hard cap on session lifetime. |

### Network

| Field | Type | Default | Description |
|---|---|---|---|
| `firstPartyHosts` | `List<String>` | `[]` | Hosts that receive a W3C `traceparent`. Exact match or `*.host` wildcards. |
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
| `maxQueueSize` | `Int` | `2048` | Max items buffered awaiting export; overflow dropped. |
| `maxRetries` | `Int` | `0` | Delivery attempts after a failed export. Default **0 = at-most-once**. |
| `metricExportIntervalSeconds` | `Int?` | `null` | Metrics-only override of `exportIntervalSeconds`. |
| `vitalsCollectionIntervalSeconds` | `Int` | `60` | How often memory / CPU / frame gauges are polled (when enabled). |

### Per-metric switches

The SDK ships **no metrics by default** — each gauge is opt-in.

| Field | Default | Description |
|---|---|---|
| `enableMetrics` | `true` | Master switch for the metrics pipeline. Individual gauges still need their own switch below. |
| `enableMemoryMetrics` | `false` | Memory gauge. |
| `enableCpuMetrics` | `false` | CPU gauge. |
| `enableFrameMetrics` | `false` | Frame gauge. Android only — iOS emits no frame gauge. |

### Auto-instrumentation toggles

Every auto-instrumentation can be turned off independently. Span and log
instrumentation defaults to **on**; metric collection defaults to
**off** (see [Per-metric switches](#per-metric-switches)).

| Toggle | Default | What you lose when `false` |
|---|---|---|
| `enableScreenTracking` | `true` | `screen_view` / `screen_load` / `view_session` spans. |
| `enableTapTracking` | `true` | All `user_interaction` spans. |
| `enableHttpTracking` | `true` | `http.request` spans on both platforms. |
| `enableErrorTracking` | `true` | `error` spans — including manual `Scout.reportError(...)` calls, which become no-ops. |
| `enableCrashTracking` | `true` | Android JVM + NDK crashes and iOS KSCrash capture. |
| `enableAnrTracking` | `true` | `anr` spans on both platforms. |
| `enableJankTracking` | `true` | `long_task` / `frozen_frame` spans. |
| `enableLifecycleTracking` | `true` | `app_lifecycle.changed` spans and the session foreground/background transitions they drive. |
| `enableStartupTracking` | `true` | `app_startup` spans and the FBC vital. |
| `enableLogging` | `true` | `Scout.log*()` calls become no-ops. |

### Offline buffer

Disabled by default (strict at-most-once). `offlineBufferEnabled`
(`false`) is the master toggle. When the buffer is on,
`maxOfflineStorageMb` (`5`) caps the on-disk buffer — once the cap is
exceeded the oldest persisted batches are pruned first (FIFO) — and the
persisted queue is additionally bounded by `maxQueueSize` and
`maxExportBatchSize`.

### Diagnostics

| Field | Type | Default | Description |
|---|---|---|---|
| `debugLogging` | `Boolean` | `false` | Print SDK-internal export logging to the platform console. Use it to confirm batches are leaving the device; leave it off in release builds. |

### Filtering — `beforeSend`

Your app's last look at every span, log and metric before it leaves
the device, on both platforms. Edit `attributes` in place to change what
is sent, or return `false` to drop the item. The SDK adds no rules of
its own.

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
  `http.route` is the path without the query or fragment. On iOS the
  URL is also kept in the breadcrumb trail that crash reports carry.
  `ScoutAttributes.BREADCRUMBS` is a JSON string, an array of
  `{"type", "message", "time"}` objects such as
  `{"type":"http","message":"GET https://api.example.com/pay?token=…"}`.
  To strip queries and fragments from the URLs in it:

  ```kotlin
  private val URL_QUERY = Regex("""(https?://[^?#"\s]*)[?#][^"\s]*""")

  // inside beforeSend
  (attributes[ScoutAttributes.BREADCRUMBS] as? String)?.let {
    attributes[ScoutAttributes.BREADCRUMBS] = URL_QUERY.replace(it, "$1")
  }
  ```

- **A dropped first-party HTTP call has already sent its `traceparent`
  header**, so backend spans for it point to a parent that never
  arrives. To skip a call entirely, use `ignoreUrlPatterns` instead.
- **It runs on any thread**, so keep it fast and thread-safe. A filter
  that throws drops the item, and anything sent to Scout from inside
  the filter is dropped.
- **Crashes arrive as `native_crash`.** From scout-kmp 0.1.17, Android
  JVM crashes are `native_crash` spans instead of `app_crash`, so a
  filter that matches `name == "app_crash"` to scrub or drop them must
  match `native_crash`. iOS still sends an `app_crash` sibling next to
  each `native_crash`, so iOS filters keep working. Unclean exits on
  both platforms are a separate `app_unclean_exit` span. See
  [Crash span changes in 0.1.17](#crash-span-changes-in-0117).
- **Value types differ by platform.** `http.response.status_code` is an
  `Int` from Android's automatic HTTP tracking, and a `String` on iOS and
  from Android's `Scout.reportHttp(...)`. In shared code, compare its
  text: `attributes[ScoutAttributes.HTTP_STATUS_CODE]?.toString() == "404"`.

## Native crash setup

Crash capture is on by default (`enableCrashTracking`) and needs no
app-side setup on either platform:

- **Android** — JVM `native_crash` (uncaught handler, replayed next
  launch), NDK `native_crash` (signal handler), and `ApplicationExitInfo`
  fallback (API 30+).
- **iOS** — KSCrash emits a `native_crash` plus an `app_crash` sibling
  (de-duplicated in RUM), drained on the next launch. MetricKit copies
  of crashes KSCrash already reported are dropped.
- **Both** — an `app_unclean_exit` span
  (`crash.type = unclean_termination`) is sent on the next launch when
  the previous process died in the foreground and no crash handler
  reported it, such as a memory or OS kill. It is not counted as a
  crash and shows on the session timeline. It is not sent after an app
  update, a reboot, or a kill while the app was in the background
  (on Android also a Force Stop, on iOS a swipe from the app
  switcher).

On both platforms crashes are persisted at crash time and **exported on
the next launch** — to test, trigger a real fault, relaunch, then check
the collector. See the platform docs for the full attribute set.

### Crash span changes in 0.1.17

If you upgrade from scout-kmp 0.1.16 or earlier (scout-android and
scout-ios 0.1.15 underneath):

- Android JVM crashes are `native_crash` spans (they were
  `app_crash`). A `beforeSend` filter that matches `name == "app_crash"`
  to scrub or drop them must match `native_crash`; dashboards and
  alerts that count Android `app_crash` should do the same.
- iOS is unchanged: a crash is still a `native_crash` plus an
  `app_crash` sibling, so iOS filters keep working.
- Unclean exits are a new, separate `app_unclean_exit` span on both
  platforms, which is not counted as a crash.
- An ANR or hang caught by two detectors is counted once (`anr.source`).

See the [Android](/instrument/mobile/android#crash-span-changes-in-0115)
and [iOS](/instrument/mobile/ios#crash-span-changes-in-0115) pages for
the attribute details.

## Manual API

The common `Scout` object exposes the same manual API on every platform
(a no-op before `initialize`):

| Method | Purpose |
|---|---|
| `setScreen(name)` | Set the current screen / view name. |
| `setUser(id)` / `setUser(id, attributes)` / `setUserAttributes(attributes)` / `clearUser()` | User identity. |
| `setUserSampling(value)` | Per-user sampling (`true` / `false` / `null`), applied from the next session start. |
| `setEnabled(value)` / `isEnabled` | Runtime kill switch: `false` stops all telemetry and ends the session, `true` starts a new session. |
| `setSessionAttributes(attributes)` / `clearSessionAttributes()` | Session attributes. |
| `setAccount(id, name)` / `clearAccount()` | Account / org context. |
| `setFeatureFlag(name, value)` / `clearFeatureFlags()` | Feature-flag values. |
| `reportError(throwable)` | Report a handled exception (`error` span). |
| `reportError(type, message, stackTrace)` | Report an error from string fields. |
| `logInfo / logWarning / logError / logDebug(message)` (+ `logInfo(message, attributes)`) | Emit a log. |
| `logEvent(name)` / `logEvent(name, attributes)` | Emit a named custom event. |
| `addTiming(name)` | Record a named timing marker. |
| `startVital(name)` / `endVital(name, description)` | Custom vital measurement. |
| `recordOperationStep(name, step, key, failureReason)` | Step in a multi-step operation. |
| `reportHttp(method, url, statusCode, startEpochNanos, endEpochNanos)` | Manually emit an `http.request` span. |
| `reportLongTask(durationMs)` | Manually emit a `long_task` span. |
| `reportTap(target, targetType, x, y)` | Manually emit a `user_interaction` span. |
| `emitGauge(name, value, unit)` | Emit a custom gauge metric. |
| `recordScreenLoad(name, durationMs)` / `recordViewSession(name, durationMs)` | Timing spans. |
| `recordSpan(name, durationMs, attributes)` | Emit an arbitrary named span. |
| `addBreadcrumb(type, message)` | Add a breadcrumb. |

## What happens when export fails

Both platforms share `scout-core`'s exporter, so the behaviour is
identical on Android and iOS. Delivery is **at-most-once by default**
(`maxRetries = 0`): a batch gets one attempt, and a failed batch is
dropped rather than risking a duplicate delivery.

A batch counts as delivered only on an HTTP 2xx. Any other status, or a
transport exception, is a failure.

| Failure | What Scout does (defaults) |
|---|---|
| Any export failure, `maxRetries = 0` (default) | One attempt; batch dropped. No duplicates, ever. |
| `maxRetries = n` configured | Up to `n + 1` attempts total, retried back-to-back with no backoff. Duplicate risk on ambiguous failures. |
| Failure with `offlineBufferEnabled = true` | Batch persisted to disk and replayed on a later launch. |
| Queue overflow (`maxQueueSize`, default 2048) | Oldest items dropped before they are ever exported. |
| Process dies mid-interval | Anything emitted since the last export is lost — there is no flush-on-background hook. Crash evidence is the exception: it is persisted at crash time and replayed on the next launch. |

Set `debugLogging = true` to print each batch's destination and HTTP
status to the platform console.

## Troubleshooting

| Symptom | Likely cause + fix |
|---|---|
| No telemetry on Android | Confirm `initialize` runs early (the `ScoutInitProvider` captures the `Application` before `onCreate`, but `initialize` itself must still be called). |
| No `http.request` spans on Android | Android HTTP is opt-in — add `ScoutOkHttpInterceptor` to your `OkHttpClient`. iOS HTTP is automatic. |
| Crashes not appearing | They drain on the *next* launch on both platforms. Relaunch, then check the collector. |
| Telemetry hard to distinguish from native SDK data | KMP exports carry a `scout.kmp.version` resource attribute — filter on it. |
| No telemetry at all | Set `debugLogging = true` to print export attempts and their HTTP status, then confirm the endpoint is reachable from the device. Remember the default `sessionSampleRate` is **1%**. |

## Performance considerations

- **Unified 30 s batching.** Spans, metrics, and logs each flush once
  per `exportIntervalSeconds` (default 30 s), on both platforms.
- **No metrics unless enabled.** The default configuration ships zero
  metric data points; the memory, CPU, and frame gauges are opt-ins.
- **Zero disk usage by default.** Offline buffering is off; the only
  disk writes are crash evidence.
- **Sampling.** `sessionSampleRate` drops *full sessions* — never
  individual events — so session traces stay coherent.
- **Idempotent init.** `Scout.initialize` is a no-op once the SDK is
  running, on both platforms.

## Security considerations

- **PII scrubbing.** Use `beforeSend` to edit attributes and log
  messages, or drop items (return `false`). It runs in shared code, so
  one filter covers both platforms. See
  [Filtering — `beforeSend`](#filtering--beforesend).
- **Custom headers for auth.** Pass
  `headers = mapOf("Authorization" to "Bearer …")`.
- **What's stored on the device.** The offline buffer is off by
  default; when on, it stores items after `beforeSend`. Crash reports
  are saved on the device as captured, including `screen.name` and
  breadcrumbs, and pass through `beforeSend` when they're sent on the
  next launch.
- **TLS.** Use an `https://` endpoint.

## FAQ

### Do I need to add `scout-android` and `scout-ios` separately?

No. `scout-kmp` depends on them with `api(...)`, so both come in
transitively at the versions listed under
[Installation](#installation).

### Does the iOS side go through `ScoutKit`?

No. `scout-kmp` calls the Kotlin engine (`ScoutEngine`) directly rather
than the Swift `Scout.start(...)` entry point. KSCrash still installs,
ANR detection still runs — from the Kotlin watchdog, gated by
`enableAnrTracking`, instead of the Swift `AppHangWatchdog` — and the
engine subscribes to MetricKit, so Apple's asynchronous
`MXCrashDiagnostic` / `MXHangDiagnostic` payloads are collected. The full
[iOS](/instrument/mobile/ios) capability table applies.

### How do I track screens in a Compose Multiplatform app?

Call `Scout.setScreen("Checkout")` from shared code at each navigation
point. The automatic trackers key off platform view containers
(Activities on Android, `UIViewController` on iOS), and a Compose
Multiplatform app presents one host container per platform — so
automatic screen names collapse to that single host.

### Can I still use the platform-specific APIs?

Yes. The common `Scout` object exposes the cross-platform surface; from
`androidMain` you can call `io.base14.scout.android.Scout` directly for
Android-only helpers such as `NavController.trackScoutScreens()` and
`setBreadcrumbs(...)`, which have no common equivalent.

### How do I tell KMP telemetry apart from native SDK telemetry?

Every export carries a `scout.kmp.version` resource attribute. Filter on
it.

## What's next

- [Configure your collector](/instrument/collector-setup/docker-compose-example/)
  to receive OTLP-HTTP on `:4318`
- Read the [Android](/instrument/mobile/android) and
  [iOS](/instrument/mobile/ios) docs for per-platform attribute detail
- Ship [Flutter](/instrument/mobile/flutter) apps on the same backend

## References

- scout-kotlin-multiplatform repo:
  [github.com/base-14/scout-kotlin-multiplatform](https://github.com/base-14/scout-kotlin-multiplatform)
