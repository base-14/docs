---
title: iOS RUM with scout-ios (Swift)
sidebar_label: iOS
sidebar_position: 22
description:
  iOS OpenTelemetry RUM for native Swift/SwiftUI apps with the Scout
  SDK. Captures taps, screens, KSCrash native crashes, app hangs, HTTP,
  and frame metrics as traces.
keywords:
  [
    ios opentelemetry,
    ios rum,
    ios crash reporting,
    kscrash,
    metrickit,
    ios app hang detection,
    swiftui observability,
    ios distributed tracing,
    ios otlp exporter,
    scout-ios,
  ]
---

# iOS OpenTelemetry instrumentation

Scout for iOS is a native Swift SDK that ships **zero-config
OpenTelemetry RUM**. One `Scout.start(...)` call auto-captures the full
Real User Monitoring event set — taps, screens, native crashes, app
hangs, jank, startup, lifecycle, HTTP — and exports it as OTLP traces,
metrics, and logs to a Scout collector.

```swift
import ScoutKit

Scout.start(
  serviceName: "my-app",
  endpoint: "https://otel.example.com"
)
```

That's the only code you write. The SDK is a thin Swift layer
(`ScoutKit`) over a Kotlin/Native engine (`ScoutNative`) that does all
the instrumentation — you import `ScoutKit` and call the `Scout` type it
declares.

## What You Get

| Capability | Signal | Mechanism |
|---|---|---|
| App startup | `app_startup` span + `app_vital` (`vital.name = fbc`) on first screen | Process-start nanos → first init |
| Lifecycle | `app_lifecycle.changed` | `UIApplicationDidBecomeActive` / `DidEnterBackground` notifications; drives session foreground/background |
| Screen views | `screen_view` span | `UIViewController.viewDidAppear` IMP swizzle; class name (last path component); container controllers (Nav / Tab / Split / Page) skipped |
| Screen load | `screen_load` span | `viewDidLoad` → `viewDidAppear` timing via `CACurrentMediaTime` |
| View session | `view_session` span | Time-on-screen, emitted on screen change |
| Navigation vital | `app_vital` (`vital.name = inv`) | Tap → next-screen latency within 5 s |
| Tap tracking | `user_interaction` span (`ui.type = tap`, target, x/y) | Non-consuming `UITapGestureRecognizer` on every key window; label resolved via hit-test accessibility label / identifier / button title / `UILabel`, then the deepest accessibility element, then a cleaned class name |
| HTTP requests | `http.request` span with method, URL, status, duration | Global pass-through `NSURLProtocol`; times every request; skips the collector host to avoid loops; covers `URLSession` + Ktor/Darwin |
| Distributed tracing | W3C `traceparent` header injected into requests to `firstPartyHosts` | The http span's trace/span id is propagated so backend spans join the same trace. First-party only — third-party hosts get no header |
| Long task (UI hang) | `long_task` span | `CADisplayLink` on the main runloop; frame interval ≥ 100 ms |
| Frozen frame | `frozen_frame` span | Same `CADisplayLink`; frame interval ≥ 700 ms |
| App hang / ANR | `anr` span with a mach main-thread backtrace, `anr.binary_images_json` (symbolicated with your dSYMs) + breadcrumbs | `AppHangWatchdog` — a background-queue heartbeat to the main queue; fires once at threshold cross (default 5 s). MetricKit `MXHangDiagnostic` also → `anr`. One hang is counted once (`anr.source = watchdog \| metric_kit`) |
| Native crashes | `native_crash` span with `crash.reason`, registers, mach exception, symbolicated callstack tree, binary images, breadcrumbs, and (from scout-ios 0.1.15) the `error.*` fields, plus an `app_crash` sibling span kept for compatibility (RUM de-duplicates the pair, so the crash is counted once) | KSCrash 2.x (all monitors: mach exception, signal, C++ exception, NSException, main-thread deadlock, user-reported). Drained on the next launch. MetricKit `MXCrashDiagnostic` also → `native_crash` (`crash.type = metrickit_crash`) |
| Unclean exits | `app_unclean_exit` span (`crash.type = unclean_termination`; not counted as a crash, shown on the session timeline) with the dead session's `session.id`, `crash.previous_session_id`, `crash.started_at`, `crash.timestamp` (last active), `crash.status = started`, `crash.last_screen`, breadcrumbs | Checked on the next launch: sent when the previous process died in the foreground and no crash handler reported it, such as a memory or OS kill. Not sent after a reboot, an app or OS update, a kill while backgrounded, or a swipe from the app switcher. From scout-ios 0.1.15 |
| Errors (handled) | `error` span | `Scout.reportError(...)` |
| Memory (opt-in) | `process.memory.usage` gauge (`By`) | mach `task_info(TASK_VM_INFO)` `phys_footprint` — the value iOS jetsam charges against the per-app limit and that Xcode's memory gauge shows. Polled every `vitalsCollectionIntervalSeconds`. Off by default (`enableMemoryMetrics`) |
| CPU (opt-in) | `process.cpu.usage` gauge | mach `thread_info` non-idle CPU sum. Off by default (`enableCpuMetrics`) |
| Logs | OTLP logs | `Scout.log*()` |
| Anonymous user id | `user.anonymous_id` on every span | UUID minted on first launch, persisted |

