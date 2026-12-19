---
title: Per-process metrics in the OTel Collector
sidebar_label: Process Metrics
description:
  Turn on per-process CPU, memory and thread metrics in the OpenTelemetry
  Collector for infraX, choose what to send, keep the cost down, or turn
  them off.
keywords:
  [
    process metrics,
    per-process metrics,
    otel collector process scraper,
    hostmetrics process,
    top processes,
    process cpu usage,
    process memory usage,
    infraX processes,
  ]
tags: [linux, windows, opentelemetry, base14 scout]
sidebar_position: 3.5
---

# Per-process metrics

Per-process metrics power the **Processes** tab and the **Top processes**
card on an infraX host page: which processes use the most CPU and memory
right now. They come from the `process` scraper of the OpenTelemetry
Collector's `hostmetrics` receiver. They are off until you turn them on,
and you choose which of them to send.

This page covers collectors you run on Linux and Windows machines
([Linux setup](./linux-setup.md), [Windows setup](./windows-setup.md)).
Kubernetes collectors are not covered yet.

## What you can send

infraX reads four metric names. Send any combination of them; infraX shows
whatever arrives.

| Metric | What it is | Rows per process per scrape |
| --- | --- | --- |
| `process.cpu.time` | CPU time, split by state. infraX shows user + system as a share of the machine. | 2 on Windows (user, system); 3 on Linux (user, system, wait; `iowait` under the newer naming) |
| `process.memory.usage` | Resident memory (RSS) in bytes; the working set on Windows | 1 |
| `process.threads` | Thread count | 1 |
| `process.thread.count` | The same thread count under the newer naming, sent only when the collector's `scraper.process.EmitV1SystemConventions` feature gate is on | 1 |

Every process is its own series, so the volume grows with the number of
processes:

```text
rows per host-hour = rows per process per scrape x processes x scrapes per hour
```

At a 60-second interval, a Windows machine with 200 processes sending CPU,
memory and threads (4 rows per process) adds about 4 x 200 x 60 = 48,000
rows per hour. Turning off a
metric, scraping less often or dropping processes you don't care about
(see [Cut the volume further](#cut-the-volume-further)) lowers that.

## Turn it on

Add a **separate** `hostmetrics/process` receiver with its own 60-second
interval, and add it to the **same metrics pipeline** as your existing
`hostmetrics` receiver, so the process metrics carry the same host and
service attributes and infraX can match them to the host.

:::warning Keep the process receiver at 60 seconds

Don't add the `process` scraper to an existing `hostmetrics` receiver that
scrapes every few seconds. A 10-second interval sends six times the rows of
a 60-second one, for every process on the machine.

:::

### Linux

```yaml showLineNumbers title="config.yaml (Linux)"
receivers:
  hostmetrics/process:
    collection_interval: 60s
    scrapers:
      process:
        mute_process_name_error: true
        mute_process_exe_error: true
        mute_process_io_error: true
        mute_process_user_error: true
        mute_process_cgroup_error: true
        metrics:
          process.cpu.time:
            enabled: true
          process.memory.usage:
            enabled: true
          process.threads:
            enabled: true
          process.memory.virtual:
            enabled: false
          process.disk.io:
            enabled: false
        resource_attributes:
          process.command_line:
            enabled: false
          process.command:
            enabled: false
          process.executable.path:
            enabled: false
          process.owner:
            enabled: true

service:
  pipelines:
    metrics:
      receivers: [hostmetrics, hostmetrics/process]
```

### Windows

```yaml showLineNumbers title="config.yaml (Windows)"
receivers:
  hostmetrics/process:
    collection_interval: 60s
    scrapers:
      process:
        mute_process_name_error: true
        mute_process_exe_error: true
        mute_process_io_error: true
        mute_process_user_error: true
        metrics:
          process.cpu.time:
            enabled: true
          process.memory.usage:
            enabled: true
          process.threads:
            enabled: true
          process.memory.virtual:
            enabled: false
          process.disk.io:
            enabled: false
        resource_attributes:
          process.command_line:
            enabled: false
          process.command:
            enabled: false
          process.executable.path:
            enabled: false
          process.owner:
            enabled: true

service:
  pipelines:
    metrics/hostmetrics:
      receivers: [hostmetrics, windowsperfcounters, hostmetrics/process]
```

Keep the rest of each pipeline (processors, exporters) as it is, then
restart the collector.

What the settings do:

- **`process.threads` is off by default** in the scraper, so it is turned on
  here. `process.cpu.time` and `process.memory.usage` are on by default.
- **`process.memory.virtual` and `process.disk.io` are on by default** but
  infraX doesn't use them, so they are turned off to avoid paying for them.
- **Command lines are off.** `process.command_line` and `process.command`
  can contain passwords and tokens passed as arguments, and
  `process.executable.path` adds a long string to every series. infraX shows
  the process name and PID, which are always sent.
- **The `mute_process_*_error` flags** stop the collector from logging an
  error every scrape for processes it isn't allowed to read.

## Choose what to send

To stop sending a metric, set it to `enabled: false`. For example, to send
CPU and memory but no thread counts:

```yaml showLineNumbers
receivers:
  hostmetrics/process:
    scrapers:
      process:
        metrics:
          process.threads:
            enabled: false
```

infraX adjusts on its own: a metric that doesn't arrive gets no column. The
list is ranked by CPU; without CPU, by memory; without either, by threads.

## Turn it off

Remove `hostmetrics/process` from the pipeline's `receivers` list (you can
delete the receiver block too) and restart the collector. infraX keeps
showing the last list, marked with the time it was collected, for up to 15
minutes; after that it shows "No process data for this host" with a link
back to this page.

## Cut the volume further

These steps are optional.

- **Scrape less often.** `collection_interval: 120s` halves the rows; the
  CPU figure becomes a two-minute average.
- **Drop the CPU `wait` state on Linux.** infraX only uses user and system
  time. The condition below covers both namings: `state` is `wait`, or
  `cpu.mode` is `iowait` under the newer naming.
- **Drop Linux kernel threads.** On a typical Linux machine most entries are
  kernel threads (children of `kthreadd`, PID 2) that use next to no CPU or
  memory. infraX hides them anyway.

Both drops go in one `filter` processor, added to the same metrics
pipeline:

```yaml showLineNumbers title="config.yaml (Linux)"
processors:
  filter/process:
    error_mode: ignore
    metrics:
      datapoint:
        - 'metric.name == "process.cpu.time" and (attributes["state"] == "wait" or attributes["cpu.mode"] == "iowait")'
        - 'resource.attributes["process.parent_pid"] == 2'
        - 'resource.attributes["process.pid"] == 2'

service:
  pipelines:
    metrics:
      receivers: [hostmetrics, hostmetrics/process]
      processors: [memory_limiter, filter/process, resourcedetection, resource, batch]
```

## Privileges

**Linux.** Process names, CPU, memory and thread counts of every process are
readable without root, so the collector's normal service user is enough.
`process.owner` needs the system's user database (`/etc/passwd`), which a
collector installed on the machine has. Reading the executable path or disk
I/O of processes owned by other users needs root; both are turned off above,
and the `mute_process_*_error` flags keep any remaining permission errors out
of the logs. If `/proc` is mounted with `hidepid`, a non-root
collector only sees its own processes.

**Windows.** Run the collector as the Windows service from the
[Windows setup](./windows-setup.md#running-as-a-windows-service) guide. It
runs as LocalSystem and can read nearly every process. A collector started as a
normal user skips the processes it can't open.

## Check it in infraX

1. Open a host in infraX and select the **Processes** tab, or look at the
   **Top processes** card on the host's overview.
2. Processes appear after the first scrape. A new process's CPU shows as an
   estimate (`est.`) until the collector has scraped it twice.
3. If you see "No process data for this host", nothing has arrived yet:
   check that `hostmetrics/process` is in the same pipeline as `hostmetrics`
   and look at the collector's logs.
4. If there is no Processes tab, ask base14 support to turn on Top processes
   for your account.

## FAQ

### How much data do process metrics add?

Process metrics add about 4 rows per process per scrape on Windows and 5 on
Linux, where CPU has an extra `wait` row, when you send CPU, memory and
threads. At a 60-second interval a machine with 200 processes adds about
48,000 rows per hour on Windows and 60,000 on Linux. Turning off metrics,
scraping less often and dropping Linux kernel threads all reduce it.

### Why does CPU show "est." for a new process?

CPU use is measured as the change in CPU time between two scrapes. Until a
process has been scraped twice, infraX estimates its CPU from the total CPU
time it has used since it started, and labels the value `est.`.

### Can I collect process metrics on Kubernetes?

This page doesn't cover Kubernetes collectors yet; it covers collectors that
run directly on Linux and Windows machines.

## Related Guides

- [Linux setup](./linux-setup.md): install the collector on Linux
- [Windows setup](./windows-setup.md): install the collector on Windows
- [OTel Collector configuration](./otel-collector-config.md): how receivers,
  processors and pipelines fit together