:::note Running this in production

Storing and querying these sessions at production volume is what base14 Scout
does. [Check out Scout RUM](https://base14.io/scout/rum).

:::

## Prerequisites

| Requirement | Version |
|---|---|
| iOS deployment target | ≥ 13.0 |
| Xcode | ≥ 15 (Swift tools 5.9) |
| Swift Package Manager | Bundled with Xcode |

## Installation

The iOS SDK is distributed via **Swift Package Manager** from the
`scout-kotlin-multiplatform` repository. It exposes two products:
`Scout` (the Swift `ScoutKit` layer — your public API) and `ScoutNative`
(the Kotlin/Native engine, delivered as a hosted `xcframework`). Adding
`Scout` pulls in `ScoutNative` transitively.

Release tags are `ios-<version>` — **not** semver — so pin by
**revision**, not a version range:

```swift
// Package.swift
dependencies: [
  .package(
    url: "https://github.com/base-14/scout-kotlin-multiplatform",
    revision: "ios-0.1.14"
  )
],
targets: [
  .target(
    name: "MyApp",
    dependencies: [
      .product(name: "Scout", package: "scout-kotlin-multiplatform")
    ]
  )
]
```

In Xcode: **File → Add Package Dependencies…**, enter
`https://github.com/base-14/scout-kotlin-multiplatform`, set the
dependency rule to **Commit / Branch** = `ios-0.1.14`, and add the
**Scout** library product.

:::note

The product you depend on is `Scout`, but the module you import is
`ScoutKit`:

```swift
import ScoutKit   // not `import Scout`
```

`Scout` is the name of the Kotlin/Native engine framework inside
`ScoutNative`. `import Scout` compiles, but it gives you the engine
types (`ScoutEngine`, `ScoutConfig`) rather than the `Scout` entry point
with `start(...)`, so the call in your app won't resolve.

:::

## Initialization

Call `Scout.start(...)` once, as early as possible — in
`application(_:didFinishLaunchingWithOptions:)` — so the crash handler
is armed and cold-start timing is anchored:

```swift
import ScoutKit
import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions:
      [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    Scout.start(
      serviceName: "my-app",
      endpoint: "https://otel.example.com",
      headers: ["Authorization": "Bearer …"]
    )
    return true
  }
}
```

`start` is **idempotent** — a second call is a no-op for both the engine
and the hang watchdog.

### Screen tracking in SwiftUI

Screen tracking swizzles `UIViewController.viewDidAppear`, so a UIKit
app gets screen names for free. A SwiftUI app is hosted inside a single
`UIHostingController`, so the automatic name collapses to that one host.
Set the name yourself at each navigation point:

```swift
Scout.setScreen("Checkout")
```

The same applies to tap labels: give tappable views an
`.accessibilityLabel(...)` or `.accessibilityIdentifier(...)` so
`user_interaction` spans carry something friendlier than a class name.

### Setting user identity

```swift
Scout.setUser(id: "user-123", attributes: [
  "email": "jane@example.com",
  "plan": "pro",
])

// On logout:
Scout.clearUser()
```

### Per-user sampling

To decide per user whether sessions are recorded, for example from your
remote config, pass the cached value at initialization with `userSampling`
and update it on login with `Scout.setUserSampling(_:)`, before `setUser`:

```swift
Scout.setUserSampling(remoteConfig.fetchRumEnabled(userId: user.id))
Scout.setUser(id: user.id)
```

`true` records all of the user's sessions, `false` drops their spans (logs,
metrics, and errors still flow), and `nil` falls back to `sessionSampleRate`.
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

```swift
Scout.setSessionAttributes(["tenant": "acme", "ab_bucket": "B"])
Scout.clearSessionAttributes()
```

They attach to every subsequent span, metric, and log for the rest of
the session.

## Configuration

`Scout.start(...)` takes its configuration as named parameters. Only
`serviceName` and `endpoint` are required.

### Identity

| Parameter | Type | Default | Description |
|---|---|---|---|
| `serviceName` | `String` | **(required)** | Logical app identifier. Used as `service.name`. Must be non-blank. |
| `endpoint` | `String` | **(required)** | OTLP-HTTP collector URL. `/v1/traces`, `/v1/metrics`, `/v1/logs` are appended automatically. Must be non-blank. |
| `serviceVersion` | `String?` | `nil` | Maps to `service.version`. |
| `environment` | `String?` | `nil` | Deployment environment (e.g. `production`). |
| `headers` | `[String: String]` | `[:]` | Extra HTTP headers on every OTLP export. Use for auth. |
| `resourceAttributes` | `[String: String]` | `[:]` | Extra attributes merged into every signal's `Resource`. |

### Sessions

| Parameter | Type | Default | Description |
|---|---|---|---|
| `sessionSampleRate` | `Double (0-100)` | `1.0` | Percent of sessions sampled — default **1%**. Decided once per session; a sampled session sends everything (spans, metrics, logs), an unsampled one sends nothing. |
| `alwaysCaptureErrors` | `Bool` | `true` | Error / crash / ANR-class spans bypass `sessionSampleRate` and are always exported. |
| `userSampling` | `Bool?` | `nil` | Per-user sampling decided by your app. `true` records all of this user's sessions, `false` drops their spans (logs, metrics, and errors still flow), `nil` uses `sessionSampleRate`. Applies from the next session start and is persisted. The last parameter of `start(...)`. See [Per-user Sampling](./user-sampling.md). |
| `enabled` | `Bool` | `true` | Whether RUM is on for this launch. `false` sends nothing and creates no session until `Scout.setEnabled(true)`. Not persisted. See [Turning RUM Off at Runtime](./runtime-enable.md). |
| `sessionTimeoutMinutes` | `Int` | `30` | Inactivity timeout before a new `session.id` is minted. |
| `maxSessionDurationMinutes` | `Int` | `60` | Hard cap on session lifetime. |

### Network

| Parameter | Type | Default | Description |
|---|---|---|---|
| `firstPartyHosts` | `[String]` | `[]` | Hosts that receive a W3C `traceparent` header for distributed tracing. Exact match or `*.host` wildcards. Empty = no propagation. |
| `ignoreUrlPatterns` | `[String]` | `[]` | URL substrings excluded from HTTP tracking. |

### Thresholds

| Parameter | Type | Default | Description |
|---|---|---|---|
| `anrThresholdMs` | `Double` | `5000` | Main-thread hang duration that fires an `anr` span (drives `AppHangWatchdog`). |
| `longTaskThresholdMs` | `Int` | `100` | Frame interval that qualifies as a `long_task`. |
| `frozenFrameThresholdMs` | `Int` | `700` | Frame interval that qualifies as a `frozen_frame`. |

### Batching & export (applies to spans, metrics, AND logs)

| Parameter | Type | Default | Description |
|---|---|---|---|
| `exportIntervalSeconds` | `Int` | `30` | One export cadence for spans, metrics, and logs (coerced ≥ 1). |
| `maxExportBatchSize` | `Int` | `512` | Max items per export batch, per signal. |
| `maxQueueSize` | `Int` | `2048` | Max items buffered awaiting export; overflow is dropped. |
| `maxRetries` | `Int` | `0` | Delivery attempts after a failed export. Default **0 = at-most-once**. |
| `metricExportIntervalSeconds` | `Int` | `-1` | Metrics-only override of `exportIntervalSeconds`. Any value ≤ 0 means "inherit". |
| `vitalsCollectionIntervalSeconds` | `Int` | `60` | How often memory / CPU gauges are polled (when enabled). |

### Per-metric switches

The SDK ships **no metrics by default** — each gauge is opt-in.

| Parameter | Default | Description |
|---|---|---|
| `enableMetrics` | `true` | Master switch for the metrics pipeline. Individual gauges still need their own switch below. |
| `enableMemoryMetrics` | `false` | `process.memory.usage` gauge. |
| `enableCpuMetrics` | `false` | `process.cpu.usage` gauge. |
| `enableFrameMetrics` | `false` | Accepted for parity with Android, but iOS emits no frame gauge. Frame timing arrives as `long_task` / `frozen_frame` spans instead, governed by `enableJankTracking`. |

### Auto-instrumentation toggles

Every auto-instrumentation can be turned off independently. Span and log
instrumentation defaults to **on**; metric collection defaults to **off**
(see [Per-metric switches](#per-metric-switches)).

| Toggle | Default | What you lose when `false` |
|---|---|---|
| `enableScreenTracking` | `true` | `screen_view` / `screen_load` / `view_session` spans. |
| `enableTapTracking` | `true` | All `user_interaction` spans. |
| `enableHttpTracking` | `true` | `http.request` spans from the pass-through `NSURLProtocol`. |
| `enableErrorTracking` | `true` | `error` spans — including manual `Scout.reportError(...)` calls, which become no-ops. |
| `enableCrashReporting` | `true` | KSCrash native crash capture, the MetricKit subscriber, and the unclean-exit `app_unclean_exit`. |
| `enableAnrTracking` | `true` | `anr` spans from `AppHangWatchdog`. |
| `enableJankTracking` | `true` | `long_task` / `frozen_frame` spans. |
| `enableLifecycleTracking` | `true` | `app_lifecycle.changed` spans. |
| `enableStartupTracking` | `true` | `app_startup` spans and the FBC vital. |
| `enableLogging` | `true` | `Scout.log*()` calls become no-ops. |

Crash reporting and hang detection are separate switches. Setting
`enableCrashReporting = false` leaves `AppHangWatchdog` running, and
setting `enableAnrTracking = false` leaves KSCrash installed.

### Offline buffer

Offline buffering is **fully disabled by default** — nothing is written
to disk, and a batch that fails to export is dropped (strict
at-most-once delivery).

| Parameter | Type | Default | Description |
|---|---|---|---|
| `offlineBufferEnabled` | `Bool` | `false` | Master toggle. Persist failed batches and replay them on the next launch. |
| `maxOfflineStorageMb` | `Int` | `5` | Cap on the on-disk offline buffer. Once it is exceeded, the oldest persisted batches are pruned first (FIFO). Only active when `offlineBufferEnabled` is on. |

When `offlineBufferEnabled` is on, the persisted queue is also bounded by
`maxQueueSize` and `maxExportBatchSize` — the same limits the in-memory
path uses.

### Diagnostics

| Parameter | Type | Default | Description |
|---|---|---|---|
| `debugLogging` | `Bool` | `false` | Print SDK-internal export logging to the console. Use it to confirm batches are leaving the device; leave it off in release builds. |

### Filtering — `beforeSend`

Your app's last look at every span, log and metric before it leaves
the device. Edit `attributes` in place to change what is sent, or
return `false` to drop the item. The SDK adds no rules of its own.

```swift
import Foundation
import ScoutKit

// Compiled once, not per item.
private let email = try! NSRegularExpression(pattern: #"\S+@\S+"#)

Scout.start(
  serviceName: "my-app",
  endpoint: "https://otel.example.com",
  beforeSend: { name, attributes in
    attributes["user.email"] = nil
    if let url = attributes[Scout.Attributes.urlFull] as? String {
      attributes[Scout.Attributes.urlFull] =
        String(url.prefix { $0 != "?" && $0 != "#" })
    }
    if name == Scout.BeforeSend.log,
       let message = attributes[Scout.BeforeSend.logMessage] as? String {
      attributes[Scout.BeforeSend.logMessage] = email.stringByReplacingMatches(
        in: message, range: NSRange(message.startIndex..., in: message),
        withTemplate: "<email>")
    }
    return name != "debug_probe" // a span name of your own; false drops it
  }
)
```

`Scout.startBridge(...)` (React Native and Flutter hosts) takes the same
`beforeSend:`.

| Signal | `name` | What the filter can change |
|---|---|---|
| Spans | The span name (`http.request`, `screen_view`, …) | Any attribute. Filtered once, when the span ends, with its start and end attributes together — so values added at the end, such as `http.response.status_code`, are included. |
| Logs | `"log"` (`Scout.BeforeSend.log`) | Any attribute, plus the message (`Scout.BeforeSend.logMessage`) and severity (`Scout.BeforeSend.logSeverity`). Those two become the log record's body and severity, not attributes. |
| Metrics | The metric name | Attributes only; the value can't be changed. |

- **Key constants.** `Scout.Attributes`, `Scout.Spans` and
  `Scout.BeforeSend` hold the SDK's attribute keys, span names and log
  keys (for example `Scout.Attributes.urlFull` for `url.full` and
  `Scout.Spans.httpRequest` for `http.request`). Keys
  your app adds itself, such as `user.email`, are plain strings.
- **Value types.** Strings, booleans and numbers you set keep their
  type (integer types as integers, `Float` and `Double` as doubles).
  Anything else, such as an array, is sent as its description.
  `http.response.status_code` is a string on iOS, so compare it with
  `"404"`, not `404`.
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
  `http.route` is the path without the query or fragment. The URL is
  also kept in the breadcrumb trail that crash reports carry.
  `Scout.Attributes.breadcrumbs` is a JSON string, an array of
  `{"type", "message", "time"}` objects such as
  `{"type":"http","message":"GET https://api.example.com/pay?token=…"}`.
  To strip queries and fragments from the URLs in it:

  ```swift
  private let urlQuery = try! NSRegularExpression(
    pattern: #"(https?://[^?#"\s]*)[?#][^"\s]*"#)

  // inside beforeSend
  if let crumbs = attributes[Scout.Attributes.breadcrumbs] as? String {
    attributes[Scout.Attributes.breadcrumbs] = urlQuery.stringByReplacingMatches(
      in: crumbs, range: NSRange(crumbs.startIndex..., in: crumbs),
      withTemplate: "$1")
  }
  ```

- **A dropped first-party HTTP call has already sent its `traceparent`
  header**, so backend spans for it point to a parent that never
  arrives. To skip a call entirely, use `ignoreUrlPatterns` instead.
- **It runs on any thread**, so the closure is `@Sendable`; keep it fast
  and thread-safe. Anything sent to Scout from inside it (for example a
  log through a helper) is dropped.
- **Crash spans.** A KSCrash crash is a `native_crash` span plus an
  `app_crash` sibling, as in earlier versions, so existing filters that
  match either name keep working. To scrub crash details, match
  `native_crash`, which carries the full report. From scout-ios 0.1.15,
  [unclean exits](#unclean-exits) are a separate `app_unclean_exit`
  span. See [Crash span changes in 0.1.15](#crash-span-changes-in-0115).

## Native crash setup

No app-side setup is required — KSCrash and the MetricKit subscriber
install automatically when `enableCrashReporting` is on (the default).

### KSCrash

On `start`, the engine installs **KSCrash 2.x** with all monitors:
mach exceptions, POSIX signals, C++ exceptions, NSException, and
main-thread deadlock. KSCrash writes reports out-of-process at crash
time. On the **next launch**, Scout drains any persisted reports and
emits a `native_crash` span (full crash detail) and an `app_crash`
sibling span (`error.handled = false`, `error.source.type = ios`), kept
for compatibility; RUM de-duplicates the pair, so the crash is counted
once. From scout-ios 0.1.15 the `native_crash` span also carries the
`error.*` fields. Captured attributes include:

- `crash.reason`, `crash.type`, `crash.signal`
- `crash.registers_json` — full CPU register dump
- `crash.mach_exception` / `crash.mach_code` / `crash.mach_subcode`
- `crash.callstack_tree_json` — symbolicated stack tree of every thread
- `crash.binary_images_json` — loaded image list for offline
  symbolication
- The prior session's breadcrumb trail + last screen

### MetricKit

An `MXMetricManagerSubscriber` (iOS 14+) collects asynchronous
`MXCrashDiagnostic` (→ `native_crash`) and `MXHangDiagnostic`
(→ `anr`) payloads Apple delivers the morning after — useful for
kernel-killed crashes KSCrash couldn't intercept.

From scout-ios 0.1.15, MetricKit crashes:

- Name watchdog causes in `crash.reason` (for example
  `Watchdog: scene-create timeout`), and carry
  `crash.termination_reason` and `crash.terminated_externally`.
- Are dropped when KSCrash already reported the same crash, so a
  crash isn't reported twice.
- Are attributed to the session that crashed when MetricKit's payload
  window is narrow enough to place it; `crash.session_source` is
  `crash_time` when the session was matched by crash time, or
  `delivery` when the crash is attributed to the session that received
  the payload.

### App hangs

`AppHangWatchdog` is a Swift-side heartbeat that detects a hung main
thread and emits an `anr` span with a mach frame-pointer backtrace once
the hang crosses `anrThresholdMs` (default 5 s). It is gated by
`enableAnrTracking`, not `enableCrashReporting` — the two run
independently.

From scout-ios 0.1.15, a hang caught by both the watchdog and
MetricKit is reported once (`anr.source = watchdog` or `metric_kit`),
and hang stacks carry `anr.binary_images_json`, so they symbolicate
with your dSYMs in the RUM ANR view.

### Unclean exits

From scout-ios 0.1.15, an `app_unclean_exit` span
(`crash.type = unclean_termination`) is sent on the next launch when
the previous process died while the app was in the foreground and no
crash handler reported it — for example a memory kill or another OS
kill. It carries the dead session's `session.id`,
`crash.previous_session_id`, `crash.started_at`, `crash.timestamp`
(when the app was last active), `crash.status = started`,
`crash.last_screen`, and breadcrumbs. It is not sent after a device
reboot, an app or OS update, a kill while the app was in the
background, or a swipe from the app switcher.

An unclean exit is not counted as a crash: it does not appear in crash
lists or affect the crash-free rate. It shows on the session timeline.

### Crash span changes in 0.1.15

If you upgrade from scout-ios 0.1.14 or earlier:

- A KSCrash crash is still a `native_crash` span plus its `app_crash`
  sibling, so existing `beforeSend` filters keep working. The
  `native_crash` span now also carries the `error.*` fields.
- Unclean exits are a new, separate
  [`app_unclean_exit`](#unclean-exits) span, which is not counted as a
  crash.
- MetricKit copies of crashes KSCrash already reported are dropped, and
  a hang caught by both the watchdog and MetricKit is counted once.

Because crashes drain on the **next** launch, to test: trigger a real
fault (`fatalError()`, an out-of-bounds access — never `exit()`, which
is graceful), relaunch the app, then check the collector.

## Manual API

All methods are `static` on the `Scout` type.

```swift
// Errors & logs
Scout.reportError(error)                       // → `error` span
Scout.logInfo("checkout started", attributes: ["cart.size": "3"])
Scout.logError("payment failed")
Scout.logWarning("…"); Scout.logDebug("…")
Scout.logEvent("promo_applied", attributes: ["code": "SAVE10"])

// Identity
Scout.setUser(id: "user-123", attributes: ["plan": "pro"])
Scout.setUserAttributes(["role": "admin"]); Scout.clearUser()
Scout.setUserSampling(false)                   // per-user sampling, next session
Scout.setEnabled(false)                        // kill switch: all telemetry off, now

// Session / account / feature flags
Scout.setSessionAttributes(["tenant": "acme"]); Scout.clearSessionAttributes()
Scout.setAccount(id: "org-1", name: "Acme"); Scout.clearAccount()
Scout.setFeatureFlag(name: "new_checkout", value: "true")
Scout.clearFeatureFlags()

// Screens & custom spans
Scout.setScreen("Checkout")
Scout.recordScreenLoad(name: "Checkout", durationMs: 320)
Scout.recordViewSession(name: "Checkout", durationMs: 8400)
Scout.recordSpan(name: "sync", durationMs: 120, attributes: ["items": "12"])

// Manual instrumentation
// reportHttp also takes `responseSize:` (default -1) and
// `errorMessage:` (default nil) between statusCode and the timestamps.
Scout.reportHttp(method: "GET", url: "https://api…", statusCode: 200,
                 startEpochNanos: t0, endEpochNanos: t1)   // → `http.request`
Scout.reportLongTask(durationMs: 180)                       // → `long_task`
Scout.reportTap(target: "Buy", targetType: "Button", x: 40, y: 88)
Scout.emitGauge(name: "queue.depth", value: 12, unit: "1")

// Vitals / operations / breadcrumbs
Scout.addTiming("first_paint")
Scout.startVital("checkout"); Scout.endVital("checkout", description: "ok")
Scout.recordOperationStep(name: "checkout", step: "payment")
Scout.addBreadcrumb(type: "tap", message: "Buy")
```

## What happens when export fails

Delivery is **at-most-once by default** (`maxRetries: 0`): a batch gets
one attempt, and a failed batch is dropped rather than risking a
duplicate delivery. A retried timeout whose first request the collector
already ingested would store the same events twice.

A batch counts as delivered only on an HTTP 2xx. Any other status, or a
transport exception, is a failure.

| Failure | What Scout does (defaults) |
|---|---|
| Any export failure, `maxRetries: 0` (default) | One attempt; batch dropped. No duplicates, ever. |
| `maxRetries: n` configured | Up to `n + 1` attempts total, retried back-to-back with no backoff. Duplicate risk on ambiguous failures. |
| Failure with `offlineBufferEnabled: true` | Batch persisted to disk and replayed on a later launch. |
| Queue overflow (`maxQueueSize`, default 2048) | Oldest items dropped before they are ever exported. |
| Process dies mid-interval | Anything emitted since the last export is lost — there is no flush-on-background hook. Crash evidence is the exception: KSCrash writes it at crash time and Scout drains it on the next launch. |

Set `debugLogging: true` to print each batch's destination and HTTP
status to the console.

## Troubleshooting

| Symptom | Likely cause + fix |
|---|---|
| `native_crash` not appearing after a crash | KSCrash writes asynchronously; the report drains on the *next* launch. Force-quit and relaunch, then check the collector. |
| `app_unclean_exit` not appearing after the app was killed | `app_unclean_exit` reports an [unclean exit](#unclean-exits) on the next launch, and only when the app died in the foreground. It is not sent after a reboot, an app or OS update, a background kill, or a swipe from the app switcher. |
| Crash button gives a graceful shutdown | You're calling `exit()`, which no crash reporter intercepts. Trigger a real fault (`fatalError()`, out-of-bounds access). |
| `anr` never fires | The main thread genuinely isn't hanging, or `anrThresholdMs` is higher than your hang. Try a 6 s `Thread.sleep` on the main thread to confirm the watchdog is armed. |
| Tap labels are class names like `ComposeCanvas` | The tapped surface is a single canvas view (SwiftUI/Compose) with no per-widget accessibility label. Add `.accessibilityLabel(...)` / `.accessibilityIdentifier(...)` to the tappable view. |
| SPM can't resolve the package | Pin by `revision: "ios-0.1.14"` — the tags are not semver, so `from:` / `exact:` version rules won't match. |
| HTTP spans missing for a custom session | The pass-through `NSURLProtocol` covers `URLSession.shared` and default configs; a session with a custom `protocolClasses` that omits it won't be traced. |
| No telemetry at all | Set `debugLogging: true` to print export attempts and their HTTP status, then confirm the endpoint is reachable from the device. Remember the default `sessionSampleRate` is **1%**. |

## Performance considerations

- **Unified 30 s batching.** Spans, metrics, and logs each flush once
  per `exportIntervalSeconds` (default 30 s).
- **No metrics unless enabled.** The default configuration ships zero
  metric data points; the memory / CPU gauges are opt-ins.
- **Zero disk usage by default.** Offline buffering is off; the only
  disk writes are crash evidence (KSCrash reports, breadcrumbs).
- **Sampling.** `sessionSampleRate` drops *full sessions* — never
  individual events.

## Security considerations

- **Custom headers for auth.** Pass
  `headers: ["Authorization": "Bearer …"]` — sent on every OTLP export.
- **PII scrubbing.** Pass `beforeSend:` to `Scout.start(...)` to edit
  attributes and log messages, or drop items (return `false`). See
  [Filtering — `beforeSend`](#filtering--beforesend).
- **What's stored on the device.** The offline buffer is off by
  default; when on, it stores items after `beforeSend`. Crash reports
  are saved on the device as captured, including `screen.name` and
  breadcrumbs, and pass through `beforeSend` when they're sent on the
  next launch.
- **TLS.** Use an `https://` endpoint.

## FAQ

### What's the difference between `native_crash` and `app_crash`?

iOS sends both for one KSCrash crash: `native_crash` carries the
forensics (registers, mach exception, symbolicated tree, and from
scout-ios 0.1.15 the `error.*` fields), and the `app_crash` sibling
stays for compatibility. RUM de-duplicates the pair, so the crash is
counted once. When the app dies in the foreground without a crash
report, such as a memory kill, the next launch sends an
[`app_unclean_exit`](#unclean-exits) span instead, which is not
counted as a crash.

### Do I need to add ScoutNative separately?

No — depending on the `Scout` product pulls the `ScoutNative`
xcframework in transitively.

### Can I add custom spans, metrics, or logs?

Yes — `recordSpan`, `emitGauge`, and `log*` are the manual entry
points.

## What's next

- [Configure your collector](/instrument/collector-setup/docker-compose-example/)
  to receive OTLP-HTTP on `:4318`
- Instrument [Android](/instrument/mobile/android) for the Kotlin
  counterpart, or [Kotlin Multiplatform](/instrument/mobile/kotlin-multiplatform)
  to cover both from shared code
- Ship [Flutter](/instrument/mobile/flutter) apps on the same backend

## References

- scout-kotlin-multiplatform repo:
  [github.com/base-14/scout-kotlin-multiplatform](https://github.com/base-14/scout-kotlin-multiplatform)
- KSCrash: [github.com/kstenerud/KSCrash](https://github.com/kstenerud/KSCrash)
- Apple MetricKit:
  [developer.apple.com/documentation/metrickit](https://developer.apple.com/documentation/metrickit)
